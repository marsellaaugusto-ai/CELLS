import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Sheet, Workbook } from '../model/types';
import type { Computed } from '../engine/evaluate';
import type { Spills } from '../engine/spill';
import { notationOf, type Level, type VarStyle } from '../notation/notation';
import { MathTex } from './MathTex';

/** How long the pointer rests on a cell before its equation shows. */
const DELAY_MS = 450;

/**
 * A tip with a cell's formula written as math, under the cell the pointer rests on.
 * Shows only for cells with a formula, after a short pause, and never over the cell itself.
 */
export function CellMathTip({ wb, computed, spills, sheet, hover, level, vars }: {
  wb: Workbook;
  computed: Computed;
  spills?: Spills;
  sheet: Sheet;
  hover: { key: string; rect: DOMRect } | null;
  level: Level;
  vars: VarStyle;
}) {
  const [shown, setShown] = useState<typeof hover>(null);
  useEffect(() => {
    setShown(null);
    if (!hover || !sheet.cells[hover.key]?.raw?.startsWith('=')) return;
    const t = setTimeout(() => setShown(hover), DELAY_MS);
    return () => clearTimeout(t);
  }, [hover, sheet]);

  const n = useMemo(() => (shown ? notationOf(wb, computed, sheet, shown.key, level, { vars, spill: spills?.[sheet.id]?.[shown.key] }) : null), [shown, wb, computed, spills, sheet, level, vars]);
  if (!shown || !n) return null;
  const below = shown.rect.bottom + 6;
  const style = below + 80 < window.innerHeight
    ? { left: Math.min(shown.rect.left, window.innerWidth - 420), top: below }
    : { left: Math.min(shown.rect.left, window.innerWidth - 420), bottom: window.innerHeight - shown.rect.top + 6 };
  return createPortal(
    <div className="nt-tip" role="tooltip" style={style}>
      <MathTex tex={n.tex} display={false} />
      {n.interpretation && <small>≈ {n.interpretation.title}</small>}
      {n.indexNote && <small>{n.indexNote}</small>}
    </div>,
    document.body,
  );
}
