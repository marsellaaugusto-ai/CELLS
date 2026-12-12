// Data validation rules (Excel's "validación de datos"): a list of allowed values, or a number
// (any, or whole) between two limits, above or below one. Cells keeps what is typed even when it
// breaks the rule, as a warning: the cell is marked and says why, and the Auditoría lists it.

import type { NumberRule, RuleOp, Validation, Value } from '../model/types';

export type { NumberRule, RuleOp };

const fmt = (x: number) => String(+x.toPrecision(10)).replace('.', ',');

export const OP_TEXT: Record<RuleOp, string> = {
  between: 'entre',
  notBetween: 'fuera de',
  greaterThan: 'mayor que',
  lessThan: 'menor que',
  greaterThanOrEqual: 'mayor o igual que',
  lessThanOrEqual: 'menor o igual que',
  equal: 'igual a',
  notEqual: 'distinto de',
};

/** The rule in words: "un número entre 0 y 250". */
export function ruleText(r: NumberRule): string {
  const what = r.kind === 'whole' ? 'un número entero' : 'un número';
  if (r.op === 'between' || r.op === 'notBetween') return `${what} ${r.op === 'between' ? 'entre' : 'fuera de'} ${fmt(r.a)} y ${fmt(r.b ?? r.a)}`;
  return `${what} ${OP_TEXT[r.op]} ${fmt(r.a)}`;
}

/** The numeric rule of a validation (its own, or read from Excel's); null for lists and others. */
export function numberRule(v: Validation | undefined): NumberRule | null {
  if (!v) return null;
  if (v.rule) return v.rule;
  const x = v.excel as { type?: string; operator?: string; formulae?: unknown[] } | undefined;
  if (!x || (x.type !== 'decimal' && x.type !== 'whole')) return null;
  const nums = (x.formulae ?? []).map((f) => Number(String(f).replace(',', '.')));
  if (!nums.length || nums.some((n) => !Number.isFinite(n))) return null; // limits from cells: not read
  const op = (x.operator ?? 'between') as RuleOp;
  return { kind: x.type, op: op in OP_TEXT ? op : 'between', a: nums[0], b: nums[1] };
}

/** Excel's form of a numeric rule, to write it in the file. */
export function excelRule(r: NumberRule): unknown {
  const formulae = r.op === 'between' || r.op === 'notBetween' ? [r.a, r.b ?? r.a] : [r.a];
  return { type: r.kind, operator: r.op, allowBlank: true, formulae, showErrorMessage: true, errorStyle: 'warning', error: `Tiene que ser ${ruleText(r)}.` };
}

const okBy = (r: NumberRule, x: number): boolean => {
  const lo = Math.min(r.a, r.b ?? r.a), hi = Math.max(r.a, r.b ?? r.a);
  switch (r.op) {
    case 'between': return x >= lo && x <= hi;
    case 'notBetween': return x < lo || x > hi;
    case 'greaterThan': return x > r.a;
    case 'lessThan': return x < r.a;
    case 'greaterThanOrEqual': return x >= r.a;
    case 'lessThanOrEqual': return x <= r.a;
    case 'equal': return x === r.a;
    case 'notEqual': return x !== r.a;
  }
};

/** Why a value breaks its cell's rule, or null when it doesn't (empty cells never do). */
export function breaksRule(v: Validation | undefined, value: Value | undefined): string | null {
  if (!v || value === null || value === undefined || value === '') return null;
  const r = numberRule(v);
  if (r) {
    if (typeof value !== 'number') return `Tiene que ser ${ruleText(r)} y es «${typeof value === 'object' ? (value as { error: string }).error : String(value)}».`;
    if (r.kind === 'whole' && !Number.isInteger(value)) return `Tiene que ser ${ruleText(r)} y vale ${fmt(value)}.`;
    return okBy(r, value) ? null : `Vale ${fmt(value)} y tiene que ser ${ruleText(r)}.`;
  }
  if (v.list && v.list.length) {
    const text = String(value).trim().toLowerCase();
    return v.list.some((o) => o.trim().toLowerCase() === text) ? null : `«${String(value)}» no está en la lista (${v.list.slice(0, 5).join(', ')}${v.list.length > 5 ? '…' : ''}).`;
  }
  return null;
}
