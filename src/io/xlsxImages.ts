import type ExcelJSNs from 'exceljs';
import type { SheetImage } from '../model/images';
import type { SheetLayout } from '../model/types';

// Pictures between Cells and Excel: Cells' images go out as pictures anchored at their cell with
// their size; an Excel file's pictures come in the same way.

const COL_W = 112; // Cells' default column width, in pixels (components/Grid.tsx)
const ROW_H = 24;
const EMU = 9525; // per pixel

const colW = (layout: SheetLayout, c: number) => layout.colWidths?.[c] ?? COL_W;
const rowH = (layout: SheetLayout, r: number) => layout.rowHeights?.[r] ?? ROW_H;

/** Adds the sheet's images to the Excel sheet. */
export function writeImages(x: ExcelJSNs.Workbook, ws: ExcelJSNs.Worksheet, layout: SheetLayout) {
  for (const img of layout.images ?? []) {
    const m = /^data:image\/(png|jpe?g|gif);base64,(.+)$/.exec(img.src);
    if (!m) continue;
    const id = x.addImage({ base64: m[2], extension: (m[1] === 'jpg' ? 'jpeg' : m[1]) as 'png' | 'jpeg' | 'gif' });
    const col = img.at.c + Math.min(0.99, (img.dx ?? 0) / colW(layout, img.at.c));
    const row = img.at.r + Math.min(0.99, (img.dy ?? 0) / rowH(layout, img.at.r));
    ws.addImage(id, { tl: { col, row } as ExcelJSNs.Anchor, ext: { width: img.w, height: img.h }, editAs: 'oneCell' });
  }
}

function toBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

interface Anchor {
  nativeCol: number;
  nativeRow: number;
  nativeColOff?: number;
  nativeRowOff?: number;
}

/** The Excel sheet's pictures as images of the sheet (those it can read). */
export function readImages(x: ExcelJSNs.Workbook, ws: ExcelJSNs.Worksheet, layout: SheetLayout): SheetImage[] {
  const out: SheetImage[] = [];
  for (const pic of ws.getImages()) {
    const media = x.getImage(Number(pic.imageId)) as { buffer?: ArrayBuffer | Uint8Array; base64?: string; extension?: string } | undefined;
    if (!media) continue;
    const ext = media.extension === 'jpg' ? 'jpeg' : media.extension ?? 'png';
    if (!/^(png|jpeg|gif)$/.test(ext)) continue;
    const data = media.base64?.replace(/^data:[^,]+,/, '') ?? (media.buffer ? toBase64(media.buffer) : '');
    if (!data) continue;
    const range = pic.range as unknown as { tl: Anchor; br?: Anchor; ext?: { width: number; height: number } };
    const tl = range.tl;
    const at = { r: tl.nativeRow, c: tl.nativeCol };
    const dx = Math.round((tl.nativeColOff ?? 0) / EMU), dy = Math.round((tl.nativeRowOff ?? 0) / EMU);
    let w = range.ext?.width ?? 0, h = range.ext?.height ?? 0;
    if ((!w || !h) && range.br) {
      // Two corners: the size from the columns and rows in between, as Cells draws them.
      const xAt = (a: Anchor) => Array.from({ length: a.nativeCol }, (_, i) => colW(layout, i)).reduce((s, v) => s + v, 0) + (a.nativeColOff ?? 0) / EMU;
      const yAt = (a: Anchor) => Array.from({ length: a.nativeRow }, (_, i) => rowH(layout, i)).reduce((s, v) => s + v, 0) + (a.nativeRowOff ?? 0) / EMU;
      w = xAt(range.br) - xAt(tl);
      h = yAt(range.br) - yAt(tl);
    }
    out.push({ id: Math.random().toString(36).slice(2, 10), src: `data:image/${ext};base64,${data}`, at, dx, dy, w: Math.max(40, Math.round(w || 400)), h: Math.max(30, Math.round(h || 250)), title: 'Imagen', from: { kind: 'file' } });
  }
  return out;
}
