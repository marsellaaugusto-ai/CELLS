import { describe, expect, it } from 'vitest';
import type { Sheet } from './types';
import { clampSize, sizeOf, sizePatch, sizeScope } from './cellSize';

const sheet = (layout: Sheet['layout'] = {}): Sheet => ({ id: 's', name: 'Hoja1', rows: 100, cols: 26, cells: {}, layout }) as unknown as Sheet;
const rect = { r0: 1, c0: 1, r1: 3, c1: 2 };

describe('cell size', () => {
  it('makes the block square, keeping the other columns and rows', () => {
    const p = sizePatch(sheet({ colWidths: { 0: 90 }, rowHeights: { 9: 40 } }), rect, 20, 20);
    expect(p.colWidths).toEqual({ 0: 90, 1: 20, 2: 20 });
    expect(p.rowHeights).toEqual({ 1: 20, 2: 20, 3: 20, 9: 40 });
  });
  it('goes back to the normal size', () => {
    const p = sizePatch(sheet({ colWidths: { 1: 20, 5: 70 }, rowHeights: { 2: 20 } }), rect, null, null);
    expect(p.colWidths).toEqual({ 5: 70 });
    expect(p.rowHeights).toEqual({});
  });
  it('keeps sizes inside the limits', () => {
    expect(clampSize(2)).toBe(8);
    expect(clampSize(5000)).toBe(600);
    expect(clampSize(Number.NaN)).toBe(8);
    expect(clampSize(33.6)).toBe(34);
  });
  it('reads the size now and says what it changes', () => {
    expect(sizeOf(sheet({ colWidths: { 1: 50 } }), rect, { w: 112, h: 28 })).toEqual({ w: 50, h: 28 });
    expect(sizeScope(rect)).toBe('el ancho de las columnas B a C y el alto de las filas 2 a 4');
    expect(sizeScope({ r0: 0, c0: 0, r1: 0, c1: 0 })).toBe('el ancho de la columna A y el alto de la fila 1');
  });
});
