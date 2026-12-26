import { ELEMENTO, VUELTA, type PosicionNodo, type RecorridoMarco } from '../vendor/motor-esquemas';
import { isFrame, type FrameNode, type Program } from './types';

// The engine's chart of a frame's rounds (R4), saved in the frame: what it shows (`path`) and,
// if it was moved by hand, where it is from the frame's corner (`pathAt`). Pure.

/** The chart's id among the engine's nodes. */
export const chartId = (frame: string) => `${frame}·gráfico`;

/**
 * What a chart shows, with each state's name changed by `rename` (undefined: it isn't there any
 * more, so the chart goes back to what the engine picks). The round and the element have no name,
 * and a Para cada has one series only, so it isn't written: the engine calls it by the node that
 * gives it, which can change.
 */
export function mapPath(r: RecorridoMarco, kind: FrameNode['kind'], rename: (state: string) => string | undefined): RecorridoMarco {
  const name = (x: string | undefined) => {
    if (x === undefined || x === VUELTA || x === ELEMENTO) return x;
    if (kind === 'each') return undefined;
    const [, state, part] = /^(.*?)(:re|:im)?$/s.exec(x)!;
    const to = rename(state);
    return to === undefined ? undefined : to + (part ?? '');
  };
  const out = { ...r, estado: name(r.estado), contra: name(r.contra) };
  // (what isn't there isn't written)
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

/** Turns a frame's chart on (or changes it), or takes it away with its place (null). The same program when nothing changes. */
export function setPath(p: Program, frame: string, r: RecorridoMarco | null): Program {
  const n = p.nodes.find((m) => m.id === frame);
  if (!n || !isFrame(n)) return p;
  const next = r && mapPath(r, n.kind, (s) => s);
  if (JSON.stringify(next ?? undefined) === JSON.stringify(n.path)) return p;
  const { path: _, pathAt, ...rest } = n;
  const made = (next ? { ...rest, path: next, ...(pathAt ? { pathAt } : {}) } : rest) as FrameNode;
  return { ...p, nodes: p.nodes.map((m) => (m.id === frame ? made : m)) };
}

/** Where a chart moved by hand is from its frame, among the engine's positions (undefined: it wasn't moved). */
export function chartPlace(pos: Record<string, PosicionNodo> | undefined, frame: string): { x: number; y: number } | undefined {
  const f = pos?.[frame], c = pos?.[chartId(frame)];
  return f && c ? { x: Math.round(c.x) - Math.round(f.x), y: Math.round(c.y) - Math.round(f.y) } : undefined;
}

/** The same in the engine's positions, for a frame that is at (x, y). */
export const chartSpot = (f: FrameNode): Record<string, PosicionNodo> =>
  f.path && f.pathAt ? { [chartId(f.id)]: { x: Math.max(0, f.x + f.pathAt.x), y: Math.max(0, f.y + f.pathAt.y) } } : {};
