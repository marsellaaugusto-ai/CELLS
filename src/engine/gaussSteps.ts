// Gaussian elimination as it is done by hand, one row operation at a time, each one written the
// way a course writes it:  F₁ ↔ F₂,  F₂ ← F₂ − 3·F₁,  F₃ ← (1/2)·F₃.
// The pivot is the first non-zero entry of the column (rows are swapped only when it is 0), so
// the steps are the ones a student would take. With `jordan`, the elimination goes on upwards
// until the reduced row echelon form (Gauss–Jordan).

import { tidy, type Matrix } from './linalg';

export interface GaussStep {
  /** The operation, e.g. "F₂ ← F₂ − 3·F₁". */
  op: string;
  /** The matrix after it. */
  m: Matrix;
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const row = (i: number) => `F${String(i + 1).replace(/\d/g, (d) => SUB[+d])}`;

/** A number as a short fraction when it is one (−1/3, 5/2), otherwise with a few decimals. */
export function fraction(x: number): string {
  if (Number.isInteger(x)) return String(x);
  for (let q = 2; q <= 64; q++) {
    const p = Math.round(x * q);
    if (Math.abs(p / q - x) < 1e-9 * Math.max(1, Math.abs(x))) return `${p}/${q}`;
  }
  return String(+x.toPrecision(6));
}

/** "3·F₁", "F₁", "(1/2)·F₁": a multiple of a row, the multiplier already without its sign. */
function times(k: number, i: number): string {
  if (k === 1) return row(i);
  const t = fraction(k);
  return `${t.includes('/') ? `(${t})` : t}·${row(i)}`;
}

const tidied = (m: Matrix): Matrix => {
  const s = Math.max(1, ...m.flat().map(Math.abs));
  return m.map((r) => r.map((x) => (Math.abs(x) < 1e-12 * s ? 0 : tidy(x, s))));
};

/** Every row operation from A to its row echelon form (or reduced, with `jordan`). */
export function gaussSteps(a: Matrix, jordan = false): GaussStep[] {
  const m = a.map((r) => [...r]);
  const rows = m.length, cols = m[0]?.length ?? 0;
  const scale = Math.max(1, ...a.flat().map(Math.abs));
  const zero = (x: number) => Math.abs(x) < 1e-10 * scale;
  const steps: GaussStep[] = [];
  const record = (op: string) => {
    // Rounding noise is cleared as it goes, so a 0 stays 0 for the next steps.
    const t = tidied(m);
    t.forEach((r, i) => (m[i] = r));
    steps.push({ op, m: t.map((r) => [...r]) });
  };
  const pivots: [number, number][] = [];
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let p = r;
    while (p < rows && zero(m[p][c])) p++;
    if (p === rows) continue;
    if (p !== r) {
      [m[r], m[p]] = [m[p], m[r]];
      record(`${row(r)} ↔ ${row(p)}`);
    }
    for (let i = r + 1; i < rows; i++) {
      if (zero(m[i][c])) continue;
      const k = m[i][c] / m[r][c];
      for (let j = 0; j < cols; j++) m[i][j] -= k * m[r][j];
      m[i][c] = 0;
      record(`${row(i)} ← ${row(i)} ${k < 0 ? '+' : '−'} ${times(Math.abs(k), r)}`);
    }
    pivots.push([r, c]);
    r++;
  }
  if (!jordan) return steps;
  // Gauss–Jordan: each pivot becomes 1 and clears its column above, from the last pivot up.
  for (const [pr, pc] of [...pivots].reverse()) {
    const p = m[pr][pc];
    if (p !== 1) {
      for (let j = 0; j < cols; j++) m[pr][j] /= p;
      m[pr][pc] = 1;
      record(`${row(pr)} ← ${1 / p < 0 ? '−' : ''}${times(Math.abs(1 / p), pr)}`);
    }
    for (let i = pr - 1; i >= 0; i--) {
      if (zero(m[i][pc])) continue;
      const k = m[i][pc];
      for (let j = 0; j < cols; j++) m[i][j] -= k * m[pr][j];
      m[i][pc] = 0;
      record(`${row(i)} ← ${row(i)} ${k < 0 ? '+' : '−'} ${times(Math.abs(k), pr)}`);
    }
  }
  return steps;
}

/**
 * The steps laid out for the sheet: each step's operation in the first column, beside the first
 * row of its matrix, and an empty row between steps. The first block is the starting matrix.
 */
export function gaussTable(a: Matrix, jordan = false): (number | string)[][] {
  const cols = a[0].length;
  const blocks: GaussStep[] = [{ op: 'Matriz inicial', m: a }, ...gaussSteps(a, jordan)];
  const out: (number | string)[][] = [];
  blocks.forEach((s, k) => {
    if (k > 0) out.push(Array(cols + 1).fill(''));
    s.m.forEach((r, i) => out.push([i === 0 ? s.op : '', ...r]));
  });
  if (blocks.length === 1) out.push(['(ya está escalonada)', ...Array(cols).fill('')]);
  return out;
}
