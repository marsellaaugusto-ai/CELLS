// Cards moved by hand and folded cards, kept in this browser for each diagram (by the cell it
// starts from). The engine names nodes c0, p1… and those names change when the sheet changes,
// so what is stored is keyed by the cell each node stands for (a formula, a number, a range).

import type { Dag } from './dag';
import type { MotorModel } from './motorModel';

export interface Point {
  x: number;
  y: number;
}
/** What is kept: positions and folded cards, by cell ("sheetId!B4", "rng:sheetId!A1:A9"). */
export interface StoredLayout {
  pos: Record<string, Point>;
  folded: string[];
}
/** The same, by the diagram's own node names. */
export interface NodeLayout {
  pos: Record<string, Point>;
  folded: string[];
}

const KEY = 'cells:acomodos';
/** Diagrams remembered at most (the oldest are forgotten). */
const MAX_DIAGRAMS = 60;

/** The stable name of a node: its cell, or its range, or (for an unfolded function) its formula's cell and order. */
export function stableId(dag: Dag, model: MotorModel, id: string): string | null {
  const c = dag.formulaCell[id] ?? dag.paramCell[id];
  if (c) return `${c.sheetId}!${c.key}`;
  const o = model.objects.find((x) => x.id === id);
  if (o) return `rng:${o.sheetId}!${o.ref}`;
  const a = dag.analytic.find((x) => x.id === id);
  if (a) {
    const of = dag.formulaCell[a.of];
    const i = dag.analytic.filter((x) => x.of === a.of).indexOf(a);
    return of ? `fn:${of.sheetId}!${of.key}:${i}` : null;
  }
  return null;
}

export function toStored(dag: Dag, model: MotorModel, l: NodeLayout): StoredLayout {
  const pos: Record<string, Point> = {};
  for (const [id, p] of Object.entries(l.pos)) {
    const s = stableId(dag, model, id);
    if (s) pos[s] = { x: Math.round(p.x), y: Math.round(p.y) };
  }
  return { pos, folded: l.folded.map((id) => stableId(dag, model, id)).filter((s): s is string => !!s) };
}

export function fromStored(dag: Dag, model: MotorModel, s: StoredLayout): NodeLayout {
  const ids = [...model.datos.map((d) => d.id), ...model.objects.map((o) => o.id), ...model.cards.map((c) => c.id)];
  const byStable = new Map(ids.map((id) => [stableId(dag, model, id), id]));
  const pos: Record<string, Point> = {};
  for (const [k, p] of Object.entries(s.pos)) {
    const id = byStable.get(k);
    if (id) pos[id] = p;
  }
  return { pos, folded: s.folded.map((k) => byStable.get(k)).filter((id): id is string => !!id) };
}

type Store = Record<string, StoredLayout & { at: number }>;

function readAll(): Store {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? (v as Store) : {};
  } catch {
    return {};
  }
}

/** The layout kept for the diagram that starts at `root` ("sheetId!F6"), if any. */
export function readLayout(root: string): StoredLayout | null {
  const v = readAll()[root];
  return v ? { pos: v.pos ?? {}, folded: v.folded ?? [] } : null;
}

/** Keeps (or forgets, with null or an empty layout) the layout of a diagram. */
export function saveLayout(root: string, l: StoredLayout | null) {
  const all = readAll();
  if (!l || (!Object.keys(l.pos).length && !l.folded.length)) delete all[root];
  else all[root] = { ...l, at: Date.now() };
  const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_DIAGRAMS);
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep)));
  } catch {
    // Private mode or full: the layout lasts until the page is closed.
  }
}
