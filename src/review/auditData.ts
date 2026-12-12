import { parseKey, toKey } from '../model/address';
import type { Value, Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import type { Finding } from '../equations/audit';
import type { UnitResult } from '../units/infer';
import type { Unit } from '../units/units';
import { analyzeLine, type Item } from './lineStats';
import { breaksRule } from './rules';
import { isColumnTotal, sumChecks } from './sumChecks';

// The data side of the audit: per column (each block of consecutive cells is a list of its own),
// the values far from the rest, numbers kept as text, and units missing or of another magnitude;
// plus the formulas whose units don't add up. The same reading the context analysis does on one
// row and column, done for the whole book.

/** A header's unit is the same for the whole column: it says nothing about one cell against the rest. */
const strong = (u: Unit | undefined) => (u?.fromHeader ? undefined : u);

/** Splits a column into blocks separated by two or more empty cells (one gap is a missing datum). */
function blocks(rows: number[]): number[][] {
  const out: number[][] = [];
  for (const r of rows) {
    const cur = out[out.length - 1];
    if (cur && r - cur[cur.length - 1] <= 2) cur.push(r);
    else out.push([r]);
  }
  return out;
}

export function auditData(wb: Workbook, evaluation: Evaluation, units?: UnitResult | null): Finding[] {
  const findings: Finding[] = [];
  for (const sheet of wb.sheets) {
    const values = evaluation.values[sheet.id] ?? {};
    const sheetUnits = units?.units[sheet.id];
    const byCol = new Map<number, number[]>();
    const shown = (k: string): Value | undefined => values[k] ?? (sheet.cells[k]?.raw ? sheet.cells[k].raw : undefined);
    for (const k of new Set([...Object.keys(sheet.cells), ...Object.keys(values)])) {
      const v = shown(k);
      if (v === null || v === undefined || v === '') continue;
      const { r, c } = parseKey(k);
      byCol.set(c, [...(byCol.get(c) ?? []), r]);
    }
    const outliers: Finding[] = [];
    const asText: string[] = [];
    const unitKeys: { key: string; why: string }[] = [];
    for (const [c, rows] of byCol) {
      for (const block of blocks(rows.sort((a, b) => a - b))) {
        const items: Item[] = [];
        for (let r = block[0]; r <= block[block.length - 1]; r++) {
          const key = toKey(r, c);
          const v = values[key] ?? null;
          // A total isn't one more datum: it would always look far from the rest.
          const skip = v === '' || (typeof v === 'number' && isColumnTotal(sheet, values, key));
          items.push({ key, value: skip ? null : (v as Item['value']), unit: strong(sheetUnits?.[key]) });
        }
        for (const f of analyzeLine(items).summary.flags) {
          if (f.flag === 'outlier') {
            outliers.push({ kind: 'outlier', severity: 'warn', sheetId: sheet.id, key: f.key, title: `Valor fuera de lo común en la columna ${f.key.replace(/\d+$/, '')}`, detail: f.why });
          } else if (f.flag === 'text' && f.why.includes('número guardado como texto')) asText.push(f.key);
          else if (f.flag === 'unit-missing' || f.flag === 'unit-other' || f.flag === 'unit-scale') unitKeys.push({ key: f.key, why: f.why });
        }
      }
    }
    findings.push(...outliers);
    if (asText.length) {
      findings.push({
        kind: 'as-text', severity: 'warn', sheetId: sheet.id, key: asText[0],
        title: `${asText.length} número${asText.length === 1 ? '' : 's'} guardado${asText.length === 1 ? '' : 's'} como texto`,
        detail: 'Se ven como números pero son texto: SUMA y PROMEDIO no los cuentan. Escribilos de nuevo como número (sin apóstrofo ni espacios de más).',
        more: asText.slice(1),
      });
    }
    for (const u of unitKeys) {
      findings.push({ kind: 'units', severity: 'info', sheetId: sheet.id, key: u.key, title: 'Unidad distinta al resto de su columna', detail: u.why });
    }
    // Values that break their cell's validation rule (typed anyway, or calculated).
    const broken = Object.entries(sheet.cells)
      .map(([key, cell]) => ({ key, why: cell.validation ? breaksRule(cell.validation, values[key]) : null }))
      .filter((b): b is { key: string; why: string } => !!b.why);
    if (broken.length) {
      findings.push({
        kind: 'rule', severity: 'warn', sheetId: sheet.id, key: broken[0].key,
        title: `${broken.length} celda${broken.length === 1 ? ' no cumple' : 's no cumplen'} su validación`,
        detail: broken.slice(0, 3).map((b) => `${b.key}: ${b.why}`).join(' '),
        more: broken.slice(1).map((b) => b.key),
      });
    }
    findings.push(...sumChecks(sheet, values));
    for (const [key, why] of Object.entries(units?.issues[sheet.id] ?? {})) {
      findings.push({ kind: 'units', severity: 'warn', sheetId: sheet.id, key, title: 'Las unidades de la fórmula no cierran', detail: why });
    }
  }
  return findings;
}
