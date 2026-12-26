// Cells' programs in motor-esquemas' node editor, and back. Cells joins nodes with wires between
// ports; the engine joins them by name: «y = 2*x+1» reads the node called x, and inside a frame an
// equation that gives a name from outside again is a state. So every node gets a name of its own
// here, and what one reads is written with the names of where it comes from.
//
// Two frames can have a state called the same when nothing can mix them up (one beside the other,
// or one inside the other that gives it its next value); else the second is called n_2 there, and
// n again on the way back. What the program has and the engine doesn't (where nodes are on Cells'
// canvas, the compared values) stays in the program it was made from, which travels with it
// (`base`). A program it can't hold at all says why (`limits`). Pure.
//
// On the way back the engine itself says where each variable comes from: its scene is made with a
// reader that only finds names (no calculation), so nothing here copies its rules.

import {
  aEscena, armarLectura, conVuelta, elementoDe, ErrorFormula, estadoActual, estadoFinal, fila, historial, posicionDe, resultadosDe, salidaMarco, simboloEnLectura, vueltaActual,
  type DatosEscena, type EntradaPrograma, type LecturaFormula, type MarcoEditor, type Nodo, type NodoEditor, type Programa, type ValorCalculo,
} from '../vendor/motor-esquemas';
import { newId } from '../model/types';
import { descendants, freeSpot } from './edit';
import { chartPlace, chartSpot, mapPath } from './framePath';
import { mapNames } from './formula';
import { FRAME_HEAD, frameMin, INNER, nodeHeight, nodeWidth } from './layout';
import { casesText, cellsText, sampleOf, splitNamed, typedFormula } from './motorNames';
import { formulaVars, frameNames, ITER_OUTS, nodeVars, variableProblem } from './ports';
import { analyze } from './structure';
import { isFrame, type FrameNode, type IterateNode, type PortRef, type Program, type ProgramNode, type Wire } from './types';

/** An input, with Cells' own id and its sample as it was written (one added in the editor has neither). */
export interface EngineInput extends EntradaPrograma {
  id?: string;
  sample?: string;
  /** The value of `sample`: while `prueba` is this one, it wasn't changed. */
  first?: ValorCalculo;
}
/** A frame, with «fracciones exactas». */
export interface EngineFrame extends MarcoEditor {
  exacto?: boolean;
}

/** A program of the engine's editor that came from Cells. The editor keeps the fields it doesn't know. */
export interface EngineProgram extends Programa {
  entradas: EngineInput[];
  marcos: EngineFrame[];
  /** The program it was made from. */
  base: Program;
}

/** A node put here to give a state its next value, to gather something that isn't a node, or to pass the round of an outer frame. */
const HELPER = /^~(next|out|cur)~/;
/** Names with a meaning of their own in the engine: the round, the position. */
const RESERVED = ['k', 'i', 'tramos', 'vuelta', 'salida'];
/** Formulas typed in a frame's menu are nodes in Cells, with these ids: they go back to the menu, not to a card. */
const stopId = (frame: string) => `${frame}~hasta`;
const listId = (frame: string) => `${frame}~lista`;
const firstId = (frame: string, state: string) => `${frame}~inicial~${state}`;

/** What the engine's editor has no place for in this program: it can't be opened there. */
export function limits(p: Program): string[] {
  return analyze(p).cyclic.size ? ['tiene una vuelta de cables fuera de un marco'] : [];
}

/** What a name is inside a frame (or outside: ''), without a wire: a value of a frame around it, or an input (as run.ts does). */
function named(p: Program, scope: string, name: string): PortRef | null {
  const a = analyze(p), x = name.toLowerCase();
  for (let f = a.byId.get(scope); f; f = a.byId.get(a.scopeOf(f))) {
    const inner = frameNames(f)[x];
    if (inner) return { node: f.id, port: inner };
  }
  const input = a.inputs.find((n) => n.name.toLowerCase() === x);
  return input ? { node: input.id, port: 'out' } : null;
}

/** Where a port's value comes from: its wire, or without one its name. */
function resolve(p: Program, node: ProgramNode, port: string): PortRef | null {
  const a = analyze(p);
  const w = a.wireTo.get(`${node.id}:${port}`);
  if (w) return w.from;
  return port.startsWith('next:') ? null : named(p, a.scopeOf(node), port.replace(/^in:/, ''));
}

const keyOf = (r: PortRef) => `${r.node}:${r.port}`;
const isPlain = (n: ProgramNode | undefined) => n?.kind === 'value' || n?.kind === 'formula' || n?.kind === 'cases';

interface Translation {
  program: EngineProgram;
  /** For each node, how each variable it reads (lower case) is called in the engine. */
  reads: Map<string, Map<string, string>>;
  /** The outputs it doesn't show, by name: they stay in the program. */
  hidden: string[];
  /** For each frame, its states by their name in the engine. */
  states: Map<string, Map<string, string>>;
  /** The nodes written in a frame's menu, not as cards. */
  inline: Set<string>;
}

