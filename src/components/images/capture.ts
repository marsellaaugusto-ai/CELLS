import type { SheetImage } from '../../model/images';
import { fitSize } from '../../model/images';

// Turning what is on screen into a picture for the sheet: an element with HTML and SVG (a chart
// with its title and legend), an SVG alone (a canvas), a WebGL canvas (a 3D view) or a canvas
// already drawn (the equation diagram). The picture keeps the colors of the theme in use.

export interface Picture {
  src: string;
  /** Its size on screen, in CSS pixels. */
  w: number;
  h: number;
}

const SCALE = 2;
/** The largest side kept, in pixels of the picture (it is saved in the book). */
const MAX_SIDE = 1600;

const backgroundOf = (el: Element) => {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const bg = getComputedStyle(e).backgroundColor;
    if (bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
  }
  return '#ffffff';
};

/** A canvas as a PNG, on a solid background and no bigger than MAX_SIDE. */
export function fromCanvas(source: HTMLCanvasElement, w: number, h: number, background: string): Picture {
  const k = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(source.width * k));
  out.height = Math.max(1, Math.round(source.height * k));
  const g = out.getContext('2d')!;
  g.fillStyle = background;
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(source, 0, 0, out.width, out.height);
  return { src: out.toDataURL('image/png'), w: Math.round(w), h: Math.round(h) };
}

/** An element (HTML with SVG inside) as it looks now. */
export async function captureElement(el: HTMLElement, hide?: string): Promise<Picture> {
  const { rasterize } = await import('../../equations/snapshot');
  const canvas = await rasterize(el, { scale: SCALE, pad: 0, hide });
  return fromCanvas(canvas, canvas.width / SCALE, canvas.height / SCALE, backgroundOf(el));
}

/** The drawing of a canvas (its SVG). */
export async function captureSvg(svg: SVGSVGElement): Promise<Picture> {
  const { svgToCanvas } = await import('../canvas/exportPng');
  const bg = backgroundOf(svg);
  const canvas = await svgToCanvas(svg, SCALE, bg);
  return fromCanvas(canvas, svg.width.baseVal.value, svg.height.baseVal.value, bg);
}

/** A 3D view: its WebGL canvas, drawn again just before it is read. */
export function captureWebgl(canvas: HTMLCanvasElement): Picture {
  const box = canvas.getBoundingClientRect();
  // A WebGL view keeps no picture between frames: draw it now, and read it in the same task.
  (canvas as HTMLCanvasElement & { renderNow?(): void }).renderNow?.();
  return fromCanvas(canvas, canvas.clientWidth || box.width, canvas.clientHeight || box.height, backgroundOf(canvas));
}

/** A finished picture as a new image of the sheet at the given cell. */
export function newImage(pic: Picture, at: { r: number; c: number }, title: string, from: SheetImage['from']): SheetImage {
  return { id: Math.random().toString(36).slice(2, 10), src: pic.src, at, ...fitSize(pic.w, pic.h), title, from };
}

const byAttr = (attr: string, id: string) => document.querySelector<HTMLElement>(`[${attr}="${CSS.escape(id)}"]`);

/**
 * The picture of a chart, canvas or 3D view on screen (null when it isn't shown), or of the
 * equation diagram (drawn by `diagram`).
 */
export async function captureSource(from: NonNullable<SheetImage['from']>, diagram: () => Promise<HTMLCanvasElement>): Promise<Picture | null> {
  if (from.kind === 'diagram') {
    const c = await diagram();
    return fromCanvas(c, c.width / SCALE, c.height / SCALE, '#ffffff');
  }
  if (!from.id) return null;
  if (from.kind === 'chart') {
    const el = byAttr('data-chart-id', from.id)?.querySelector<HTMLElement>('.dock-plot');
    return el ? captureElement(el) : null;
  }
  if (from.kind === 'canvas') {
    const svg = byAttr('data-canvas-id', from.id)?.querySelector<SVGSVGElement>('.cv-plot svg');
    return svg ? captureSvg(svg) : null;
  }
  if (from.kind === 'trajectory') {
    // The recorrido of a program (panel Gráfico), without its zoom buttons or the floating label.
    const el = byAttr('data-program-plot', from.id)?.querySelector<HTMLElement>('.pg-plot');
    return el ? captureElement(el, '.pg-plot-zoom, .pg-plot-tip') : null;
  }
  if (from.kind === 'view3d') {
    const canvas = byAttr('data-view', from.id)?.querySelector<HTMLCanvasElement>('canvas');
    return canvas ? captureWebgl(canvas) : null;
  }
  return null;
}
