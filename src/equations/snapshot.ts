import type { Caption } from './report';

// Pictures of the equation diagram. The diagram is HTML (KaTeX) with SVG arrows inside a shadow
// root, so it is copied into an SVG <foreignObject> with its styles and fonts (as data URLs: an
// image can't load anything) and drawn on a canvas. A caption above says what was checked.

const fontData = new Map<string, Promise<string | null>>();

function toDataUrl(url: string): Promise<string | null> {
  if (!fontData.has(url)) {
    fontData.set(
      url,
      fetch(url)
        .then((r) => (r.ok ? r.blob() : null))
        .then((b) => (b ? new Promise<string>((done) => { const fr = new FileReader(); fr.onload = () => done(fr.result as string); fr.readAsDataURL(b); }) : null))
        .catch(() => null),
    );
  }
  return fontData.get(url)!;
}

/** The @font-face rules of the page that the diagram may use, with their files inlined. */
async function embeddedFonts(families: string): Promise<string> {
  const rules: CSSFontFaceRule[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue; // a stylesheet from another site that can't be read
    }
    for (const r of Array.from(list)) if (r instanceof CSSFontFaceRule) rules.push(r);
  }
  const wanted = families.toLowerCase();
  const out = await Promise.all(
    rules.map(async (r) => {
      const family = r.style.getPropertyValue('font-family').replace(/["']/g, '').trim();
      if (!family.startsWith('KaTeX') && !wanted.includes(family.toLowerCase())) return '';
      // One file is enough: the first woff2 (or whatever comes first).
      const src = r.style.getPropertyValue('src');
      const urls = [...src.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]);
      const url = urls.find((u) => /woff2/i.test(u)) ?? urls[0];
      if (!url) return '';
      const data = url.startsWith('data:') ? url : await toDataUrl(new URL(url, r.parentStyleSheet?.href ?? document.baseURI).href);
      if (!data) return '';
      const keep = ['font-weight', 'font-style', 'unicode-range'].map((p) => (r.style.getPropertyValue(p) ? `${p}:${r.style.getPropertyValue(p)};` : '')).join('');
      return `@font-face{font-family:"${family}";src:url(${data});${keep}}`;
    }),
  );
  return out.join('\n');
}

/** The page's CSS variables (--series-1…), which the copied diagram no longer inherits. */
function pageVariables(): string {
  const cs = getComputedStyle(document.documentElement);
  const out: string[] = [];
  for (let i = 0; i < cs.length; i++) {
    const name = cs[i];
    if (name.startsWith('--')) out.push(`${name}:${cs.getPropertyValue(name)}`);
  }
  return out.join(';');
}

function pageStyles(): string {
  const out: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const r of Array.from(sheet.cssRules)) if (!(r instanceof CSSFontFaceRule)) out.push(r.cssText);
    } catch {
      /* a stylesheet from another site that can't be read */
    }
  }
  return out.join('\n');
}

const MAX_PIXELS = 36_000_000;

/**
 * Draws part of an element (by default all of it, including what is scrolled out of view)
 * on a canvas, at `scale` pixels per CSS pixel.
 */
export async function rasterize(node: HTMLElement, opts: { crop?: DOMRect; scale?: number; pad?: number; hide?: string } = {}): Promise<HTMLCanvasElement> {
  const { svg, w, h, scale } = await svgOf(node, opts);
  return drawSvg(svg, w, h, scale);
}

/**
 * The element as an SVG document: the copy inside a <foreignObject>, with its styles and fonts
 * inlined (an SVG file opens alone, in a browser or a vector editor that reads HTML in SVG).
 */