function translate(p: Program): Translation {
  const a = analyze(p);
  const names = new Map<string, string>(); // "node:port" → its name in the engine
  const used = new Set<string>(RESERVED);
  const parentOf = (n: ProgramNode) => a.byId.get(a.scopeOf(n)) as FrameNode | undefined;
  const depth = (n: ProgramNode): number => (parentOf(n) ? depth(parentOf(n)!) + 1 : 0);
  /** Is this scope a frame, or one inside it? */
  const within = (scope: string, frame: string): boolean => !!scope && (scope === frame || within(a.scopeOf(a.byId.get(scope)!), frame));
  const take = (r: PortRef, name: string) => {
    names.set(keyOf(r), name);
    used.add(name.toLowerCase());
  };
  const usable = (s: string | undefined): s is string => !!s && !variableProblem(s) && !used.has(s.toLowerCase());
  const numbered = (s: string) => {
    for (let i = 2; ; i++) if (usable(`${s}_${i}`)) return `${s}_${i}`;
  };
  const free = (...wanted: (string | undefined)[]) => {
    const hit = wanted.find(usable);
    if (hit) return hit;
    return usable('y') ? 'y' : numbered('y');
  };
  const frames = p.nodes.filter(isFrame).sort((x, y) => depth(x) - depth(y));

  // Who reads each value: the node, the port (a variable's name) and the scope it reads it from.
  interface Reader { node: ProgramNode; port: string; scope: string }
  const readers = new Map<string, Reader[]>();
  const readersOf = (r: PortRef) => readers.get(keyOf(r)) ?? [];
  const feeds = (n: ProgramNode, port: string, from = resolve(p, n, port), scope = port.startsWith('next:') ? n.id : a.scopeOf(n)) => {
    if (from) readers.set(keyOf(from), [...readersOf(from), { node: n, port, scope }]);
  };
  const stopVars = (f: IterateNode) => (f.stop.trim() ? formulaVars(f.stop).vars : []);
  for (const n of p.nodes) {
    for (const v of nodeVars(n)) {
      feeds(n, v);
      if (!resolve(p, n, v)) used.add(v.toLowerCase()); // not connected: nobody takes its name
    }
    if (n.kind === 'output') feeds(n, 'in');
    if (n.kind === 'iterate') {
      n.states.forEach((s) => (feeds(n, `in:${s}`), feeds(n, `next:${s}`)));
      stopVars(n).forEach((v) => feeds(n, `stop:${v}`, named(p, n.id, v), n.id));
    }
    if (n.kind === 'each') (feeds(n, 'in:lista'), feeds(n, 'next:resultado'));
  }

  // The nodes that go in a frame's menu: only for it, and beside it.
  const inline = new Set<string>();
  for (const f of frames) {
    const s = a.byId.get(stopId(f.id));
    if (s?.kind === 'stop' && a.scopeOf(s) === f.id && f.kind === 'iterate' && !f.stop.trim()) inline.add(s.id);
    for (const [id, port] of f.kind === 'each' ? [[listId(f.id), 'in:lista']] : f.states.map((x) => [firstId(f.id, x), `in:${x}`])) {
      const n = a.byId.get(id);
      const to = n && readersOf({ node: id, port: 'out' });
      if ((n?.kind === 'value' || n?.kind === 'formula') && to?.length === 1 && to[0].node.id === f.id && to[0].port === port && a.scopeOf(n) === a.scopeOf(f)) inline.add(id);
    }
  }
  /** Read before the frames of its scope: a state's first value and a list look at the nodes first. */
  const early = (r: Reader) => (isFrame(r.node) && r.port.startsWith('in:')) || (inline.has(r.node.id) && r.node.kind !== 'stop');

  // The names that can't be chosen: inputs, then states and elements from the outer frames in.
  for (const n of a.inputs) take({ node: n.id, port: 'out' }, n.name);
  // The round and the position have a name of their own when «k» and «i» don't serve: an input is
  // called so, or the position has another name in Cells.
  const reserved = new Set(RESERVED);
  const counters = new Map<string, string>();
  const counterOf = (f: FrameNode) => counters.get(f.kind === 'each' ? f.index.toLowerCase() : 'k')!;
  for (const f of frames) {
    const name = f.kind === 'each' ? f.index : 'k', key = name.toLowerCase();
    if (counters.has(key)) continue;
    const mine = name === 'i' || name === 'k' ? !a.inputs.some((n) => n.name.toLowerCase() === key) : usable(name);
    counters.set(key, mine ? name : numbered(name));
    used.add(counters.get(key)!.toLowerCase());
    reserved.add(counters.get(key)!.toLowerCase());
  }
  const holders = new Map<string, FrameNode[]>();
  const mayShare = (f: FrameNode, name: string, own: string): boolean => {
    if (reserved.has(name.toLowerCase()) || variableProblem(name)) return false;
    const first = f.kind === 'iterate' ? resolve(p, f, `in:${name}`) : null;
    const input = a.inputs.find((n) => n.name.toLowerCase() === name.toLowerCase());
    if (input) {
      // An input is told from the state that starts in it: by hand in a node, first in a frame.
      let g = parentOf(f);
      while (g && g.kind === 'each') g = parentOf(g);
      if (first?.node !== input.id || input.name !== name || g) return false;
      /** A node that reads both the input and a state called the same can't write them with one name. */
      const both = (n: ProgramNode) => nodeVars(n).some((v) => /^(cur|out):/.test(resolve(p, n, v)?.port ?? '') && resolve(p, n, v)!.port.slice(4).toLowerCase() === name.toLowerCase());
      if (!readersOf({ node: input.id, port: 'out' }).every((r) => (r.node.id === f.id && early(r)) || (early(r) ? !within(r.scope, a.scopeOf(f) || f.id) : nodeVars(r.node).length > 0 && !both(r.node)))) return false;
    }
    return (holders.get(name.toLowerCase()) ?? []).every((g) => {
      if (a.scopeOf(g) === a.scopeOf(f)) return true;
      if (g.id !== a.scopeOf(f)) return false;
      const cur = { node: g.id, port: g.kind === 'each' ? 'cur:item' : `cur:${name}` };
      if (!first || keyOf(first) !== keyOf(cur)) return false;
      if (readersOf(cur).some((r) => within(r.scope, f.id))) return false;
      // (beside it, a frame's final value is looked at before the element of the frame around)
      if (g.kind === 'each' && readersOf(cur).length > 1) return false;
      const next = g.kind === 'iterate' ? resolve(p, g, `next:${name}`) : null;
      return g.kind === 'each' || (!!next && keyOf(next) === `${f.id}:${own}`);
    });
  };
  const hold = (f: FrameNode, port: string, name: string, own: string) => {
    const ok = mayShare(f, name, own);
    take({ node: f.id, port }, ok ? name : numbered(name));
    if (ok) holders.set(name.toLowerCase(), [...(holders.get(name.toLowerCase()) ?? []), f]);
  };
  const states = new Map<string, Map<string, string>>();
  for (const f of frames) {
    if (f.kind === 'each') {
      hold(f, 'cur:item', f.item, '');
      continue;
    }
    for (const s of f.states) hold(f, `cur:${s}`, s, `out:${s}`);
    states.set(f.id, new Map(f.states.map((s) => [names.get(`${f.id}:cur:${s}`)!, s])));
  }
  const curName = (f: string, s: string) => names.get(`${f}:cur:${s}`)!;
  const alone = (name: string) => (holders.get(name.toLowerCase())?.length ?? 1) === 1;

  // The first and the next value of each state: the node that gives it takes its name if it is only for that.
  interface Helper { id: string; name: string; from: PortRef; frame: FrameNode }
  const helpers: Helper[] = [];
  const onlyFor = (r: PortRef, scope: string) => {
    const n = a.byId.get(r.node);
    return isPlain(n) && a.scopeOf(n!) === scope && !inline.has(r.node) && !names.has(keyOf(r)) && readersOf(r).length === 1;
  };
  const given = new Set<string>(); // the frames' states whose first value has the state's name outside
  for (const f of frames) {
    if (f.kind !== 'iterate') continue;
    for (const s of f.states) {
      const name = curName(f.id, s);
      const first = resolve(p, f, `in:${s}`), next = resolve(p, f, `next:${s}`);
      if (first && alone(name) && !a.inputs.some((n) => n.name.toLowerCase() === name.toLowerCase()) && onlyFor(first, a.scopeOf(f))) {
        names.set(keyOf(first), name);
        given.add(`${f.id}:${s}`);
      }
      if (!next) continue;
      const child = a.byId.get(next.node);
      if (onlyFor(next, f.id)) names.set(keyOf(next), name);
      // (a frame inside with the same state gives it by its name)
      else if (!(child && isFrame(child) && a.scopeOf(child) === f.id && next.port.startsWith('out:') && curName(child.id, next.port.slice(4)) === name && holders.get(name.toLowerCase())?.includes(child))) helpers.push({ id: `~next~${f.id}~${s}`, name, from: next, frame: f });
    }
  }

  // Everything else: the name it is read by, so formulas stay as they are; its label; or the output it gives.
  const readAs = (r: PortRef) => readersOf(r).map(({ node, port }) => (node.kind === 'output' || isFrame(node) ? undefined : port));
  const givesTo = (r: PortRef) => readersOf(r).map(({ node }) => (node.kind === 'output' ? node.name : undefined));
  const salidas = new Map<string, NonNullable<MarcoEditor['salidas']>>();
  for (const n of p.nodes) {
    const r = { node: n.id, port: 'out' };
    if (isPlain(n) && !names.has(keyOf(r)) && !inline.has(n.id)) take(r, free(...readAs(r), (n as { label?: string }).label, ...givesTo(r)));
    if (n.kind === 'each') {
      const out = { node: n.id, port: 'out:resultado' };
      take(out, free(n.names?.['out:resultado'], ...readAs(out), ...givesTo(out), 'R'));
    }
    if (n.kind !== 'iterate') continue;
    const s: NonNullable<MarcoEditor['salidas']> = {}, up = parentOf(n);
    /** A Para cada around it gathers a value by its id, not by its name. */
    const gathers = (x: Reader) => x.port === 'next:resultado' && x.node.id === up?.id;
    /** The name something of the frame goes by outside, if it is read or has one. */
    const name = (port: string, ...others: string[]) => {
      const q = { node: n.id, port };
      if (!n.names?.[port] && readersOf(q).every(gathers)) return undefined;
      take(q, free(n.names?.[port], ...readAs(q), ...givesTo(q), ...others));
      return names.get(keyOf(q));
    };
    for (const x of n.states) {
      const own = curName(n.id, x), out = { node: n.id, port: `out:${x}` };
      const read = readersOf(out).filter((y) => !gathers(y) && !(up && y.node.id === up.id && y.port.startsWith('next:') && curName(up.id, y.port.slice(5)) === own));
      // Its own name is enough when only this frame has it, and nothing outside that is looked at first.
      const outside = given.has(`${n.id}:${x}`) || a.inputs.some((y) => y.name === own);
      if (n.names?.[out.port] || (read.length && (!alone(own) || (outside && read.some(early))))) (s.final ??= {})[own] = name(out.port, `${own}_final`)!;
      else names.set(keyOf(out), own);
      const h = name(`hist:${x}`, 'historial', `historial_${own}`);
      if (h) (s.historial ??= {})[own] = h;
    }
    const steps = name(ITER_OUTS.steps, 'pasos'), reason = name(ITER_OUTS.reason, 'motivo');
    if (steps) s.vueltas = steps;
    if (reason) s.motivo = reason;
    if (Object.keys(s).length) salidas.set(n.id, s);
  }

  /** The name of a value for who reads it from `scope`. The round and the position of an outer frame, behind another's, go by a node. */
  const nameFor = (r: PortRef, scope: string): string | undefined => {
    if (r.port !== 'cur:k' && r.port !== 'cur:index') return names.get(keyOf(r));
    const frame = a.byId.get(r.node) as FrameNode, own = counterOf(frame);
    for (let g = a.byId.get(scope); g && g.id !== frame.id; g = parentOf(g))
      if (g.kind === frame.kind) {
        const id = `~cur~${frame.id}`;
        if (!helpers.some((h) => h.id === id)) {
          const name = numbered(own);
          used.add(name);
          helpers.push({ id, name, from: r, frame });
        }
        return helpers.find((h) => h.id === id)!.name;
      }
    return own;
  };
  /** The id of a value in the engine, to join it by hand. */
  const idOf = (r: PortRef): string => {
    const n = a.byId.get(r.node)!;
    const [kind, s] = r.port.split(':');
    if (n.kind === 'input') return `entrada:${n.name}`;
    if (n.kind === 'iterate') {
      if (kind === 'out') return estadoFinal(n.id, curName(n.id, s));
      if (kind === 'hist') return historial(n.id, curName(n.id, s));
      if (r.port === ITER_OUTS.steps || r.port === ITER_OUTS.reason) return salidaMarco(n.id, r.port === ITER_OUTS.steps ? 'vueltas' : 'motivo');
    }
    return n.kind === 'each' && kind === 'out' ? resultadosDe(n.id) : n.id;
  };

  const reads = new Map<string, Map<string, string>>();
  const texts = new Map<string, string>(); // the formulas of the nodes in a frame's menu
  const nodos: NodoEditor[] = [];
  for (const n of p.nodes) {
    if (n.kind !== 'value' && n.kind !== 'formula' && n.kind !== 'cases' && n.kind !== 'stop') continue;
    const map = new Map<string, string>();
    const links: Record<string, string> = {};
    for (const v of nodeVars(n)) {
      const from = resolve(p, n, v);
      const name = from && nameFor(from, a.scopeOf(n));
      if (!from || !name) continue;
      map.set(v.toLowerCase(), name);
      // An input with a state's name: by hand, since the name is the state's.
      if (a.byId.get(from.node)!.kind === 'input' && holders.has(name.toLowerCase())) links[name] = idOf(from);
    }
    reads.set(n.id, map);
    const write = (formula: string) => mapNames(formula.replace(/^=/, ''), (w) => map.get(w.toLowerCase()));
    if (inline.has(n.id)) {
      texts.set(n.id, write((n as { formula: string }).formula));
      continue;
    }
    const name = names.get(`${n.id}:out`);
    const more = {
      ...(n.label && n.label !== name ? { titulo: n.label } : {}),
      ...(n.unit ? { unidad: n.unit } : {}),
      ...(Object.keys(links).length ? { vinculos: links } : {}),
    };
    if (n.kind === 'cases') nodos.push({ id: n.id, texto: name!, tramos: { casos: n.cases.map((c) => ({ valor: write(c.then), condicion: write(c.when) })), siNo: write(n.otherwise) }, ...more });
    else if (n.kind === 'stop') nodos.push({ id: n.id, texto: write(n.formula), alto: true, ...more });
    else nodos.push({ id: n.id, texto: `${name} = ${write(n.formula)}`, ...more });
  }

  const marcos = p.nodes.filter(isFrame).map((f): EngineFrame => {
    const inside = p.nodes.filter((n) => a.scopeOf(n) === f.id && n.kind !== 'input' && n.kind !== 'output' && !inline.has(n.id)).map((n) => n.id);
    const nodosDe = { id: f.id, titulo: f.label, nodos: inside, ...(f.path ? { recorrido: mapPath(f.path, f.kind, (s) => (f.kind === 'iterate' && f.states.includes(s) ? curName(f.id, s) : undefined)) } : {}) };
    /** What comes into the frame: what is written in its menu, or the name of where it comes from. */
    const comes = (port: string) => {
      const from = resolve(p, f, port);
      return from ? texts.get(from.node) ?? nameFor(from, a.scopeOf(f)) : undefined;
    };
    if (f.kind === 'each') {
      const out = resolve(p, f, 'next:resultado');
      const giver = out && a.byId.get(out.node)!;
      const direct = giver && a.scopeOf(giver) === f.id && giver.kind !== 'input';
      if (out && !direct) helpers.push({ id: `~out~${f.id}`, name: free('resultado'), from: out, frame: f });
      if (out && !direct) used.add(helpers[helpers.length - 1].name.toLowerCase());
      const item = names.get(`${f.id}:cur:item`)!;
      return {
        ...nodosDe, tipo: 'paraCada', lista: comes('in:lista'), elemento: item, recorre: f.by === 'rows' ? 'filas' : 'elementos',
        ...(counterOf(f) === 'i' ? {} : { posicion: counterOf(f) }),
        // (an empty frame is taken away by the editor at the next change, unless it says it has a state)
        ...(inside.length ? {} : { estados: [item] }),
        resultado: !out ? undefined : direct ? idOf(out) : `~out~${f.id}`, salida: names.get(`${f.id}:out:resultado`),
      };
    }
    const iniciales: Record<string, string> = {};
    for (const s of f.states) {
      const text = comes(`in:${s}`), name = curName(f.id, s);
      if (text !== undefined && text !== name) iniciales[name] = text;
    }
    const map = new Map(stopVars(f).map((v) => [v.toLowerCase(), named(p, f.id, v)] as const));
    const condicion = f.stop.trim() ? mapNames(f.stop.trim().replace(/^=/, ''), (w) => { const r = map.get(w.toLowerCase()); return r ? nameFor(r, f.id) : undefined; }) : texts.get(stopId(f.id));
    return {
      // (all its states by name: one that lacks something is drawn, marked)
      ...nodosDe, tipo: 'iterar', estados: f.states.map((s) => curName(f.id, s)), ...(counterOf(f) === 'k' ? {} : { vuelta: counterOf(f) }), condicion, tolerancia: f.tol, maximo: f.max,
      ...(Object.keys(iniciales).length ? { iniciales } : {}), ...(salidas.has(f.id) ? { salidas: salidas.get(f.id) } : {}),
      ...(f.cycle === false ? {} : { ciclo: true }), ...(f.exact ? { exacto: true } : {}),
    };
  });
  const TITLE = { next: 'vuelta siguiente', out: 'resultado', cur: 'de afuera' };
  // (writing one may ask for another: the round of an outer frame)
  for (let i = 0; i < helpers.length; i++) {
    const h = helpers[i], kind = HELPER.exec(h.id)![1] as keyof typeof TITLE;
    nodos.push({ id: h.id, texto: `${h.name} = ${nameFor(h.from, h.frame.id) ?? ''}`, titulo: TITLE[kind] });
    marcos.find((m) => m.id === h.frame.id)!.nodos.push(h.id);
  }

  const hidden: string[] = [];
  const salen = a.outputs.flatMap((n) => {
    const from = resolve(p, n, 'in');
    const variable = from && nameFor(from, '');
    if (!variable) {
      hidden.push(n.name);
      return [];
    }
    return [{ nombre: n.name, variable }];
  });

  const posiciones: NonNullable<Programa['posiciones']> = {};
  for (const n of p.nodes) {
    if (a.scopeOf(n) || inline.has(n.id) || (n.kind === 'output' && hidden.includes(n.name))) continue;
    posiciones[spotKey(n)] = isFrame(n) ? { x: n.x, y: n.y, ancho: n.w, alto: n.h } : { x: n.x, y: n.y };
    if (isFrame(n)) Object.assign(posiciones, chartSpot(n));
  }

  return {
    program: {
      nombre: p.name, descripcion: p.about, nodos, marcos, salidas: salen, posiciones, base: p,
      entradas: a.inputs.map((n) => ({ id: n.id, nombre: n.name, sample: n.sample, ...(n.unit ? { unidad: n.unit } : {}), ...(n.about ? { descripcion: n.about } : {}) })),
    },
    reads, hidden, states, inline,
  };
}

