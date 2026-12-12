import { parseKey, toKey } from '../model/address';
import { filteredRows } from '../model/autoFilter';
import type { Sheet, Value } from '../model/types';
import type { Finding } from '../equations/audit';
import { parseFormula, walk, type Node } from '../equations/parse';

// Three ways a column total goes wrong without an error showing:
//  · a SUMA (or PROMEDIO, MAX…) whose range stops a row or more short of the list it adds up,
//    usually because a row was added at the end and the formula wasn't stretched;
//  · a total typed by hand ("Total" in its row) that doesn't match the numbers above it;
//  · a SUMA over rows that are hidden or left out by a filter: it still adds them, while
//    SUBTOTALES or AGREGAR would leave them out.

/** Functions that summarize a range, in Spanish and English (as the parser leaves them). */
const SUMMARY = new Set([
  'SUM', 'SUMA', 'AVERAGE', 'PROMEDIO', 'COUNT', 'CONTAR', 'COUNTA', 'CONTARA', 'MAX', 'MIN',
  'PRODUCT', 'PRODUCTO', 'MEDIAN', 'MEDIANA',
]);
const TOTAL_LABEL = /^\s*(sub)?total(es)?\b|^\s*suma\b|^\s*sum\b/i;

const num = (v: Value | undefined): v is number => typeof v === 'number';
const fmt = (x: number) => String(+x.toPrecision(10)).replace('.', ',');

interface ColRange { c: number; r0: number; r1: number; text: string }

/** The single-column ranges a summary function reads, as written in the formula. */
function summaryRanges(tree: Node): ColRange[] {
  const out: ColRange[] = [];
  for (const n of walk(tree)) {
    if (n.t !== 'fn' || !SUMMARY.has(n.f)) continue;
    for (const a of n.args) {
      if (a.t !== 'range' || a.sheet) continue;
      const p = parseKey(a.from), q = parseKey(a.to);
      if (p.c !== q.c || q.r - p.r > 100_000) continue;
      out.push({ c: p.c, r0: Math.min(p.r, q.r), r1: Math.max(p.r, q.r), text: `${a.from}:${a.to}` });
    }
  }
  return out;
}

const isFormula = (raw?: string) => !!raw && raw.length > 1 && raw.startsWith('=');

/**
 * A total of the list above it: a formula that summarizes its own column (=SUMA(B2:B9) in B10),
 * or a number in a row labelled "Total". It isn't one more datum of the column.
 */