export async function svgOf(node: HTMLElement, opts: { crop?: DOMRect; scale?: number; pad?: number; hide?: string } = {}): Promise<{ svg: string; w: number; h: number; scale: number }> {
  const box = node.getBoundingClientRect();
  // A zoomed diagram sits in a scaled box: measure in its own (unscaled) pixels.
  const k = node.offsetWidth ? box.width / node.offsetWidth : 1;
  const ownW = node.offsetWidth || box.width;
  const fullW = Math.max(node.scrollWidth, ownW), fullH = Math.max(node.scrollHeight, node.offsetHeight || box.height);
  const pad = opts.pad ?? 0;
  // The area to draw, in the node's own coordinates (with its scrolling undone).
  let x = 0, y = 0, w = fullW, h = fullH;
  if (opts.crop) {
    x = Math.max(0, (opts.crop.left - box.left) / k + node.scrollLeft - pad);
    y = Math.max(0, (opts.crop.top - box.top) / k + node.scrollTop - pad);
    w = Math.min(fullW - x, opts.crop.width / k + 2 * pad);
    h = Math.min(fullH - y, opts.crop.height / k + 2 * pad);
  }
  w = Math.ceil(w);
  h = Math.ceil(h);
  let scale = opts.scale ?? 2;
  if (w * h * scale * scale > MAX_PIXELS) scale = Math.max(1, Math.sqrt(MAX_PIXELS / (w * h)));

  const root = node.getRootNode() as Document | ShadowRoot;
  // In a shadow root, its <style>s; in the page, every stylesheet it can read (a built page links its CSS).
  const styles = root instanceof Document ? pageStyles() : Array.from(root.querySelectorAll('style')).map((s) => s.textContent ?? '').join('\n');
  const fonts = await embeddedFonts(getComputedStyle(node).fontFamily + ',' + getComputedStyle(document.body).fontFamily);

  const clone = node.cloneNode(true) as HTMLElement;
  clone.style.width = `${ownW}px`;
  clone.style.overflow = 'visible';
  clone.style.maxWidth = 'none';
  if (opts.hide) clone.querySelectorAll(opts.hide).forEach((n) => n.remove());
  clone.style.minWidth = `${ownW}px`;
  clone.style.position = 'absolute';
  clone.style.margin = '0';
  clone.style.left = `${-x}px`;
  clone.style.top = `${-y}px`;

  const wrap = document.createElement('div');
  wrap.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  wrap.setAttribute('style', `${pageVariables()};position:relative;overflow:hidden;width:${w}px;height:${h}px;font-family:${getComputedStyle(document.body).fontFamily.replace(/"/g, "'")}`);
  const style = document.createElement('style');
  style.textContent = fonts + '\n' + styles;
  wrap.append(style, clone);
  const xhtml = new XMLSerializer().serializeToString(wrap);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="100%" height="100%">${xhtml}</foreignObject></svg>`;
  return { svg, w, h, scale };
}

async function drawSvg(svg: string, w: number, h: number, scale: number): Promise<HTMLCanvasElement> {
  // Fonts inside an SVG image load on their own, after the image is decoded, and text waits for
  // them invisibly: draw once to start them, give them a moment, and use a second copy.
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const warm = new Image();
  warm.src = src;
  await warm.decode();
  document.createElement('canvas').getContext('2d')!.drawImage(warm, 0, 0);
  await new Promise((done) => setTimeout(done, 250));
  const img = new Image();
  img.src = src;
  await img.decode();
  await new Promise((done) => setTimeout(done, 50));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

export interface Palette {
  background: string;
  ink: string;
  muted: string;
  line: string;
  ok: string;
  error: string;
  warn: string;
}

export const PALETTES: Record<'light' | 'dark', Palette> = {
  light: { background: '#ffffff', ink: '#1b232d', muted: '#586373', line: '#d5dbe3', ok: '#1e7d45', error: '#c62828', warn: '#a15c00' },
  dark: { background: '#1b1f26', ink: '#e8edf3', muted: '#9aa6b4', line: '#3a4552', ok: '#4cc27d', error: '#ff6b6b', warn: '#f0b04a' },
};

function wrapText(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/(?<=[\s,;+\-*/(])/)) {
    if (line && ctx.measureText(line + word).width > width) {
      out.push(line.trimEnd());
      line = word.trimStart();
    } else line += word;
  }
  if (line) out.push(line);
  return out;
}

/** The diagram with a caption above it: what cell it is, its formula and result, and the check. */
export function withCaption(picture: HTMLCanvasElement, c: Caption, palette: Palette, scale: number): HTMLCanvasElement {
  const font = (weight: number, size: number) => `${weight} ${size * scale}px "IBM Plex Sans", Inter, system-ui, sans-serif`;
  const mono = (size: number) => `${size * scale}px "IBM Plex Mono", ui-monospace, monospace`;
  const m = 24 * scale;
  const width = Math.max(picture.width, 560 * scale) + 2 * m;
  const textW = width - 2 * m;
  const measure = document.createElement('canvas').getContext('2d')!;

  type Line = { text: string; font: string; color: string; gap: number; size: number };
  const lines: Line[] = [];
  const add = (text: string, f: string, color: string, size: number, gap: number) => {
    measure.font = f;
    wrapText(measure, text, textW).forEach((t, i) => lines.push({ text: t, font: f, color, gap: i ? 4 * scale : gap, size: size * scale }));
  };
  const statusColor = palette[c.status];
  add(c.title, font(700, 18), palette.ink, 18, 0);
  add(c.formula, mono(13), palette.muted, 13, 8 * scale);
  add(`Resultado: ${c.result}`, font(600, 15), palette.ink, 15, 8 * scale);
  add(c.statusText, font(700, 15), statusColor, 15, 10 * scale);
  if (c.detail) add(c.detail, font(400, 13), statusColor, 13, 4 * scale);
  const headH = lines.reduce((a, l) => a + l.gap + l.size * 1.3, 0);
  const stampH = 13 * scale * 1.3;
  const gap = 16 * scale;

  const out = document.createElement('canvas');
  out.width = Math.round(width);
  out.height = Math.round(m + headH + gap + 1 + gap + picture.height + gap + stampH + m);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, out.width, out.height);
  // The status as a bar down the left side, so it reads at a glance in a pile of images.
  ctx.fillStyle = statusColor;
  ctx.fillRect(0, 0, 6 * scale, out.height);
  ctx.textBaseline = 'top';
  let y = m;
  for (const l of lines) {
    y += l.gap;
    ctx.font = l.font;
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, m, y);
    y += l.size * 1.3;
  }
  y += gap;
  ctx.fillStyle = palette.line;
  ctx.fillRect(m, y, textW, Math.max(1, scale));
  y += gap;
  ctx.drawImage(picture, m + (textW - picture.width) / 2, y);
  y += picture.height + gap;
  ctx.font = font(400, 13);
  ctx.fillStyle = palette.muted;
  ctx.fillText(c.stamp, m, y);
  return out;
}

export const toPng = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('No se pudo crear la imagen.'))), 'image/png'));

/** Waits until the browser has drawn what was just put on the page. */
export const nextFrames = (n = 2) => new Promise<void>((done) => {
  const step = () => (n-- <= 0 ? done() : requestAnimationFrame(step));
  step();
});

export interface SummaryRow {
  where: string;
  formula: string;
  result: string;
  status: 'ok' | 'error' | 'warn';
  detail?: string;
}

/**
 * The first pages of a PDF report: how many diagrams calculate without errors and a table of
 * every cell with its state. As many pages as the table needs, A4 proportions.
 */
export function summaryPages(title: string, rows: SummaryRow[], stamp: string, palette: Palette, scale = 2): HTMLCanvasElement[] {
  const W = 760, H = Math.round(760 * 1.414), m = 40, rowH = 24, headH = 150;
  const font = (weight: number, size: number) => `${weight} ${size * scale}px "IBM Plex Sans", Inter, system-ui, sans-serif`;
  const mono = (size: number) => `${size * scale}px "IBM Plex Mono", ui-monospace, monospace`;
  const perFirst = Math.floor((H - m - headH - 40) / rowH), perNext = Math.floor((H - 2 * m - 40) / rowH);
  const pages: SummaryRow[][] = [];
  for (let i = 0; i < rows.length || !pages.length; ) {
    const n = pages.length ? perNext : perFirst;
    pages.push(rows.slice(i, i + n));
    i += n;
  }
  const ok = rows.filter((r) => r.status === 'ok').length, bad = rows.filter((r) => r.status === 'error').length, warn = rows.length - ok - bad;
  const fit = (ctx: CanvasRenderingContext2D, text: string, width: number) => {
    if (ctx.measureText(text).width <= width) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > width) t = t.slice(0, -1);
    return t + '…';
  };
  const cols = [
    { name: 'Celda', x: 0, w: 120 },
    { name: 'Fórmula', x: 124, w: 290 },
    { name: 'Resultado', x: 418, w: 130 },
    { name: 'Estado', x: 552, w: 128 },
  ];
  return pages.map((list, p) => {
    const c = document.createElement('canvas');
    c.width = W * scale;
    c.height = H * scale;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(scale, scale);
    ctx.textBaseline = 'middle';
    const text = (s: string, x: number, y: number, f: string, color: string) => {
      ctx.save();
      ctx.scale(1 / scale, 1 / scale);
      ctx.font = f;
      ctx.fillStyle = color;
      ctx.fillText(s, x * scale, y * scale);
      ctx.restore();
    };
    let y = m;
    if (p === 0) {
      text(title, m, y + 10, font(700, 20), palette.ink);
      text(stamp, m, y + 38, font(400, 12), palette.muted);
      const line = `${rows.length} esquema${rows.length === 1 ? '' : 's'}: ${ok} sin errores${bad ? ` · ${bad} con error` : ''}${warn ? ` · ${warn} para revisar` : ''}`;
      text(line, m, y + 72, font(700, 15), bad ? palette.error : warn ? palette.warn : palette.ok);
      text('Cada página siguiente muestra el esquema de una celda con su verificación.', m, y + 98, font(400, 12), palette.muted);
      y += headH - 20;
    }
    ctx.fillStyle = palette.line;
    ctx.fillRect(m, y + rowH - 2, W - 2 * m, 1);
    for (const col of cols) text(col.name, m + col.x, y + rowH / 2, font(700, 11), palette.muted);
    y += rowH;
    for (const r of list) {
      const color = palette[r.status];
      const label = r.status === 'ok' ? '✓ OK' : r.status === 'error' ? `✗ ${r.detail ?? 'Error'}` : '⚠ Revisar';
      ctx.font = mono(11);
      const cells = [
        [r.where, mono(11), palette.ink],
        [r.formula, mono(11), palette.muted],
        [r.result, font(600, 12), palette.ink],
        [label, font(700, 12), color],
      ] as const;
      cells.forEach(([s, f, col], i) => {
        ctx.font = f.replace(/(\d+(\.\d+)?)px/, (_, n) => `${Number(n) / scale}px`);
        text(fit(ctx, s, cols[i].w), m + cols[i].x, y + rowH / 2, f, col);
      });
      ctx.fillStyle = palette.line;
      ctx.fillRect(m, y + rowH - 1, W - 2 * m, 0.5);
      y += rowH;
    }
    text(`Página ${p + 1} de ${pages.length} del resumen`, m, H - m / 2, font(400, 11), palette.muted);
    return c;
  });
}