/** The name of a node among the engine's positions. */
const spotKey = (n: ProgramNode) => (n.kind === 'input' ? `entrada:${n.name}` : n.kind === 'output' ? `salida:${n.name}` : n.id);

/** The program for the engine's editor (`limits` must be empty), and the outputs it doesn't show. */
export function toEngine(p: Program): { program: EngineProgram; hidden: string[] } {
  const { program, hidden } = translate(p);
  return { program, hidden };
}

/** The ids calculated with fractions: the nodes inside a frame with «fracciones exactas», and what is written in it. */
export function exactIds(ep: EngineProgram): ReadonlySet<string> {
  const hit = exactOf.get(ep);
  if (hit) return hit;
  const out = new Set<string>();
  const byId = new Map(ep.marcos.map((m) => [m.id, m]));
  const inside = (m: EngineFrame) => {
    if (out.has(`condición:${m.id}`)) return;
    for (const x of ['', ':izq', ':der']) out.add(`condición:${m.id}${x}`);
    for (const id of m.nodos) {
      out.add(id);
      for (const x of ['', ':izq', ':der']) out.add(`condición:${id}${x}`); // (an Alto)
      const child = byId.get(id);
      if (!child) continue;
      out.add(`lista:${id}`);
      for (const s of Object.keys(child.iniciales ?? {})) out.add(`inicial:${id}:${s}`);
      inside(child);
    }
  };
  for (const m of ep.marcos) if (m.exacto) inside(m);
  exactOf.set(ep, out);
  return out;
}
const exactOf = new WeakMap<EngineProgram, ReadonlySet<string>>();