export function isColumnTotal(sheet: Sheet, values: Record<string, Value>, key: string): boolean {
  const raw = sheet.cells[key]?.raw;
  const { r, c } = parseKey(key);
  if (isFormula(raw)) {
    if (/^=\s*(SUBTOTALES|SUBTOTAL|AGREGAR|AGGREGATE)\(/i.test(raw!)) return true;
    try {
      return summaryRanges(parseFormula(raw!)).some((g) => g.c === c && g.r1 < r);
    } catch {
      return false;
    }
  }
  for (let cc = c - 1; cc >= Math.max(0, c - 8); cc--) {
    const t = values[toKey(r, cc)];
    if (typeof t === 'string' && t.trim()) return TOTAL_LABEL.test(t);
  }
  return false;
}

export function sumChecks(sheet: Sheet, values: Record<string, Value>): Finding[] {
  const findings: Finding[] = [];
  const at = (r: number, c: number) => values[toKey(r, c)];
  const hidden = new Set<number>([...(sheet.layout?.hiddenRows ?? []), ...filteredRows(sheet, values, sheet.layout?.autoFilter)]);

  // 1. Ranges that stop short of the end (or the start) of their list of numbers.
  const short: { key: string; why: string }[] = [];
  const overHidden: { key: string; why: string }[] = [];
  for (const [key, cell] of Object.entries(sheet.cells)) {
    if (!isFormula(cell.raw)) continue;
    let tree: Node;
    try { tree = parseFormula(cell.raw); } catch { continue; }
    const here = parseKey(key);
    for (const g of summaryRanges(tree)) {
      if (g.r1 - g.r0 < 1) continue; // a range of one cell is not a list
      const left: number[] = [];
      const limit = here.c === g.c ? here.r - 1 : g.r1 + 50;
      for (let r = g.r1 + 1; r <= limit; r++) {
        if (!num(at(r, g.c)) || hidden.has(r)) break;
        left.push(r);
      }
      // Only for a total: the formula sits right after the numbers it misses, or in another column
      // below the whole list (a running sum, =SUMA(B$2:B5) on row 5, reads up to its own row).
      const last = left[left.length - 1];
      const isTotal = here.c === g.c ? last === here.r - 1 : here.r > last;
      if (left.length && isTotal) {
        const end = toKey(left[left.length - 1], g.c);
        short.push({ key, why: `${key} lee ${g.text}, pero la lista sigue hasta ${end}: ${left.length === 1 ? 'la fila' : `las ${left.length} filas`} de abajo no ${left.length === 1 ? 'entra' : 'entran'} en el cálculo.` });
      }
      const skipped = [];
      for (let r = g.r0; r <= g.r1 && skipped.length < 50; r++) if (hidden.has(r) && num(at(r, g.c))) skipped.push(r + 1);
      if (skipped.length) {
        overHidden.push({ key, why: `${key} lee ${g.text} y cuenta ${skipped.length === 1 ? 'la fila' : 'las filas'} ${skipped.slice(0, 6).join(', ')}${skipped.length > 6 ? '…' : ''}, que ${skipped.length === 1 ? 'está oculta o filtrada' : 'están ocultas o filtradas'}.` });
      }
    }
  }
  if (short.length) {
    findings.push({
      kind: 'short-range', severity: 'warn', sheetId: sheet.id, key: short[0].key,
      title: `${short.length === 1 ? 'Un rango no llega' : `${short.length} rangos no llegan`} al final de su lista`,
      detail: `${short.slice(0, 2).map((s) => s.why).join(' ')} Si se agregaron filas, estirá el rango.`,
      more: short.slice(1).map((s) => s.key),
    });
  }
  if (overHidden.length) {
    findings.push({
      kind: 'hidden-rows', severity: 'info', sheetId: sheet.id, key: overHidden[0].key,
      title: `${overHidden.length === 1 ? 'Una fórmula suma' : `${overHidden.length} fórmulas suman`} filas ocultas o filtradas`,
      detail: `${overHidden[0].why} Si el total tiene que ser de lo que se ve, usá SUBTOTALES(109; …) o AGREGAR(9; 5; …).`,
      more: overHidden.slice(1).map((s) => s.key),
    });
  }

  // 2. Totals typed by hand that don't match the numbers above them.
  for (const [key, cell] of Object.entries(sheet.cells)) {
    if (isFormula(cell.raw)) continue;
    const v = values[key];
    if (!num(v)) continue;
    const { r, c } = parseKey(key);
    let label = '';
    for (let cc = c - 1; cc >= Math.max(0, c - 8) && !label; cc--) {
      const t = at(r, cc);
      if (typeof t === 'string' && t.trim()) label = t;
    }
    if (!TOTAL_LABEL.test(label)) continue;
    let sum = 0, n = 0, rr = r - 1;
    for (; rr >= 0 && num(at(rr, c)); rr--) {
      if (TOTAL_LABEL.test(String(at(rr, c - 1) ?? ''))) break; // a subtotal above: stop there
      sum += at(rr, c) as number;
      n++;
    }
    if (n < 2) continue;
    const tol = 1e-9 * Math.max(1, Math.abs(sum), Math.abs(v));
    if (Math.abs(sum - v) <= Math.max(tol, 0.005)) continue; // a total rounded to cents still matches
    findings.push({
      kind: 'hand-total', severity: 'warn', sheetId: sheet.id, key,
      title: `Total escrito a mano que no coincide (${label.trim()})`,
      detail: `${key} vale ${fmt(v)} y los ${n} números de arriba (${toKey(rr + 1, c)}:${toKey(r - 1, c)}) suman ${fmt(sum)}. Con =SUMA(${toKey(rr + 1, c)}:${toKey(r - 1, c)}) se mantiene al día.`,
    });
  }
  return findings;
}
