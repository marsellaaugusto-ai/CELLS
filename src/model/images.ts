import { moveIndex, type StructureChange } from './structure';

// Pictures placed on a sheet, as in Excel: a chart, a canvas, a 3D view or an equation diagram
// turned into a PNG and anchored at a cell. The anchor is a row and a column (numbers, not an
// address), so inserting rows moves it without reading the picture's data as a reference.

export type ImageSource = 'chart' | 'canvas' | 'view3d' | 'diagram' | 'trajectory' | 'file';

export interface SheetImage {
  id: string;
  /** A PNG (or JPEG) as a data URL. */
  src: string;
  /** The cell its top-left corner sits in (0-based), and how far into it. */
  at: { r: number; c: number };
  dx?: number;
  dy?: number;
  /** Its size on the sheet at 100 % zoom, in CSS pixels. */
  w: number;
  h: number;
  title?: string;
  /** What it was made from, to draw it again with the data of now (Actualizar). */
  from?: { kind: ImageSource; id?: string };
}

/** The images after inserting or deleting rows or columns: they move with their cell, or to the first one after a deleted block. */
export function moveImages(images: SheetImage[] | undefined, ch: StructureChange): SheetImage[] | undefined {
  if (!images) return images;
  return images.map((img) => {
    const i = ch.axis === 'row' ? img.at.r : img.at.c;
    const n = moveIndex(i, ch) ?? ch.at;
    if (n === i) return img;
    return { ...img, at: ch.axis === 'row' ? { ...img.at, r: n } : { ...img.at, c: n } };
  });
}

/** A size that keeps the picture's shape and fits in `max` pixels of width. */
export function fitSize(w: number, h: number, max = 560): { w: number; h: number } {
  const k = w > max ? max / w : 1;
  return { w: Math.round(w * k), h: Math.round(h * k) };
}