/** Reads only the names of a formula, for the scene that says who gives each one. */
const onlyNames = (text: string, colors?: Record<string, string>, map?: Parameters<typeof armarLectura>[2]): LecturaFormula => {
  const { name, formula } = splitNamed(cellsText(text));
  if (name && variableProblem(name)) throw new ErrorFormula(variableProblem(name)!);
  return armarLectura({ nombre: name, derecha: fila(), variables: varsIn(formula) }, colors, map);
};
/** The variables of a text as it is typed there, the cases of a «tramos» one by one. */
const varsIn = (text: string) => {
  const f = cellsText(text);
  return [...new Set((casesText(f) ?? [f]).flatMap((x) => formulaVars(x).vars))];
};
const COND = '~cond~';

interface Links {
  scene: DatosEscena;
  /** For each node (and each frame's condition, `~cond~<id>`), the engine's id of what each variable reads. */
  of(id: string, text: string): Map<string, string>;
  /** The same for something written in a frame. */
  used(list: { de: string; simbolo: Nodo }[] | undefined, text: string): Map<string, string>;
}

/** Who gives each name, as the engine finds it: its scene, without calculating. */
function linksOf(ep: EngineProgram): Links {
  const conds = ep.marcos.filter((m) => m.tipo !== 'paraCada' && m.condicion?.trim());
  const { escena: scene } = aEscena(
    {
      ...ep,
      nodos: [...ep.nodos.map((n) => (n.tramos ? n : { ...n })), ...conds.map((m) => ({ id: COND + m.id, texto: m.condicion!, alto: true }))],
      marcos: ep.marcos.map((m) => ({ ...m, maximo: 1, ciclo: undefined, condicion: undefined, nodos: conds.includes(m) ? [...m.nodos, COND + m.id] : m.nodos })),
    },
    {}, undefined, { leer: onlyNames, calcular: () => null },
  );
  const cards = new Map(scene.tarjetas.map((t) => [t.id, t]));
  // The scene gives each input's symbol, not its name: they are found again by it, colors aside.
  const bare = (x: Nodo) => JSON.stringify(x, (k, v) => (k === 'c' ? undefined : v));
  const used: Links['used'] = (list, text) => {
    const left = (list ?? []).map((e) => ({ de: e.de, symbol: bare(e.simbolo) }));
    const out = new Map<string, string>();
    for (const v of varsIn(text)) {
      const plain = simboloEnLectura(v);
      const symbols = [bare(plain), bare(conVuelta(plain, false))];
      const i = left.findIndex((e) => symbols.includes(e.symbol));
      if (i >= 0) out.set(v, left.splice(i, 1)[0].de);
    }
    return out;
  };
  return { scene, used, of: (id, text) => used(cards.get(id)?.entradas, text) };
}

