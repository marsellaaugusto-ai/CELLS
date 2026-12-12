// The units of formulas, worked out from the units of the cells they read (dimensional analysis):
// kN times m is kN·m, metres over seconds is m/s. Along the way it finds the mistakes units make
// visible: adding metres to seconds (different quantities), adding metres to centimetres (same
// quantity, but the numbers aren't in the same scale, so the sum is wrong), the sine of a length.
// Plain numbers and cells without a unit don't take part: a book without units shows nothing new.

import { parseFormula, type Node } from '../equations/parse';
import { SPANISH_FUNCTIONS } from '../engine/translate';
import { parseKey, toKey } from '../model/address';
import type { Sheet, Workbook } from '../model/types';
import { constantNamed } from './constants';
import { hasHeaderUnits, headerUnits } from './headers';
import { angleOnly, describeDim, dimensionless, quantityName, ONE, over, parseUnit, power, sameDim, times, type Unit } from './units';

export interface UnitResult {
  /** The unit each cell shows, by sheet id and key: declared, or worked out for a formula. */
  units: Record<string, Record<string, Unit>>;
  /** What's wrong with a cell's units, by sheet id and key. */
  issues: Record<string, Record<string, string>>;
}

const ENGLISH = new Map(Object.entries(SPANISH_FUNCTIONS).map(([es, en]) => [es.toUpperCase(), en.toUpperCase()]));
const english = (f: string) => ENGLISH.get(f.toUpperCase()) ?? f.toUpperCase();

/** Keep the unit, and every argument must agree with it. */
const SAME = new Set(['SUM', 'MIN', 'MAX', 'AVERAGE', 'MEDIAN', 'ABS', 'ROUND', 'ROUNDUP', 'ROUNDDOWN', 'CEILING', 'FLOOR', 'MROUND', 'TRUNC', 'STDEV', 'STDEV.S', 'STDEV.P', 'LARGE', 'SMALL', 'MODE', 'AVERAGEA', 'MAXA', 'MINA']);
/** Need a number without dimension (an angle is fine) and give one. */
const PURE = new Set(['SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN', 'SINH', 'COSH', 'TANH', 'EXP', 'LN', 'LOG', 'LOG10']);

