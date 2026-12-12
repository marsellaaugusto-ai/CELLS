// The book calculated again with some data replaced; nothing in the book changes.
import { evaluateWorkbook } from '../engine/evaluate';
import type { Value, Workbook } from '../model/types';

export function withValues(wb: Workbook, sheetId: string, values: Record<string, string | number>): Workbook {
  return {
    ...wb,
    sheets: wb.sheets.map((s) =>
      s.id !== sheetId ? s : { ...s, cells: { ...s.cells, ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { ...s.cells[k], raw: String(v) }])) } },
    ),
  };
}

/**
 * The book cut down to the sheet and the sheets its formulas read (by name, as "Hoja2!B3"):
 * the others can't change its results, and leaving them out makes each run much faster.
 */
const trimmed = new WeakMap<Workbook, Map<string, Workbook>>();
export function onlyNeeded(wb: Workbook, sheetId: string): Workbook {
  const cached = trimmed.get(wb)?.get(sheetId);
  if (cached) return cached;
  const keep = new Set([sheetId]);
  const queue = [sheetId];
  while (queue.length) {
    const s = wb.sheets.find((x) => x.id === queue.pop());
    if (!s) continue;
    const text = Object.values(s.cells).map((c) => (c.raw.startsWith('=') ? c.raw.toLowerCase() : '')).join('\n');
    for (const o of wb.sheets) {
      if (keep.has(o.id)) continue;
      const n = o.name.toLowerCase();
      if (text.includes(`${n}!`) || text.includes(`'${n.replace(/'/g, "''")}'!`)) {
        keep.add(o.id);
        queue.push(o.id);
      }
    }
  }
  const out = keep.size === wb.sheets.length ? wb : { ...wb, sheets: wb.sheets.filter((s) => keep.has(s.id)) };
  if (!trimmed.has(wb)) trimmed.set(wb, new Map());
  trimmed.get(wb)!.set(sheetId, out);
  return out;
}

/** The results with those data. */
export function resultsWith(wb: Workbook, sheetId: string, values: Record<string, string | number>, outputs: string[]): Value[] {
  const got = evaluateWorkbook(withValues(onlyNeeded(wb, sheetId), sheetId, values)).values[sheetId] ?? {};
  return outputs.map((k) => got[k] ?? null);
}

export const asNumber = (v: Value): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
