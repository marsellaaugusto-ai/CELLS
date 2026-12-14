import { toKey } from '../model/address';
import { isBlock, rectsOf, type CondValues } from '../model/condFormat';
import { shiftFormula } from '../model/shift';
import type { Value } from '../model/types';

// The formulas inside conditional formatting rules, worked out with the same engine as the cells.
// Excel writes them for the block's top-left cell; each other cell gets the formula moved there,
// so =A2>PROMEDIO($A$2:$A$20) checks A3 on row 3. A scale's stop given by a formula is worked
// out once. The results go to condFormat.ts, which paints the cells.

/** Runs one formula (Excel form, without "=") as if it were in a cell of the sheet. */
export type RunAt = (formula: string, row: number, col: number) => Value;

/** Rule formulas that are plain numbers or quoted text need no engine. */
const literal = (f: unknown) => typeof f === 'number' || (typeof f === 'string' && (/^\s*-?\d+(\.\d+)?([eE][-+]?\d+)?\s*$/.test(f) || /^".*"$/.test(f.trim())));

/** Keys: "b.r.A1" (and "b.r.A1#1" for a second formula) per cell; "b.r#i" for a scale's stop i. */
export function conditionalFormulas(conditional: unknown[] | undefined, run: RunAt, edge: { maxR: number; maxC: number }): CondValues {
  const out: CondValues = {};
  (conditional ?? []).forEach((block, b) => {
    if (!isBlock(block)) return;
    const rects = rectsOf(block.ref);
    if (!rects.length) return;
    const { r0, c0 } = rects[0];
    block.rules.forEach((rule, i) => {
      if (rule.type === 'colorScale') {
        (rule.cfvo ?? []).forEach((c, j) => {
          if (c.type === 'formula' && c.value !== undefined && !literal(c.value)) out[`${b}.${i}#${j}`] = run(String(c.value), r0, c0);
          else if (c.type === 'formula' && c.value !== undefined) out[`${b}.${i}#${j}`] = Number(c.value);
        });
        return;
      }
      if (rule.type !== 'expression' && rule.type !== 'cellIs') return;
      (rule.formulae ?? []).forEach((f, j) => {
        if (literal(f)) return;
        const text = `=${String(f).replace(/^=/, '')}`;
        for (const rect of rects)
          // A whole column (A:A) is checked only where the sheet has something.
          for (let r = rect.r0; r <= Math.min(rect.r1, edge.maxR); r++)
            for (let c = rect.c0; c <= Math.min(rect.c1, edge.maxC); c++) {
              const moved = shiftFormula(text, r - r0, c - c0).slice(1);
              const key = `${b}.${i}.${toKey(r, c)}${j ? `#${j}` : ''}`;
              out[key] = run(moved, r, c);
            }
      });
    });
  });
  return out;
}