/** True when the book has any unit (otherwise nothing needs to be worked out). */
export function hasUnits(wb: Workbook): boolean {
  return (
    wb.sheets.some((s) => Object.values(s.cells).some((c) => c.fmt?.unit || /CONSTANTE?\(/i.test(c.raw))) || hasHeaderUnits(wb.sheets)
  );
}

export function inferUnits(wb: Workbook): UnitResult {
  const out: UnitResult = { units: {}, issues: {} };
  const byName = new Map(wb.sheets.map((s) => [s.name.toLowerCase(), s]));
  const memo = new Map<string, Unit | null>();
  const busy = new Set<string>();

  const headers = new Map<string, (key: string) => Unit | null>();
  const fromHeader = (sheet: Sheet, key: string): Unit | null => {
    if (!headers.has(sheet.id)) headers.set(sheet.id, headerUnits(sheet));
    return headers.get(sheet.id)!(key);
  };
  /** The unit set on the cell, or else the one its column's header names ("Carga [kN]"). */
  const declared = (sheet: Sheet, key: string): Unit | null => {
    const label = sheet.cells[key]?.fmt?.unit;
    return label ? parseUnit(label) : fromHeader(sheet, key);
  };

  function cellUnit(sheet: Sheet, key: string): Unit | null {
    const id = `${sheet.id}!${key}`;
    if (memo.has(id)) return memo.get(id)!;
    if (busy.has(id)) return declared(sheet, key); // a loop: what it says it is
    const cell = sheet.cells[key];
    const own = declared(sheet, key);
    let unit = own;
    if (cell?.raw.startsWith('=')) {
      busy.add(id);
      const problems: string[] = [];
      let got: Unit | null = null;
      try {
        got = infer(parseFormula(cell.raw), sheet, problems);
      } catch {
        got = null;
      }
      busy.delete(id);
      if (own && got && !own.fromHeader) {
        const says = sheet.cells[key]?.fmt?.unit ? 'la celda dice' : 'el encabezado dice';
        if (!sameDim(own.dim, got.dim)) problems.push(`La fórmula da ${show(got)}, pero ${says} ${own.label}.`);
        else if (!close(own.scale, got.scale)) problems.push(`La fórmula da ${got.label} y ${says} ${own.label}: los números no están en la misma escala (×${fmt(got.scale / own.scale)}). Usá CONVERTIR.`);
      }
      // A header's unit gives way to what the formula works out.
      unit = own?.fromHeader ? got ?? own : own ?? got;
      if (problems.length) (out.issues[sheet.id] ??= {})[key] = problems[0];
    }
    memo.set(id, unit);
    if (unit && (unit.label || !dimensionless(unit))) (out.units[sheet.id] ??= {})[key] = unit;
    return unit;
  }

  /** Two units that are added (or compared, or the two answers of an IF) must agree. */
  function agree(a: Unit | null, b: Unit | null, problems: string[], what: string): Unit | null {
    if (!a || !b) return a ?? b;
    if (!sameDim(a.dim, b.dim)) problems.push(`${what} ${show(a)} con ${show(b)}: no son la misma magnitud, el resultado no tiene sentido físico.`);
    else if (angleOnly(a, b)) problems.push(`${what} ${show(a)} con ${show(b)}: una cuenta ángulo y la otra vueltas o ciclos; difieren en 2π (ω = 2π·f). Convertí antes con CONVERTIR.`);
    else if (a.kind && b.kind && a.kind !== b.kind) problems.push(`${what} ${a.kind} (${a.label}) con ${b.kind} (${b.label}): tienen la misma dimensión pero no son la misma magnitud.`);
    else if (!close(a.scale, b.scale)) problems.push(`${what} ${a.label} con ${b.label}: misma magnitud pero distinta escala (×${fmt(b.scale / a.scale)}). Convertí antes con CONVERTIR.`);
    return a;
  }

  function infer(n: Node, sheet: Sheet, problems: string[]): Unit | null {
    switch (n.t) {
      case 'num':
      case 'str':
      case 'bool':
      case 'err':
      case 'ext':
      case 'name':
        return null;
      case 'ref': {
        const s = n.sheet ? byName.get(n.sheet.replace(/^'|'$/g, '').toLowerCase()) : sheet;
        return s ? cellUnit(s, n.key.replace(/\$/g, '')) : null;
      }
      case 'range': {
        const s = n.sheet ? byName.get(n.sheet.replace(/^'|'$/g, '').toLowerCase()) : sheet;
        if (!s) return null;
        const a = parseKey(n.from.replace(/\$/g, '')), b = parseKey(n.to.replace(/\$/g, ''));
        let acc: Unit | null = null;
        const cells = (Math.abs(b.r - a.r) + 1) * (Math.abs(b.c - a.c) + 1);
        if (cells > 20000) return null;
        for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++)
          for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) {
            const k = toKey(r, c);
            if (!s.cells[k]) continue;
            acc = agree(acc, cellUnit(s, k), problems, 'El rango mezcla');
          }
        return acc;
      }
      case 'par':
      case 'neg':
      case 'pct':
        return infer(n.a, sheet, problems);
      case 'op': {
        const a = infer(n.a, sheet, problems), b = infer(n.b, sheet, problems);
        switch (n.o) {
          case '+':
          case '-':
            if (n.o === '+' && a?.log === 'level' && b?.log === 'level') problems.push(logSum(a));
            return agree(a, b, problems, n.o === '+' ? 'Sumás' : 'Restás');
          case '*':
            return a && b ? times(a, b) : a ?? b;
          case '/':
            return a && b ? over(a, b) : a ? a : b ? over(ONE, b) : null;
          case '^': {
            if (!a) return null;
            const e = literal(n.b);
            if (e === null) {
              if (!dimensionless(a) && !a.fromHeader) problems.push(`${a.label} elevado a un exponente que no es un número fijo: la unidad no queda definida.`);
              return null;
            }
            return power(a, e);
          }
          case '&':
            return null;
          default:
            // Comparisons: both sides must be the same quantity; the answer is true/false.
            agree(a, b, problems, 'Comparás');
            return null;
        }
      }
      case 'fn': {
        const f = english(n.f);
        const args = (i: number) => (n.args[i] ? infer(n.args[i], sheet, problems) : null);
        if (SAME.has(f)) {
          // The first argument carries the unit (ROUND's digits, LARGE's k don't).
          const many = f === 'ROUND' || f === 'ROUNDUP' || f === 'ROUNDDOWN' || f === 'TRUNC' || f === 'LARGE' || f === 'SMALL' ? 1 : n.args.length;
          let acc: Unit | null = null;
          for (let i = 0; i < many; i++) acc = agree(acc, args(i), problems, 'Sumás');
          if (f === 'SUM' && acc?.log === 'level') problems.push(logSum(acc));
          if ((f === 'AVERAGE' || f === 'AVERAGEA') && acc?.log) problems.push(logAverage(acc));
          return acc;
        }
        if (f === 'PRODUCT') return n.args.reduce<Unit | null>((acc, _, i) => {
          const u = args(i);
          return acc && u ? times(acc, u) : acc ?? u;
        }, null);
        if (f === 'SQRT') {
          const a = args(0);
          return a ? power(a, 0.5) : null;
        }
        if (f === 'POWER') {
          const a = args(0), e = n.args[1] ? literal(n.args[1]) : null;
          return a && e !== null ? power(a, e) : null;
        }
        if (PURE.has(f)) {
          const a = args(0);
          if (a && !dimensionless(a) && !a.fromHeader) problems.push(`${f.toLowerCase()} de ${show(a)}: necesita un número sin unidad (o un ángulo).`);
          return null;
        }
        if (f === 'CONSTANT') {
          const c = n.args[0]?.t === 'str' ? constantNamed(n.args[0].v) : null;
          return c ? parseUnit(c.unit) : null;
        }
        if (f === 'IF') {
          args(0);
          return agree(args(1), args(2), problems, 'Las dos respuestas del SI tienen');
        }
        if (f === 'IFERROR') return agree(args(0), args(1), problems, 'Las dos respuestas tienen');
        if (f === 'CONVERT') {
          const x = args(0);
          const from = n.args[1]?.t === 'str' ? parseUnit(n.args[1].v) : null;
          const to = n.args[2]?.t === 'str' ? parseUnit(n.args[2].v) : null;
          if (x && from && !sameDim(x.dim, from.dim)) problems.push(`CONVERTIR recibe ${show(x)} pero dice que es ${from.label}.`);
          return to;
        }
        // Anything else: whatever its arguments are, its answer's unit isn't known.
        n.args.forEach((_, i) => args(i));
        return null;
      }
    }
  }

  for (const sheet of wb.sheets) for (const key of Object.keys(sheet.cells)) cellUnit(sheet, key);
  return out;
}