/** The text whose names a node reads: all its formulas. */
const textOf = (n: NodoEditor) => (n.tramos ? `tramos(${[...n.tramos.casos.flatMap((c) => [c.valor, c.condicion]), n.tramos.siNo].join('; ')})` : n.alto ? n.texto : splitNamed(cellsText(n.texto)).formula);

/** The nodes and wires of Cells' program after the changes made in the engine's editor. */
export function fromEngine(ep0: EngineProgram): Program {
  const ep: EngineProgram = { ...ep0, entradas: ep0.entradas ?? [], marcos: ep0.marcos ?? [] };
  const base = ep.base;
  const was = translate(base);
  const wasFrame = new Map(was.program.marcos.map((m) => [m.id, m]));
  const baseNode = new Map(base.nodes.map((n) => [n.id, n]));
  const oldNodo = new Map(was.program.nodos.map((n) => [n.id, n]));
  const written = (n: NodoEditor | undefined) => n && JSON.stringify([n.texto, n.tramos ?? null, !!n.alto]);
  const same = (n: NodoEditor) => written(oldNodo.get(n.id)) === written(n);
  const byId = new Map(ep.nodos.map((n) => [n.id, n]));
  // (while it only passes a value, also with another name: an input renamed in the editor)
  const helper = (id: string) => HELPER.test(id) && !!byId.get(id) && /^[A-Za-z_À-ɏ][\w.À-ɏ]*$/.test(textOf(byId.get(id)!));
  const frameOf = new Map(ep.marcos.flatMap((m) => m.nodos.map((id) => [id, m.id] as const)));
  const inputId = (e: EngineInput) => e.id ?? `${base.id}~${e.nombre}`;
  const nameOf = (n: NodoEditor) => (n.alto ? null : n.tramos ? n.texto.split('=')[0].trim() || 'y' : splitNamed(n.texto).name);

  // What each id of the engine is in Cells.
  const links = linksOf(ep);
  const shown = new Map((links.scene.marcos ?? []).map((m) => [m.id, m]));
  const cellsState = (frame: string, x: string) => was.states.get(frame)?.get(x) ?? x;
  const refs = new Map<string, PortRef>();
  for (const e of ep.entradas) refs.set(`entrada:${e.nombre}`, { node: inputId(e), port: 'out' });
  for (const n of ep.nodos) if (!n.alto) refs.set(n.id, { node: n.id, port: 'out' });
  for (const m of shown.values()) {
    const at = (id: string, port: string) => refs.set(id, { node: m.id, port });
    if (m.tipo === 'paraCada') (at(elementoDe(m.id), 'cur:item'), at(posicionDe(m.id), 'cur:index'), at(resultadosDe(m.id), 'out:resultado'));
    else (at(vueltaActual(m.id), 'cur:k'), at(salidaMarco(m.id, 'vueltas'), ITER_OUTS.steps), at(salidaMarco(m.id, 'motivo'), ITER_OUTS.reason));
    for (const { id: x } of m.estados) {
      const s = cellsState(m.id, x);
      (at(estadoActual(m.id, x), `cur:${s}`), at(estadoFinal(m.id, x), `out:${s}`), at(historial(m.id, x), `hist:${s}`));
    }
  }
  /** Where a value of the engine comes from in Cells: a helper's is that of what it reads. */
  const refOf = (id: string | undefined): PortRef | null => {
    if (!id) return null;
    if (!helper(id)) return refs.get(id) ?? null;
    return refOf([...links.of(id, textOf(byId.get(id)!)).values()][0]);
  };

  const nodes: ProgramNode[] = [];
  const joins: [PortRef, PortRef][] = [];
  const link = (from: PortRef | null, to: PortRef) => {
    if (from) joins.push([from, to]);
  };
  const place = { x: 0, y: 0 };
  /** The wires of a node not touched: each variable, by the name it has in the engine. */
  const linkKept = (b: ProgramNode, from: Map<string, string>) => {
    const reads = was.reads.get(b.id);
    for (const v of nodeVars(b)) link(refOf(from.get(reads?.get(v.toLowerCase()) ?? v)), { node: b.id, port: v });
  };
  /** A node for a formula typed in the editor. */
  const make = (common: { id: string; x: number; y: number }, text: string, from: Map<string, string>, alto = false) => {
    const formula = typedFormula(text);
    const { vars, error } = formulaVars(formula);
    const kind = alto ? 'stop' : !vars.length && (!error || formula.includes('{')) ? 'value' : 'formula';
    const made = { ...common, kind, formula } as ProgramNode;
    nodes.push(made);
    for (const v of nodeVars(made)) link(refOf(from.get(v)), { node: made.id, port: v });
  };

  for (const e of ep.entradas) {
    const b = baseNode.get(inputId(e));
    const typed = JSON.stringify(e.prueba) !== JSON.stringify(e.first);
    const kept = b?.kind === 'input' ? { ...b } : place;
    const input = { ...kept, id: inputId(e), kind: 'input', name: e.nombre, sample: typed || e.sample === undefined ? sampleOf(e.prueba) : e.sample, unit: e.unidad, about: e.descripcion };
    nodes.push(tidy(input) as ProgramNode);
  }
  for (const n of ep.nodos) {
    if (helper(n.id)) continue;
    const parent = frameOf.get(n.id);
    const b = baseNode.get(n.id), old = oldNodo.get(n.id);
    const name = nameOf(n);
    const label = old && n.titulo === old.titulo && nameOf(old) === name && b ? (b as { label?: string }).label : n.titulo || name || (n.alto ? 'alto' : undefined);
    const common = tidy({ id: n.id, x: b?.x ?? 0, y: b?.y ?? 0, label: label || undefined, parent, unit: n.unidad });
    const from = links.of(n.id, textOf(n));
    if (b && same(n)) {
      // Not touched: its formula stays as it was written in Cells, and each variable goes to where its name is now.
      nodes.push({ ...without(b, ['label', 'parent', 'unit']), ...common } as ProgramNode);
      linkKept(b, from);
    } else if (n.tramos) {
      const made = { ...common, kind: 'cases', cases: n.tramos.casos.map((c) => ({ when: typedFormula(c.condicion), then: typedFormula(c.valor) })), otherwise: typedFormula(n.tramos.siNo) } as ProgramNode;
      nodes.push(made);
      for (const v of nodeVars(made)) link(refOf(from.get(v)), { node: n.id, port: v });
    } else make(common, textOf(n), from, n.alto);
  }

  /** What is written in a frame's menu: as it was (its node with it), a name, or a formula, which is a node of its own. */
  const comes = (m: EngineFrame, port: string, text: string | undefined, before: string | undefined, id: string, de: string | undefined, usa: { de: string; simbolo: Nodo }[] | undefined) => {
    if (text === undefined || usa === undefined) return link(refOf(de), { node: m.id, port });
    const b = baseNode.get(id), at = b ? { x: b.x, y: b.y } : place;
    const from = links.used(usa, text);
    if (b && was.inline.has(id) && text === before) {
      nodes.push(tidy({ ...b, parent: frameOf.get(m.id) }) as ProgramNode);
      linkKept(b, from);
    } else make(tidy({ id, ...at, parent: frameOf.get(m.id) }), text, from);
    link({ node: id, port: 'out' }, { node: m.id, port });
  };
  /** Where a chart was left, if it isn't where it was (one out of the canvas is drawn at its edge, and stays saved as it was). */
  const moved = (id: string) => {
    const at = chartPlace(ep.posiciones, id), before = chartPlace(was.program.posiciones, id);
    return at && (at.x !== before?.x || at.y !== before?.y) ? at : undefined;
  };
  const conditions: (() => void)[] = [];
  for (const m of ep.marcos) {
    const b = baseNode.get(m.id), old = wasFrame.get(m.id), scene = shown.get(m.id);
    const label = old && old.titulo === m.titulo && b ? (b as { label?: string }).label : m.titulo;
    const size = b && isFrame(b) ? { x: b.x, y: b.y, w: b.w, h: b.h } : { ...place, w: 0, h: 0 };
    const common = { id: m.id, ...size, label: label || undefined, parent: frameOf.get(m.id), names: sameNames(m, old) ? (b as FrameNode | undefined)?.names : namesOf(m, (x) => cellsState(m.id, x)),
      path: m.recorrido && mapPath(m.recorrido, m.tipo === 'paraCada' ? 'each' : 'iterate', (x) => (scene?.estados?.some((s) => s.id === x) ? cellsState(m.id, x) : undefined)),
      // (its place, only while there is a chart; one inside another frame has no position of its own)
      pathAt: m.recorrido && (moved(m.id) ?? (b && isFrame(b) ? b.pathAt : undefined)),
    };
    if (m.tipo === 'paraCada') {
      const item = m.elemento ?? 'x', index = m.posicion ?? 'i';
      nodes.push(tidy({ ...common, kind: 'each', item: b?.kind === 'each' && old?.elemento === item ? b.item : item, index: b?.kind === 'each' && (old?.posicion ?? 'i') === index ? b.index : index, by: m.recorre === 'elementos' ? undefined : 'rows' }) as ProgramNode);
      if (m.lista?.trim()) comes(m, 'in:lista', m.lista, old?.lista, listId(m.id), scene?.lista?.de, scene?.lista?.de ? undefined : scene?.lista?.usa);
      link(refOf(scene?.resultados?.de), { node: m.id, port: 'next:resultado' });
      continue;
    }
    const mine = (scene?.estados ?? []).map((x) => ({ ...x, cells: cellsState(m.id, x.id) }));
    const before = b?.kind === 'iterate' ? b.states : [];
    const states = [...before.filter((s) => mine.some((x) => x.cells === s)), ...mine.map((x) => x.cells).filter((s) => !before.includes(s))];
    const frame = tidy({ ...common, kind: 'iterate', states, stop: b?.kind === 'iterate' ? b.stop : '', tol: m.tolerancia ?? null, max: m.maximo ?? 100, exact: m.exacto || undefined, cycle: m.ciclo ? undefined : false }) as IterateNode;
    nodes.push(frame);
    const cond = m.condicion?.trim() ?? '', stop = baseNode.get(stopId(m.id));
    const from = links.of(COND + m.id, cond);
    if (cond === (old?.condicion?.trim() ?? '') && b) {
      if (stop && was.inline.has(stop.id)) (nodes.push(stop), linkKept(stop, from));
    } else conditions.push(() => {
      // Cells reads a frame's condition by name: its values and those of the frames around it, and
      // the inputs. One that uses something else is an Alto, joined by wires.
      const formula = typedFormula(cond), cells = new Map<string, string>();
      const plain = { ...base, nodes, wires: [] };
      const byName = formulaVars(formula).vars.every((v) => {
        const r = refOf(from.get(v));
        const giver = r && nodes.find((n) => n.id === r.node);
        const name = giver?.kind === 'input' ? giver.name : giver && isFrame(giver) ? Object.entries(frameNames(giver)).find(([, port]) => port === r!.port)?.[0] : undefined;
        const found = name && named(plain, m.id, name);
        if (!found || keyOf(found) !== keyOf(r!)) return false;
        cells.set(v.toLowerCase(), v.toLowerCase() === name.toLowerCase() ? v : name);
        return true;
      });
      frame.stop = byName ? mapNames(formula, (w) => cells.get(w.toLowerCase())) : '';
      if (!byName) make({ id: stopId(m.id), ...(stop ? { x: stop.x, y: stop.y } : place), ...{ parent: m.id, label: 'hasta que' } }, cond, from, true);
    });
    for (const s of mine) {
      comes(m, `in:${s.cells}`, m.iniciales?.[s.id], old?.iniciales?.[s.id], firstId(m.id, s.cells), s.inicial, s.inicial === undefined ? s.usaInicial ?? [] : undefined);
      link(refOf(s.nuevo), { node: m.id, port: `next:${s.cells}` });
    }
  }

  conditions.forEach((f) => f());

  // The outputs: those the editor shows, and those only Cells has (with their wires as they were).
  const outs = base.nodes.filter((n) => n.kind === 'output');
  const kept = outs.filter((n) => was.hidden.includes(n.name));
  nodes.push(...kept);
  for (const s of ep.salidas ?? []) {
    const b = outs.find((n) => n.name === s.nombre && !kept.includes(n));
    const id = b?.id ?? `${base.id}~salida~${s.nombre}`;
    nodes.push(b ?? { id, kind: 'output', name: s.nombre, ...place });
    link(refOf(links.scene.salidas?.find((x) => x.id === `salida:${s.nombre}`)?.de), { node: id, port: 'in' });
  }

  const has = new Set(nodes.map((n) => n.id));
  /** A variable that had no wire in Cells, because its name was enough, and still is. */
  const now: Program = { ...base, nodes, wires: [] };
  const byItsName = (from: PortRef, to: PortRef) => {
    const n = nodes.find((x) => x.id === to.node)!;
    if (!baseNode.has(to.node) || to.port.startsWith('next:') || n.kind === 'output' || base.wires.some((w) => keyOf(w.to) === keyOf(to))) return false;
    const r = resolve(now, n, to.port);
    return !!r && keyOf(r) === keyOf(from);
  };
  const wires: Wire[] = [
    ...base.wires.filter((w) => kept.some((n) => n.id === w.to.node) && has.has(w.from.node)),
    ...joins.flatMap(([from, to]) => base.wires.find((w) => keyOf(w.from) === keyOf(from) && keyOf(w.to) === keyOf(to)) ?? (byItsName(from, to) ? [] : [{ id: newId(), from, to }])),
  ];
  // As they were first, then what is new: a program not changed comes out the same.
  const order = new Map(base.nodes.map((n, i) => [n.id, i]));
  const wireOrder = new Map(base.wires.map((w, i) => [w.id, i]));
  nodes.sort((x, y) => (order.get(x.id) ?? 1e6) - (order.get(y.id) ?? 1e6));
  wires.sort((x, y) => (wireOrder.get(x.id) ?? 1e6) - (wireOrder.get(y.id) ?? 1e6));
  // The inputs in the editor's order: it is the order of the function's arguments.
  const inputs = ep.entradas.map((e) => nodes.find((n) => n.id === inputId(e))!);
  let i = 0;
  const ordered = nodes.map((n) => (n.kind === 'input' ? inputs[i++] : n));
  return arrange({ ...base, nodes: ordered, wires }, ep, was.program);
}

