import type { Unit } from '../units/units';
import { sameDim } from '../units/units';

// What stands out in a list of data (a column or a row): the numbers placed by rank on a heat
// scale, the values far from the rest (robust: the median and the median absolute deviation, so
// the odd value itself doesn't hide it), the ones a power of ten away (mm typed as m), the gaps,
// text among numbers, and units missing or different from the others.

export type Flag = 'outlier' | 'empty' | 'text' | 'error' | 'unit-missing' | 'unit-other' | 'unit-scale';

export interface Item {
  key: string;
  /** The value shown (number, text, error, or null for empty). */
  value: number | string | boolean | { error: string } | null;
  /** Its unit, declared or worked out (numbers only). */
  unit?: Unit;
}

export interface Mark {
  /** 0 (lowest) … 1 (highest), for numbers. */
  heat?: number;
  flag?: Flag;
  why?: string;
}

export interface LineSummary {
  count: number;
  min?: number;
  median?: number;
  max?: number;
  flags: { key: string; flag: Flag; why: string }[];
}

const isNum = (v: Item['value']): v is number => typeof v === 'number' && Number.isFinite(v);
const isErr = (v: Item['value']) => !!v && typeof v === 'object' && 'error' in v;
const isText = (v: Item['value']) => typeof v === 'string' && v.trim() !== '';

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** Text that is really a number ("12,5", "1.200") kept as text. */
export const numberAsText = (s: string) => /^\s*[-+]?\$?\s*\d{1,3}(?:[.\s]\d{3})*(?:,\d+)?\s*%?\s*$|^\s*[-+]?\d+(?:[.,]\d+)?\s*$/.test(s);

const fmtN = (x: number) => (Math.abs(x) >= 1e6 || (x !== 0 && Math.abs(x) < 1e-3) ? x.toExponential(2) : String(+x.toPrecision(4))).replace('.', ',');

/** How far a number is from the median, when that is far: a sentence, or null. */
export function outlierWhy(x: number, med: number, mad: number): string | null {
  // A power of ten away from the typical value: a classic slip of units or of a decimal point.
  if (med !== 0 && x !== 0 && Math.sign(x) === Math.sign(med)) {
    const ratio = Math.abs(x / med);
    const exp = Math.log10(ratio);
    const k = Math.round(exp);
    if (Math.abs(k) >= 2 && Math.abs(exp - k) < 0.2 && (mad === 0 || Math.abs(x - med) / (1.4826 * mad) > 3)) {
      return `Es unas ${k > 0 ? `${fmtN(10 ** k)} veces más grande` : `${fmtN(10 ** -k)} veces más chico`} que lo típico (${fmtN(med)}): ¿un error de escala (mm por m, miles) o de coma?`;
    }
  }
  if (mad === 0) return null;
  const z = (x - med) / (1.4826 * mad);
  if (Math.abs(z) > 3.5) return `Muy ${z > 0 ? 'alto' : 'bajo'} para esta lista: lo típico es ${fmtN(med)} y está a ${fmtN(Math.abs(z))} desvíos.`;
  return null;
}

/**
 * The marks of one line of data. `items` are in order; leading text (the titles of the line) is
 * left alone. Needs three numbers or more to say that something stands out.
 */
export function analyzeLine(items: Item[]): { marks: Map<string, Mark>; summary: LineSummary } {
  const marks = new Map<string, Mark>();
  const summary: LineSummary = { count: 0, flags: [] };
  // Titles: the text before the first number (or error).
  let start = items.findIndex((it) => isNum(it.value) || isErr(it.value));
  if (start < 0) return { marks, summary };
  // Trailing empty cells don't count.
  let end = items.length - 1;
  while (end > start && items[end].value === null) end--;
  const body = items.slice(start, end + 1);
  const nums = body.filter((it) => isNum(it.value)) as (Item & { value: number })[];
  summary.count = nums.length;
  const flag = (key: string, f: Flag, why: string) => {
    marks.set(key, { ...marks.get(key), flag: f, why });
    summary.flags.push({ key, flag: f, why });
  };

  // Heat: by rank, so one huge value doesn't wash the others out.
  const sorted = nums.map((it) => it.value).sort((a, b) => a - b);
  const rank = (x: number) => {
    if (sorted.length < 2) return 0.5;
    let lo = 0;
    while (lo < sorted.length && sorted[lo] < x) lo++;
    let hi = lo;
    while (hi < sorted.length && sorted[hi] === x) hi++;
    return (lo + hi - 1) / 2 / (sorted.length - 1);
  };
  for (const it of nums) marks.set(it.key, { heat: rank(it.value) });
  if (!nums.length) return { marks, summary };
  const med = median(sorted);
  summary.min = sorted[0];
  summary.max = sorted[sorted.length - 1];
  summary.median = med;

  for (const it of body) {
    if (isErr(it.value)) flag(it.key, 'error', `Da un error (${(it.value as { error: string }).error}).`);
  }
  const mostlyNumbers = nums.length >= 3 && nums.length >= 0.6 * body.filter((it) => it.value !== null).length;
  if (mostlyNumbers) {
    for (const it of body) {
      if (it.value === null) flag(it.key, 'empty', 'Falta este dato: está vacía entre números.');
      else if (isText(it.value)) {
        const t = it.value as string;
        flag(it.key, 'text', numberAsText(t) ? `«${t}» es un número guardado como texto: no entra en las cuentas.` : `«${t}» es texto en medio de números.`);
      }
    }
  }
  if (nums.length >= 4) {
    const mad = median(sorted.map((x) => Math.abs(x - med)));
    for (const it of nums) {
      const why = outlierWhy(it.value, med, mad);
      if (why) flag(it.key, 'outlier', why);
    }
  }
  // Units: when most numbers have one, the ones without or with another stand out.
  const withUnit = nums.filter((it) => it.unit && it.unit.label);
  if (withUnit.length >= 2 && withUnit.length >= nums.length / 2) {
    const counts = new Map<string, { n: number; unit: Unit }>();
    for (const it of withUnit) {
      const k = it.unit!.label;
      counts.set(k, { n: (counts.get(k)?.n ?? 0) + 1, unit: it.unit! });
    }
    const main = [...counts.values()].sort((a, b) => b.n - a.n)[0].unit;
    for (const it of nums) {
      if (marks.get(it.key)?.flag) continue;
      if (!it.unit || !it.unit.label) flag(it.key, 'unit-missing', `No tiene unidad y las demás están en ${main.label}.`);
      else if (!sameDim(it.unit.dim, main.dim)) flag(it.key, 'unit-other', `Está en ${it.unit.label} y las demás en ${main.label}: no es la misma magnitud.`);
      else if (Math.abs(it.unit.scale / main.scale - 1) > 1e-9) flag(it.key, 'unit-scale', `Está en ${it.unit.label} y las demás en ${main.label}: ojo al sumarlas o compararlas.`);
    }
  }
  return { marks, summary };
}