/** Levels in dB (or pH) don't add as numbers: two 60 dB sources make 63 dB, not 120. */
function logSum(u: Unit): string {
  if (u.label === 'pH') return 'Sumás valores de pH: el pH es un logaritmo, sumarlos no da el pH de nada. Si querés mezclar soluciones, sumá las concentraciones [H⁺] = 10^-pH.';
  return `Sumás niveles en ${u.label}: son logaritmos, dos fuentes de 60 ${u.label} dan 63 ${u.label}, no 120. El total es 10·LOG10(SUMA(10^(L/10))).`;
}
function logAverage(u: Unit): string {
  if (u.label === 'pH') return 'Promediás valores de pH: el promedio de los logaritmos no es el pH promedio. Promediá las concentraciones [H⁺] = 10^-pH y volvé con -LOG10.';
  return `Promediás valores en ${u.label}: son logaritmos. El nivel medio de energía es 10·LOG10(PROMEDIO(10^(L/10))); el promedio directo da menos.`;
}

/** A fixed number in a formula (2, -1, 0.5), or null. */
function literal(n: Node): number | null {
  if (n.t === 'num') return n.v;
  if (n.t === 'neg') {
    const v = literal(n.a);
    return v === null ? null : -v;
  }
  if (n.t === 'par') return literal(n.a);
  if (n.t === 'op' && n.o === '/') {
    const a = literal(n.a), b = literal(n.b);
    return a !== null && b ? a / b : null;
  }
  return null;
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
const fmt = (x: number) => (x >= 1e-3 && x < 1e6 ? String(+x.toPrecision(6)) : x.toExponential(2));
const show = (u: Unit) => {
  const what = quantityName(u.dim) ?? describeDim(u.dim);
  return u.label ? `${u.label} (${what})` : what;
};
