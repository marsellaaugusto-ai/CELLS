// Saves a canvas drawing as a PNG. The SVG takes its colors from the page's CSS variables, so
// each element's computed colors are written into a copy first.

const PAINT = ['stroke', 'fill', 'opacity', 'stroke-width', 'stroke-dasharray', 'font-size', 'font-family', 'font-weight'] as const;

/** The SVG drawn on a canvas (with its on-screen colors), on `background` if given. */
export async function svgToCanvas(svg: SVGSVGElement, scale = 2, background?: string): Promise<HTMLCanvasElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const from = [svg, ...svg.querySelectorAll('*')];
  const to = [copy, ...copy.querySelectorAll('*')];
  from.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const target = to[i] as SVGElement;
    for (const p of PAINT) target.style.setProperty(p, cs.getPropertyValue(p));
  });
  copy.querySelectorAll('title').forEach((t) => t.remove());
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const w = svg.width.baseVal.value, h = svg.height.baseVal.value;
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((ok, fail) => {
      img.onload = () => ok();
      img.onerror = () => fail(new Error('No se pudo dibujar la imagen.'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const g = canvas.getContext('2d')!;
    g.scale(scale, scale);
    if (background) {
      g.fillStyle = background;
      g.fillRect(0, 0, w, h);
    }
    g.drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function svgToPng(svg: SVGSVGElement, name: string, scale = 2): Promise<void> {
  const canvas = await svgToCanvas(svg, scale);
  // A blob, and the link on the page while it is clicked: some browsers drop the name of a
  // data: link or of one that is not in the document.
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('No se pudo armar la imagen del lienzo.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[\\/:*?"<>|]+/g, '-') || 'lienzo'}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
