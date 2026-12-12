// Frames drawn over the cells, each telling what a tool is doing with them right now:
// the cells copied or cut (dashed and moving, until Esc or a paste), the source of the format
// brush, the references of the formula being written (one color each), and the matches of Buscar.
import type { Rect } from '../model/address';

export interface GridFrame {
  rect: Rect;
  kind: 'copy' | 'cut' | 'paint' | 'ref' | 'point' | 'find' | 'find-current';
  /** For references: 0–7. */
  color?: number;
}

export function GridFrames({ frames, rows, cols, rowOffset, colOffset }: { frames: GridFrame[]; rows: number; cols: number; rowOffset: number; colOffset: number }) {
  return (
    <>
      {frames.map((f, i) => {
        const r1 = Math.min(f.rect.r1, rows - 1), c1 = Math.min(f.rect.c1, cols - 1);
        if (f.rect.r0 > r1 || f.rect.c0 > c1) return null;
        return (
          <div
            key={`${f.kind}-${i}`}
            className={`grid-frame frame-${f.kind}${f.color !== undefined ? ` ref-c${f.color}` : ''}`}
            data-frame={f.kind}
            aria-hidden="true"
            style={{ gridRow: `${f.rect.r0 + rowOffset} / ${r1 + rowOffset + 1}`, gridColumn: `${f.rect.c0 + colOffset} / ${c1 + colOffset + 1}` }}
          />
        );
      })}
    </>
  );
}