/** Without the fields that are undefined: what isn't there isn't written. */
function tidy<T extends object>(x: T): T {
  return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T;
}

const without = (x: object, keys: string[]) => Object.fromEntries(Object.entries(x).filter(([k]) => !keys.includes(k)));

/** The names of what comes out of a frame, by its port in Cells. */
function namesOf(m: EngineFrame, state: (x: string) => string): Record<string, string> | undefined {
  const s = m.salidas ?? {};
  const out: Record<string, string | undefined> = { [ITER_OUTS.steps]: s.vueltas, [ITER_OUTS.reason]: s.motivo, 'out:resultado': m.tipo === 'paraCada' ? m.salida : undefined };
  for (const [x, name] of Object.entries(s.historial ?? {})) out[`hist:${state(x)}`] = name;
  for (const [x, name] of Object.entries(s.final ?? {})) out[`out:${state(x)}`] = name;
  const kept = tidy(out) as Record<string, string>;
  return Object.keys(kept).length ? kept : undefined;
}
const sameNames = (m: EngineFrame, old: EngineFrame | undefined) => !!old && JSON.stringify(namesOf(m, String) ?? {}) === JSON.stringify(namesOf(old, String) ?? {});

/** Puts on Cells' canvas what was moved in the editor and what is new; the frames grow to hold what is inside. */
function arrange(p: Program, ep: EngineProgram, was: EngineProgram): Program {
  const baseIds = new Set(ep.base.nodes.map((n) => n.id));
  const nodes = new Map(p.nodes.map((n) => [n.id, n]));
  const put = (id: string, patch: Partial<ProgramNode>) => nodes.set(id, { ...nodes.get(id)!, ...patch } as ProgramNode);
  const isNew = (n: ProgramNode) => !baseIds.has(n.id);
  const now = () => ({ ...p, nodes: [...nodes.values()] });

  // Moved by hand: with what is inside.
  for (const n of p.nodes) {
    const q = ep.posiciones?.[spotKey(n)], old = was.posiciones?.[spotKey(n)];
    if (n.parent || isNew(n) || !q || !old) continue;
    const dx = Math.round(q.x - old.x), dy = Math.round(q.y - old.y);
    if (!dx && !dy) continue;
    put(n.id, { x: n.x + dx, y: n.y + dy });
    if (!isFrame(n)) continue;
    for (const id of descendants(p, n.id)) {
      const m = nodes.get(id)!;
      if (!isNew(m)) put(id, { x: m.x + dx, y: m.y + dy });
    }
  }
  const placeAt = (n: ProgramNode, x: number, y: number) => {
    const others = { ...now(), nodes: [...nodes.values()].filter((m) => m.id !== n.id && !(isNew(m) && m.x === 0 && m.y === 0)) };
    put(n.id, freeSpot(others, { ...n, x, y }));
  };
  const old = [...nodes.values()].filter((n) => !isNew(n));
  const right = Math.max(30, ...old.map((n) => n.x + nodeWidth(n)));
  const bottom = Math.max(30, ...old.filter((n) => !n.parent).map((n) => n.y + nodeHeight(n) + 30));
  // What is new: where it was put in the editor, or beside what it goes with.
  for (const n of p.nodes) {
    if (!isNew(n) || isFrame(n)) continue;
    const q = ep.posiciones?.[spotKey(n)];
    const frame = n.parent ? nodes.get(n.parent) : undefined;
    if (q && !frame) put(n.id, { x: Math.round(q.x), y: Math.round(q.y) });
    else if (frame && isFrame(frame) && !isNew(frame)) placeAt(n, frame.x + INNER + 140, frame.y + FRAME_HEAD + 20);
    else if (n.kind === 'output') placeAt(n, right + 60, 40);
    else placeAt(n, 40, bottom);
  }
  // Every frame holds what is inside: from the inner ones out, since they may have grown.
  const depth = (n: ProgramNode): number => (n.parent && nodes.has(n.parent) ? depth(nodes.get(n.parent)!) + 1 : 0);
  const grown = new Set<string>();
  for (const f of p.nodes.filter(isFrame).sort((x, y) => depth(y) - depth(x))) {
    const cur = nodes.get(f.id) as FrameNode;
    const inside = [...nodes.values()].filter((n) => n.parent === f.id);
    const box = isNew(f) && inside.length
      ? { x: Math.max(0, Math.min(...inside.map((n) => n.x)) - INNER - 130), y: Math.max(0, Math.min(...inside.map((n) => n.y)) - FRAME_HEAD - 20) }
      : { x: cur.x, y: cur.y };
    const min = frameMin({ ...cur, ...box });
    const right = Math.max(0, ...inside.map((n) => n.x + nodeWidth(n) + INNER + 130)), low = Math.max(0, ...inside.map((n) => n.y + nodeHeight(n) + 30));
    const grew = isNew(f) || inside.some((n) => isNew(n) || grown.has(n.id) || !ep.base.nodes.some((b) => b.id === n.id && b.parent === f.id));
    if (grew) grown.add(f.id);
    if (grew) put(f.id, { ...box, w: Math.max(cur.w, min.w, right - box.x), h: Math.max(cur.h, min.h, low - box.y) });
  }
  return now();
}
