// A small PDF writer: one picture per page, each fitted on an A4 page (portrait or landscape,
// whichever suits it). Pictures are stored losslessly (RGB, Flate) so text stays sharp.

const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 28;

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  // 'deflate' is zlib format, which is what PDF's FlateDecode expects.
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function rgbOf(canvas: HTMLCanvasElement): Uint8Array {
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  const out = new Uint8Array(canvas.width * canvas.height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    // Transparent pixels over white, as on paper.
    const a = data[i + 3] / 255;
    out[j] = Math.round(data[i] * a + 255 * (1 - a));
    out[j + 1] = Math.round(data[i + 1] * a + 255 * (1 - a));
    out[j + 2] = Math.round(data[i + 2] * a + 255 * (1 - a));
  }
  return out;
}

/** A PDF text string that keeps accents: UTF-16 with a byte order mark, in hex. */
const pdfText = (s: string) =>
  '<FEFF' + [...s].map((ch) => { const c = ch.codePointAt(0)!; return c > 0xffff ? '003F' : c.toString(16).padStart(4, '0').toUpperCase(); }).join('') + '>';

/** Fits a picture of w×h pixels on an A4 page: the page size and where the picture goes. */
export function fitOnPage(w: number, h: number) {
  const landscape = w > h * 1.15;
  const page = landscape ? { w: A4.h, h: A4.w } : A4;
  const room = { w: page.w - 2 * MARGIN, h: page.h - 2 * MARGIN };
  const k = Math.min(room.w / w, room.h / h);
  const dw = w * k, dh = h * k;
  // Centered across, from the top down (like a printed page).
  return { page, x: (page.w - dw) / 2, y: page.h - MARGIN - dh, dw, dh };
}

export async function makePdf(pictures: HTMLCanvasElement[], title = 'Cells'): Promise<Blob> {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let length = 0;
  const offsets: number[] = [];
  const put = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? enc.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (n: number, body: string | (string | Uint8Array)[]) => {
    offsets[n] = length;
    put(`${n} 0 obj\n`);
    for (const p of Array.isArray(body) ? body : [body]) put(p);
    put('\nendobj\n');
  };

  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  // 1 catalog, 2 pages, 3 info; then 3 objects per page: page, content, image.
  const pageIds = pictures.map((_, i) => 4 + i * 3);
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pictures.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`);
  const d = new Date();
  const stamp = `D:${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
  object(3, `<< /Title ${pdfText(title)} /Producer ${pdfText('Cells')} /CreationDate (${stamp}) >>`);

  for (let i = 0; i < pictures.length; i++) {
    const pic = pictures[i];
    const [pageId, contentId, imageId] = [pageIds[i], pageIds[i] + 1, pageIds[i] + 2];
    const f = fitOnPage(pic.width, pic.height);
    const draw = `q ${f.dw.toFixed(2)} 0 0 ${f.dh.toFixed(2)} ${f.x.toFixed(2)} ${f.y.toFixed(2)} cm /Im0 Do Q`;
    object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f.page.w} ${f.page.h}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    object(contentId, [`<< /Length ${draw.length} >>\nstream\n`, draw, '\nendstream']);
    const pixels = await deflate(rgbOf(pic));
    object(imageId, [
      `<< /Type /XObject /Subtype /Image /Width ${pic.width} /Height ${pic.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${pixels.length} >>\nstream\n`,
      pixels,
      '\nendstream',
    ]);
  }

  const count = 4 + pictures.length * 3;
  const xref = length;
  put(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) put(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
