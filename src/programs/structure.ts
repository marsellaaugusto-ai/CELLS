import { portsOf } from './ports';
import type { InputNode, OutputNode, Program, ProgramNode, Wire } from './types';
import { isFrame } from './types';

// The shape of a program, worked out once per version of it: which wires are valid, the order
// to run the nodes of each scope (the whole program, and the inside of each frame), and what is
// wrong with it (a loop outside a frame, a wire that crosses a frame's border the wrong way).

export interface Analysis {
  byId: Map<string, ProgramNode>;
  /** The scope a node lives in: '' for the program, else its frame's id. */
  scopeOf(n: ProgramNode): string;
  /** The wire coming into each port ("nodeId:port"). */
  wireTo: Map<string, Wire>;
  /** Wires that can't be used, with why. */
  badWires: Map<string, string>;
  /** Each scope's nodes in running order. */
  order: Map<string, ProgramNode[]>;
  /** Nodes caught in a loop outside a frame. */
  cyclic: Set<string>;
  inputs: InputNode[];
  outputs: OutputNode[];
  problems: { node?: string; message: string }[];
}

const cache = new WeakMap<Program, Analysis>();

export function analyze(program: Program): Analysis {
  const hit = cache.get(program);
  if (hit) return hit;
  const a = build(program);
  cache.set(program, a);
  return a;
}

function build(program: Program): Analysis {
  const byId = new Map(program.nodes.map((n) => [n.id, n]));
  const scopeOf = (n: ProgramNode) => {
    const p = n.parent ? byId.get(n.parent) : undefined;
    return p && isFrame(p) && p.id !== n.id ? p.id : '';
  };
  /** Is scope `outer` the same as `inner` or around it? */
  const encloses = (outer: string, inner: string): boolean => {
    let s = inner;
    for (let guard = 0; guard < 100; guard++) {
      if (s === outer) return true;
      if (s === '') return false;
      s = scopeOf(byId.get(s)!);
    }
    return false;
  };
  const problems: Analysis['problems'] = [];
  const badWires = new Map<string, string>();
  const wireTo = new Map<string, Wire>();
  const valid: { w: Wire; from: ProgramNode; to: ProgramNode }[] = [];
  for (const w of program.wires) {
    const from = byId.get(w.from.node);
    const to = byId.get(w.to.node);
    if (!from || !to) {
      badWires.set(w.id, 'Le falta un extremo');
      continue;
    }
    const fp = portsOf(from), tp = portsOf(to);
    const innerFrom = !!fp.innerOuts?.some((p) => p.id === w.from.port);
    const innerTo = !!tp.innerIns?.some((p) => p.id === w.to.port);
    if (!innerFrom && !fp.outs.some((p) => p.id === w.from.port)) {
      badWires.set(w.id, 'La salida ya no existe');
      continue;
    }
    if (!innerTo && !tp.ins.some((p) => p.id === w.to.port)) {
      badWires.set(w.id, 'La entrada ya no existe');
      continue;
    }
    // Where the value is given and where it is read.
    const gives = innerFrom ? from.id : scopeOf(from);
    const reads = innerTo ? to.id : scopeOf(to);
    if (!encloses(gives, reads)) {
      badWires.set(w.id, innerFrom ? 'Los valores de un marco solo se leen adentro' : 'Un valor de adentro de un marco sale por sus salidas, no por un cable directo');
      continue;
    }
    if (from.id === to.id && !innerFrom) {
      badWires.set(w.id, 'Un nodo no puede leerse a sí mismo');
      continue;
    }
    wireTo.set(`${w.to.node}:${w.to.port}`, w);
    valid.push({ w, from, to });
  }
  for (const msg of new Set(badWires.values())) problems.push({ message: msg });
  for (const n of program.nodes)
    if (n.kind === 'stop' && byId.get(scopeOf(n))?.kind !== 'iterate')
      problems.push({ node: n.id, message: 'Un Alto va dentro de un marco Iterar: corta sus vueltas' });

  // Running order per scope (Kahn), from the wires seen at that scope's level.
  const scopes = new Map<string, ProgramNode[]>();
  for (const n of program.nodes) {
    const s = scopeOf(n);
    if (!scopes.has(s)) scopes.set(s, []);
    scopes.get(s)!.push(n);
  }
  /** The node of scope `s` that is `n` or holds it; null when `n` is not inside `s`. */
  const holderIn = (n: ProgramNode, s: string): ProgramNode | null => {
    let x: ProgramNode | undefined = n;
    for (let guard = 0; x && guard < 100; guard++) {
      if (scopeOf(x) === s) return x;
      const sc = scopeOf(x);
      x = sc ? byId.get(sc) : undefined;
    }
    return null;
  };
  const order = new Map<string, ProgramNode[]>();
  const cyclic = new Set<string>();
  for (const [s, nodes] of scopes) {
    const after = new Map(nodes.map((n) => [n.id, new Set<string>()]));
    const indeg = new Map(nodes.map((n) => [n.id, 0]));
    for (const { w, from, to } of valid) {
      if (portsOf(from).innerOuts?.some((p) => p.id === w.from.port)) continue;
      const A = holderIn(from, s), B = holderIn(to, s);
      if (!A || !B || A.id === B.id) continue;
      if (!after.get(A.id)!.has(B.id)) {
        after.get(A.id)!.add(B.id);
        indeg.set(B.id, indeg.get(B.id)! + 1);
      }
    }
    // Inputs first; then left to right, top to bottom, so the order is easy to follow.
    const pos = (n: ProgramNode) => (n.kind === 'input' ? -1e9 : n.x * 1000 + n.y);
    const ready = nodes.filter((n) => indeg.get(n.id) === 0).sort((p, q) => pos(p) - pos(q));
    const out: ProgramNode[] = [];
    while (ready.length) {
      const n = ready.shift()!;
      out.push(n);
      for (const m of after.get(n.id)!) {
        indeg.set(m, indeg.get(m)! - 1);
        if (indeg.get(m) === 0) ready.push(byId.get(m)!);
      }
    }
    const left = nodes.filter((n) => !out.includes(n));
    if (left.length) {
      left.forEach((n) => cyclic.add(n.id));
      problems.push({ node: left[0].id, message: 'Hay una vuelta de cables fuera de un marco Iterar: para repetir, poné los nodos dentro de un marco' });
    }
    order.set(s, [...out, ...left]);
  }

  const inputs = program.nodes.filter((n): n is InputNode => n.kind === 'input');
  const outputs = program.nodes.filter((n): n is OutputNode => n.kind === 'output');
  if (!outputs.length) problems.push({ message: 'El programa no tiene ninguna Salida' });
  return { byId, scopeOf, wireTo, badWires, order, cyclic, inputs, outputs, problems };
}
