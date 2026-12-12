import { parseKey, toKey } from '../model/address';
import type { Sheet, Value } from '../model/types';
import type { SpillArea } from '../engine/spill';
import { headerRows, readPivot } from './spec';

// How a pivot's output is drawn: its header rows and its total and subtotal rows (and the total
// column of a PIVOTARPOR) stand out, wherever the table grows or shrinks to.

export type PivotLook = 'head' | 'total';

const PIVOT = /^=\s*(AGRUPARPOR|PIVOTARPOR|GROUPBY|PIVOTBY)\s*\(/i;

export function pivotLook(sheet: Sheet, values: Record<string, Value>, spills: Record<string, SpillArea>): Map<string, PivotLook> {
  const out = new Map<string, PivotLook>();
  for (const [anchor, area] of Object.entries(spills)) {
    const raw = sheet.cells[anchor]?.raw ?? '';
    if (!PIVOT.test(raw)) continue;
    const spec = readPivot(raw, sheet.name);
    const at = parseKey(anchor);
    const v = (i: number, j: number) => values[toKey(at.r + i, at.c + j)];
    const heads = spec ? headerRows(spec) : typeof v(0, 0) === 'string' && typeof v(1, area.cols - 1) === 'number' ? 1 : 0;
    const labels = spec ? spec.rows.length : 1;
    const totalCols = new Set<number>();
    for (let j = labels; j < area.cols; j++) if (v(0, j) === 'Total') totalCols.add(j);
    for (let i = 0; i < area.rows; i++) {
      const isTotal = i >= heads && (v(i, 0) === 'Total' || (labels > 1 && v(i, 0) !== '' && v(i, labels - 1) === ''));
      for (let j = 0; j < area.cols; j++) {
        const key = toKey(at.r + i, at.c + j);
        if (i < heads) out.set(key, 'head');
        else if (isTotal || totalCols.has(j)) out.set(key, 'total');
      }
    }
  }
  return out;
}
