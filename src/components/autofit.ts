// Autoajustar el ancho (double click on a column's edge): the width that shows the widest
// thing in the column, as Excel does.
import { parseKey } from '../model/address';
import { formatValue } from '../engine/format';
import type { Sheet, Value } from '../model/types';
import { isError } from '../model/types';

let ctx: CanvasRenderingContext2D | null | undefined;

/** Width of `text` in pixels; numbers are set in a monospaced font (0.6 em a character). */
function textWidth(text: string, px: number, bold: boolean, mono: boolean) {
  if (mono) return text.length * 0.6 * px;
  if (ctx === undefined) ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  if (!ctx) return text.length * 0.55 * px;
  ctx.font = `${bold ? 'bold ' : ''}${px}px system-ui, sans-serif`;
  return ctx.measureText(text).width;
}

export function fitColumn(sheet: Sheet, values: Record<string, Value>, c: number, opts: { pad: number; baseSize: number; min: number; max?: number }): number | null {
  let widest = 0;
  for (const key of new Set([...Object.keys(sheet.cells), ...Object.keys(values)])) {
    if (parseKey(key).c !== c) continue;
    const v = values[key] ?? (sheet.cells[key]?.raw || null);
    if (v === null || v === '') continue;
    const fmt = sheet.cells[key]?.fmt;
    const text = isError(v) ? v.error : formatValue(v, fmt);
    for (const line of text.split('\n')) {
      const px = Math.round(((fmt?.fontSize ?? opts.baseSize) * 13) / 11);
      widest = Math.max(widest, textWidth(line, px, !!fmt?.bold, typeof v === 'number'));
    }
  }
  if (!widest) return null;
  return Math.min(opts.max ?? 640, Math.max(opts.min, Math.ceil(widest + 2 * opts.pad + 6)));
}
