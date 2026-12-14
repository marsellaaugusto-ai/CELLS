import { rectLabel, type Rect } from './address';
import { isBlock, rectsOf, type CfRule } from './condFormat';
import { shiftFormula } from './shift';
import { adjustReferences, moveRect, type StructureChange } from './structure';

// Conditional formatting (data bars included) when rows or columns are inserted or deleted: the
// blocks move and grow or shrink with their cells, like merges, and the rules' formulas follow
// the cells they read. Excel writes a rule's formula for the block's top-left cell; when that
// cell is deleted the formula is first moved to the first cell that stays, so it keeps meaning
// the same cell of the block instead of turning into #REF!.

type Fix = (formula: string) => string;

function fixRule(rule: CfRule, fix: Fix): CfRule {
  const formula = (f: string | number) => (typeof f === 'string' ? fix(f) : f);
  const next: CfRule = { ...rule };
  if (rule.formulae) next.formulae = rule.formulae.map(formula);
  if (rule.cfvo) next.cfvo = rule.cfvo.map((c) => (c.type === 'formula' && typeof c.value === 'string' ? { ...c, value: fix(c.value) } : c));
  // The formula as typed (a "Fórmula" rule); the text of a «contiene» rule is not a formula.
  if (rule.cellsText && rule.type === 'expression' && !rule.cellsKind) next.cellsText = fix(rule.cellsText);
  return next;
}

/** The text of a rule formula (Excel form, without "=") with `adjust` applied to it as a formula. */
const asFormula = (f: string, adjust: Fix) => {
  const had = f.startsWith('=');
  const out = adjust(had ? f : `=${f}`);
  return had ? out : out.replace(/^=/, '');
};

/**
 * The sheet's conditional formatting after the change. `onChangedSheet` says whether this sheet is
 * the one whose rows or columns changed (its blocks move); on other sheets only formulas that read
 * the changed sheet follow.
 */
export function moveConditional(list: unknown[] | undefined, ch: StructureChange, own: string, target: string, onChangedSheet: boolean): unknown[] | undefined {
  if (!list?.length) return list;
  const adjust: Fix = (f) => adjustReferences(f, own, target, ch);
  const out = list.flatMap((block) => {
    if (!isBlock(block)) return [block];
    if (!onChangedSheet) return [{ ...block, rules: block.rules.map((r) => fixRule(r, (f) => asFormula(f, adjust))) }];
    const rects = rectsOf(block.ref);
    if (!rects.length) return [block];
    const moved = rects.flatMap((r) => {
      const n = moveRect(r, ch);
      return n ? [n] : [];
    });
    if (!moved.length) return [];
    // The old cell that becomes the new top-left: the anchor moves there before adjusting.
    const first = rects[0];
    const deleted = ch.kind === 'delete' && (ch.axis === 'row' ? first.r0 >= ch.at && first.r0 < ch.at + ch.count : first.c0 >= ch.at && first.c0 < ch.at + ch.count);
    const step = deleted ? ch.at + ch.count - (ch.axis === 'row' ? first.r0 : first.c0) : 0;
    const dr = ch.axis === 'row' ? step : 0, dc = ch.axis === 'row' ? 0 : step;
    const fix: Fix = (f) => asFormula(f, (g) => adjust(step ? shiftFormula(g, dr, dc) : g));
    return [{ ...block, ref: moved.map(rectLabel).join(' '), rules: block.rules.map((r) => fixRule(r, fix)) }];
  });
  return out;
}

/**
 * The conditional formatting with every rule formula passed through `fix` (Excel form, without
 * "="), and the blocks wholly inside `move.from` shifted by (dr, dc) — what dragging a block does.
 */
export function rewriteConditional(list: unknown[] | undefined, fix: Fix, move?: { from: Rect; dr: number; dc: number }): unknown[] | undefined {
  if (!list?.length) return list;
  const inside = (a: Rect, x: Rect) => a.r0 >= x.r0 && a.r1 <= x.r1 && a.c0 >= x.c0 && a.c1 <= x.c1;
  return list.map((block) => {
    if (!isBlock(block)) return block;
    const rules = block.rules.map((r) => fixRule(r, (f) => asFormula(f, fix)));
    const rects = rectsOf(block.ref);
    if (!move || !rects.length || !rects.every((r) => inside(r, move.from))) return { ...block, rules };
    const ref = rects.map((r) => rectLabel({ r0: r.r0 + move.dr, c0: r.c0 + move.dc, r1: r.r1 + move.dr, c1: r.c1 + move.dc })).join(' ');
    return { ...block, ref, rules };
  });
}

