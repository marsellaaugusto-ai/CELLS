import { newId } from '../model/types';
import { formulasOf, formulaVars, portsOf, variableProblem } from './ports';
import { FRAME_HEAD, INNER, nodeHeight, nodeWidth, portSpot } from './layout';
import { chartPlace, mapPath } from './framePath';
import type { FrameNode, NodeKind, Program, ProgramNode, PortRef } from './types';
import { isFrame } from './types';

// Changes to a program made in the editor, as plain functions from one version to the next
// (they go to the book as a 'program' edit, so they can be undone and shared).

/** A new node of this kind at (x, y), with what it needs to work. */
export function newNode(kind: NodeKind, x: number, y: number, program: Program): ProgramNode {
  const id = newId();
  const taken = new Set(program.nodes.flatMap((n) => (n.kind === 'input' ? [n.name.toLowerCase()] : n.kind === 'output' ? [n.name.toLowerCase()] : [])));
  const free = (base: string) => {
    if (!taken.has(base)) return base;
    for (let i = 2; ; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`;
  };
  switch (kind) {
    case 'input':
      return { id, kind, x, y, name: free('x'), sample: '1' };
    case 'value':
      return { id, kind, x, y, formula: '1', label: 'valor' };
    case 'stop':
      return { id, kind, x, y, formula: 'x=1', label: 'alto' };
    case 'formula':
      return { id, kind, x, y, formula: 'x*2' };
    case 'cases':
      return { id, kind, x, y, cases: [{ when: 'x>0', then: 'x' }], otherwise: '-x' };
    case 'output':
      return { id, kind, x, y, name: free('resultado') };
    case 'iterate':
      return { id, kind, x, y, w: 420, h: 260, states: ['x'], stop: '', tol: null, max: 1000 };
    case 'each':
      return { id, kind, x, y, w: 420, h: 240, item: 'x', index: 'i' };
  }
}

/** The frames that hold a node, from the nearest out. */
function ancestors(p: Program, n: ProgramNode): string[] {
  const out: string[] = [];
  let cur: ProgramNode | undefined = n;
  for (let g = 0; cur?.parent && g < 100; g++) {
    out.push(cur.parent);
    cur = p.nodes.find((m) => m.id === cur!.parent);
  }
  return out;
}

/** Every node inside a frame, at any depth. */
export function descendants(p: Program, frameId: string): Set<string> {
  const out = new Set<string>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of p.nodes) if (n.parent && (n.parent === frameId || out.has(n.parent)) && !out.has(n.id)) {
      out.add(n.id);
      grew = true;
    }
  }
  return out;
}

/** The smallest frame whose box holds the point, leaving out some nodes (the one moved and its inside). */
export function frameAt(p: Program, x: number, y: number, skip: Set<string>): string | undefined {
  let best: { id: string; area: number } | undefined;
  for (const f of p.nodes) {
    if (!isFrame(f) || skip.has(f.id)) continue;
    if (x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h) {
      const area = f.w * f.h;
      if (!best || area < best.area) best = { id: f.id, area };
    }
  }
  return best?.id;
}

/** Puts a node in the frame it now sits in (or out of every frame). Wires that no longer make sense go. */
export function settle(p: Program, id: string): Program {
  const n = p.nodes.find((m) => m.id === id);
  if (!n) return p;
  const skip = isFrame(n) ? new Set([n.id, ...descendants(p, n.id)]) : new Set([n.id]);
  const parent = frameAt(p, n.x + 12, n.y + 12, skip);
  if (parent === n.parent) return p;
  const nodes = p.nodes.map((m) => (m.id === id ? ({ ...m, parent } as ProgramNode) : m));
  if (!parent) delete (nodes.find((m) => m.id === id) as { parent?: string }).parent;
  return { ...p, nodes };
}

/**
 * Where a new node can go near (x, y) without covering another one (frames may hold it): the
 * first free place going down, then to the right.
 */
export function freeSpot(p: Program, node: ProgramNode): { x: number; y: number } {
  const w = nodeWidth(node), h = nodeHeight(node);
  const others = p.nodes.filter((n) => !isFrame(n) || isFrame(node));
  const clear = (x: number, y: number) =>
    others.every((n) => x + w + 16 <= n.x || n.x + nodeWidth(n) + 16 <= x || y + h + 16 <= n.y || n.y + nodeHeight(n) + 16 <= y);
  for (let col = 0; col < 12; col++)
    for (let row = 0; row < 12; row++) {
      const x = node.x + col * 120, y = node.y + row * 40;
      if (clear(x, y)) return { x, y };
    }
  return { x: node.x, y: node.y };
}

export function addNode(p: Program, node: ProgramNode): Program {
  return settle({ ...p, nodes: [...p.nodes, node] }, node.id);
}

/** Moves a node (a frame with everything inside it) by dx, dy, then settles it. */
export function moveNode(p: Program, id: string, dx: number, dy: number): Program {
  const n = p.nodes.find((m) => m.id === id);
  if (!n || (!dx && !dy)) return p;
  const moving = isFrame(n) ? new Set([id, ...descendants(p, id)]) : new Set([id]);
  const moved = { ...p, nodes: p.nodes.map((m) => (moving.has(m.id) ? ({ ...m, x: Math.round(m.x + dx), y: Math.round(m.y + dy) } as ProgramNode) : m)) };
  return settle(moved, id);
}

/**
 * The outer nodes where the R4 view left them (motor-esquemas' positions, canvas pixels): each one
 * that moved goes there, with what is inside it. Positions not on the program are ignored.
 */
export function moveNodes(p: Program, pos: Record<string, { x: number; y: number }>): Program {
  let out = p;
  for (const [id, q] of Object.entries(pos)) {
    const n = out.nodes.find((m) => m.id === id && !m.parent);
    if (n) out = moveNode(out, id, Math.round(q.x) - n.x, Math.round(q.y) - n.y);
  }
  // A frame's chart that was moved by hand: where it is from the frame.
  const charts = new Map(out.nodes.flatMap((n) => {
    const at = isFrame(n) && n.path ? chartPlace(pos, n.id) : undefined;
    return at && (at.x !== (n as FrameNode).pathAt?.x || at.y !== (n as FrameNode).pathAt?.y) ? [[n.id, at] as const] : [];
  }));
  if (charts.size) out = { ...out, nodes: out.nodes.map((n) => (charts.has(n.id) ? ({ ...n, pathAt: charts.get(n.id) } as ProgramNode) : n)) };
  return out;
}

export function resizeFrame(p: Program, id: string, w: number, h: number): Program {
  return { ...p, nodes: p.nodes.map((m) => (m.id === id && isFrame(m) ? { ...m, w: Math.round(w), h: Math.round(h) } : m)) };
}

/** Removes a node and its wires; what was inside a frame stays, in the frame's place. */
export function deleteNode(p: Program, id: string): Program {
  const n = p.nodes.find((m) => m.id === id);
  if (!n) return p;
  const nodes = p.nodes
    .filter((m) => m.id !== id)
    .map((m) => {
      if (m.parent !== id) return m;
      const next = { ...m } as ProgramNode;
      if (n.parent) next.parent = n.parent;
      else delete next.parent;
      return next;
    });
  return { ...p, nodes, wires: p.wires.filter((w) => w.from.node !== id && w.to.node !== id) };
}

/** A wire from an output to an input; an input takes one wire, so one already there goes. */
export function connect(p: Program, from: PortRef, to: PortRef): Program {
  if (from.node === to.node && !from.port.startsWith('cur:')) return p;
  const wires = p.wires.filter((w) => !(w.to.node === to.node && w.to.port === to.port));
  return { ...p, wires: [...wires, { id: newId(), from, to }] };
}

export function disconnect(p: Program, wireId: string): Program {
  return { ...p, wires: p.wires.filter((w) => w.id !== wireId) };
}

/**
 * Changes a node's settings. Wires into inputs a formula no longer has go, but only once the
 * formula reads well (a half-written one doesn't lose its wires).
 */
export function updateNode(p: Program, id: string, patch: Partial<ProgramNode>): Program {
  const before = p.nodes.find((m) => m.id === id);
  if (!before) return p;
  let after = { ...before, ...patch } as ProgramNode;
  let wires = p.wires;
  // Renamed states keep their wires (n → m: in:n becomes in:m, and so on).
  if (before.kind === 'iterate' && after.kind === 'iterate' && before.states.join() !== after.states.join()) {
    const states = after.states;
    const rename = new Map(before.states.map((s, i) => [s, states[i]]));
    // The chart of its rounds follows the names too; of a state taken away, it shows another.
    if (after.path) after = { ...after, path: mapPath(after.path, 'iterate', (s) => (states.length === before.states.length ? rename.get(s) : states.find((x) => x === s))) };
    const fix = (ref: PortRef): PortRef | null => {
      if (ref.node !== id) return ref;
      const m = /^(in|cur|next|out|hist):(.+)$/.exec(ref.port);
      if (!m || m[2] === 'k') return ref;
      const to = rename.get(m[2]);
      return to ? { node: id, port: `${m[1]}:${to}` } : null;
    };
    wires = wires.flatMap((w) => {
      const from = fix(w.from), to = fix(w.to);
      return from && to ? [{ ...w, from, to }] : [];
    });
  }
  const readable = formulasOf(after).every((f) => !formulaVars(f).error);
  if (readable) {
    const ports = portsOf(after);
    const has = (port: string) => ports.ins.some((q) => q.id === port) || !!ports.innerIns?.some((q) => q.id === port) || ports.outs.some((q) => q.id === port) || !!ports.innerOuts?.some((q) => q.id === port);
    wires = wires.filter((w) => (w.to.node !== id || has(w.to.port)) && (w.from.node !== id || has(w.from.port)));
  }
  return { ...p, nodes: p.nodes.map((m) => (m.id === id ? after : m)), wires };
}

/** A copy of a node next to it (a frame without its inside). */
export function duplicateNode(p: Program, id: string): Program {
  const n = p.nodes.find((m) => m.id === id);
  if (!n) return p;
  const copy = { ...n, id: newId(), x: n.x + 24, y: n.y + 24 } as ProgramNode;
  if (copy.kind === 'input' || copy.kind === 'output') copy.name = `${copy.name}2`;
  return addNode(p, copy);
}

/** Is the node inside this frame (at any depth)? */
export const isInside = (p: Program, n: ProgramNode, frameId: string) => ancestors(p, n).includes(frameId);

/** The canvas area the program takes, for scrolling and fitting it in view. */
export function bounds(p: Program): { w: number; h: number } {
  let w = 600, h = 300;
  for (const n of p.nodes) {
    w = Math.max(w, n.x + nodeWidth(n) + 80);
    h = Math.max(h, n.y + (isFrame(n) ? n.h : 180) + 80);
  }
  return { w, h };
}

/**
 * A step put in the middle of a wire: a Fórmula node that at first gives back what it gets
 * (n → n), so nothing changes until its formula is written (n+1, IM.CONJUGADA(n)…). It lives
 * where the wire's value is read, so it runs in every round when the wire goes into a frame.
 */
/** The name of the value a step put in a wire reads: the name it already has (the variable read, the state, the input) or x. */
export function stepName(p: Program, wireId: string): string {
  const w = p.wires.find((m) => m.id === wireId);
  const from = w && p.nodes.find((m) => m.id === w.from.node);
  const to = w && p.nodes.find((m) => m.id === w.to.node);
  if (!w || !from || !to) return 'x';
  const toVar = (to.kind === 'formula' || to.kind === 'cases' || to.kind === 'stop') && w.to.port;
  const state = /^(?:cur|out):(.+)$/.exec(w.from.port)?.[1] ?? /^(?:next|in):(.+)$/.exec(w.to.port)?.[1];
  const candidates = [toVar, state, from.kind === 'input' ? from.name : undefined, 'x'];
  return candidates.find((c): c is string => !!c && !variableProblem(c))!;
}

export function insertStep(p: Program, wireId: string): { program: Program; id: string } | null {
  const w = p.wires.find((m) => m.id === wireId);
  const from = w && p.nodes.find((m) => m.id === w.from.node);
  const to = w && p.nodes.find((m) => m.id === w.to.node);
  if (!w || !from || !to) return null;
  const s = portSpot(from, w.from.port, 'from'), t = portSpot(to, w.to.port, 'to');
  if (!s || !t) return null;
  const innerTo = !!portsOf(to).innerIns?.some((q) => q.id === w.to.port);
  const scope = innerTo ? to.id : to.parent;
  const name = stepName(p, wireId);
  const id = newId();
  const node: ProgramNode = { id, kind: 'formula', formula: name, label: 'paso', x: 0, y: 0, ...(scope ? { parent: scope } : {}) };
  const nw = nodeWidth(node), nh = nodeHeight(node);
  let x = Math.round((s.x + t.x) / 2 - nw / 2), y = Math.round((s.y + t.y) / 2 - nh / 2);
  const frame = scope ? p.nodes.find((m) => m.id === scope) : undefined;
  if (frame && isFrame(frame)) {
    x = Math.max(frame.x + INNER + 40, Math.min(x, frame.x + frame.w - INNER - 40 - nw));
    y = Math.max(frame.y + FRAME_HEAD + 10, y);
  } else {
    // Out of every frame: not drawn over one. With no room between the two ends (a value going
    // into a frame), it goes under where the value comes from.
    const over = (px: number, py: number) => p.nodes.some((f) => isFrame(f) && f.id !== from.parent && px + nw > f.x && px < f.x + f.w && py + nh > f.y && py < f.y + f.h);
    if (over(x, y)) {
      x = isFrame(from) ? from.x + from.w + 30 : from.x;
      y = isFrame(from) ? y : from.y + nodeHeight(from) + 30;
      for (let g = 0; over(x, y) && g < 20; g++) y += 60;
    }
  }
  const spot = freeSpot(p, { ...node, x, y });
  const placed = { ...node, ...spot } as ProgramNode;
  let nodes = [...p.nodes, placed];
  // The frames around it grow to hold it.
  for (let f = frame, child: ProgramNode = placed, g = 0; f && isFrame(f) && g < 50; g++) {
    const need = { w: Math.max(f.w, child.x + nodeWidth(child) + INNER + 40 - f.x), h: Math.max(f.h, child.y + nodeHeight(child) + 30 - f.y) };
    const grown = { ...f, ...need } as ProgramNode;
    nodes = nodes.map((m) => (m.id === f!.id ? grown : m));
    child = grown;
    f = f.parent ? (nodes.find((m) => m.id === f!.parent) as typeof f) : undefined;
  }
  const wires = [
    ...p.wires.filter((m) => m.id !== wireId),
    { id: newId(), from: w.from, to: { node: id, port: name } },
    { id: newId(), from: { node: id, port: 'out' }, to: w.to },
  ];
  return { program: { ...p, nodes, wires }, id };
}
