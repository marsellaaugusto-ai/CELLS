import { edgeDashes, PRODUCER_COLORS, type LineOptions } from '../../equations/lines';
import type { Program } from '../../programs/types';
import { isFrame } from '../../programs/types';

// Wire colors, as in the Ecuación diagram: each node that gives values to others gets the next
// color of the palette, and all its wires (and its out dots) wear it. Frames use the mode's color,
// so the round of a loop reads as one thing. Violeta is left out: it is too close to the mode's.

const PALETTE = PRODUCER_COLORS.filter((c) => c.name !== 'Violeta');

export interface WireColors {
  /** The color of each node's wires, by node id. */
  tint: Map<string, string>;
  /** Its dash pattern when line types are on (black and white printing). */
  dash: Map<string, string>;
  /** The colors in use, for the arrow heads. */
  used: string[];
  /** The id of the arrow head of a color. */
  marker(color: string): string;
}

export function wireColors(program: Program, theme: 'light' | 'dark', lines?: LineOptions): WireColors {
  const dashes = lines ? edgeDashes(lines) : {};
  const tint = new Map<string, string>();
  const dash = new Map<string, string>();
  let next = 0;
  // In the order of the nodes on the canvas (left to right, then top to bottom), so the colors
  // don't jump around when a wire is added.
  const producers = [...new Set(program.wires.map((w) => w.from.node))]
    .map((id) => program.nodes.find((n) => n.id === id))
    .filter((n) => n !== undefined)
    .sort((a, b) => a.x - b.x || a.y - b.y);
  for (const n of producers) {
    if (isFrame(n)) {
      tint.set(n.id, 'var(--mode)');
      continue;
    }
    const c = PALETTE[next++ % PALETTE.length];
    tint.set(n.id, theme === 'dark' ? c.dark : c.light);
    const d = dashes[c.light];
    if (d) dash.set(n.id, d);
  }
  const used = [...new Set(tint.values())];
  const ids = new Map(used.map((c, i) => [c, `pg-arrow-${i}`]));
  return { tint, dash, used, marker: (c) => ids.get(c) ?? 'pg-arrow-0' };
}
