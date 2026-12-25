// Cells' programs in motor-esquemas' node editor, and back. Cells joins nodes with wires between
// ports; the engine joins them by name: «y = 2*x+1» reads the node called x, and inside a frame an
// equation that gives a name from outside again is a state. So every node gets a name of its own
// here, and what one reads is written with the names of where it comes from.
//
// What the engine's editor has no place for (a state's history, the rounds, why a frame stopped,
// fractions) stays in the program it was made from, which travels with it (`base`): changing the
// program there doesn't lose it. A program it can't hold at all says why (`limits`). Pure.

import type { EntradaPrograma, MarcoEditor, NodoEditor, Programa } from '../vendor/motor-esquemas';
import { parseComplex } from '../engine/complex';
import { newId } from '../model/types';
import { freeSpot } from './edit';
import { mapNames } from './formula';
import { FRAME_HEAD, frameMin, INNER, nodeHeight, nodeWidth } from './layout';
import { formulaVars, frameNames, ITER_OUTS, nodeVars, variableProblem } from './ports';
import { analyze } from './structure';
import { isFrame, type CasesNode, type FrameNode, type PortRef, type Program, type ProgramNode, type Wire } from './types';

/** An input, with Cells' own id and its sample as it was written. */
export interface EngineInput extends EntradaPrograma {
  id: string;
  sample: string;
}

/** A program of the engine's editor that came from Cells. The editor keeps the fields it doesn't know. */
export interface EngineProgram extends Programa {
  entradas: EngineInput[];
  /** The program it was made from. */
  base: Program;
}

/** A node put here to give a state its first or its next value, or a frame's condition as an Alto. */
const HELPER = /^~(init|next|stop|out)~/;
const NAMED = /^\s*([A-Za-z_À-ɏ][\w.À-ɏ]*)\s*=(?!=)([\s\S]*)$/;
/** The width of a state's first value card, with its gap. */
const ROOM = 200;
/** Names with a meaning of their own in the engine: the round, the position. */
const RESERVED = ['k', 'i', 'tramos'];

/** «y = 2*x» → y and 2*x; without a name, the text itself. */
export function splitNamed(text: string): { name: string | null; formula: string } {
  const m = NAMED.exec(text);
  return m ? { name: m[1], formula: m[2].trim() } : { name: null, formula: text.trim() };
}

/** A complex number written without quotes (3+4i); null when it isn't one (a lone «i» is a name). */
export function complexTyped(text: string): { re: number; im: number } | null {
  const z = /\d/.test(text) ? parseComplex(text.replace(/\s+/g, '')) : null;
  return z && z.im !== 0 ? { re: z.re, im: z.im } : null;
}

/** What the engine's editor has no place for in this program: it can't be opened there. */
export function limits(p: Program): string[] {
  const a = analyze(p);
  const out = new Set<string>();
  const states = new Set<string>();
  const inputs = new Set(a.inputs.map((n) => n.name.toLowerCase()));
  for (const n of p.nodes) {
    if (isFrame(n) && n.parent) out.add('tiene un marco adentro de otro');
    if (n.kind === 'stop' && !n.parent) out.add('tiene un Alto fuera de un marco');
    if (n.kind === 'input' && RESERVED.includes(n.name.toLowerCase()) && p.nodes.some(isFrame)) out.add(`su entrada «${n.name}» se llama como la vuelta o la posición de un marco`);
    if (n.kind === 'iterate')
      for (const s of n.states) {
        if (states.has(s.toLowerCase())) out.add(`dos marcos tienen un estado «${s}»`);
        states.add(s.toLowerCase());
        const first = resolve(p, n, `in:${s}`), next = resolve(p, n, `next:${s}`);
        if (!first) out.add(`a «${s}» le falta el valor inicial`);
        if (!next) out.add(`a «${s}» le falta el valor de la vuelta siguiente`);
        const given = first && a.byId.get(first.node);
        if (inputs.has(s.toLowerCase()) && !(given?.kind === 'input' && given.name.toLowerCase() === s.toLowerCase())) out.add(`la entrada «${s}» se llama como un estado que empieza en otro valor`);
      }
    if (n.kind === 'each') {
      if (!resolve(p, n, 'next:resultado')) out.add('a un Para cada le falta su resultado');
      if (inputs.has(n.item.toLowerCase())) out.add(`la entrada «${n.item}» se llama como el elemento de un Para cada`);
    }
    if (n.kind === 'formula' || n.kind === 'cases' || n.kind === 'stop')
      for (const v of nodeVars(n)) {
        const from = resolve(p, n, v);
        if (from && !shownPort(from)) out.add('una fórmula usa el historial, los pasos o el motivo de un marco');
      }
  }
  if (a.cyclic.size) out.add('tiene una vuelta de cables fuera de un marco');
  return [...out];
}

/** A frame's outputs the engine's editor doesn't give: the history, the rounds, the reason. */
const shownPort = (r: PortRef) => !r.port.startsWith('hist:') && r.port !== ITER_OUTS.steps && r.port !== ITER_OUTS.reason;

/** Where a port's value comes from: its wire, or without one the name of a frame's value or an input (as run.ts does). */
function resolve(p: Program, node: ProgramNode, port: string): PortRef | null {
  const a = analyze(p);
  const w = a.wireTo.get(`${node.id}:${port}`);
  if (w) return w.from;
  if (port.startsWith('next:')) return null;
  const name = port.replace(/^in:/, '').toLowerCase();
  for (let f = node.parent ? a.byId.get(node.parent) : undefined; f; f = f.parent ? a.byId.get(f.parent) : undefined) {
    const inner = frameNames(f)[name];
    if (inner) return { node: f.id, port: inner };
  }
  const input = a.inputs.find((n) => n.name.toLowerCase() === name);
  return input ? { node: input.id, port: 'out' } : null;
}

const keyOf = (r: PortRef) => `${r.node}:${r.port}`;

interface Translation {
  program: EngineProgram;
  /** For each node, how each variable it reads (lower case) is called in the engine. */
  reads: Map<string, Map<string, string>>;
  /** The outputs it doesn't show, by name: they stay in the program. */
  hidden: string[];
}

function translate(p: Program): Translation {
  const a = analyze(p);
  const names = new Map<string, string>(); // "node:port" → its name in the engine
  const used = new Set<string>(RESERVED);
  const take = (r: PortRef, name: string) => {
    names.set(keyOf(r), name);
    used.add(name.toLowerCase());
  };
  const usable = (s: string | undefined): s is string => !!s && !variableProblem(s) && !used.has(s.toLowerCase());
  const free = (...wanted: (string | undefined)[]) => {
    const hit = wanted.find(usable);
    if (hit) return hit;
    for (let i = 1; ; i++) {
      const s = i === 1 ? 'y' : `y_${i}`;
      if (usable(s)) return s;
    }
  };

  // Who reads each value, with the port (a variable's name) it reads it by.
  const readers = new Map<string, { node: ProgramNode; port: string }[]>();
  const feeds = (n: ProgramNode, port: string) => {
    const from = resolve(p, n, port);
    if (from) readers.set(keyOf(from), [...(readers.get(keyOf(from)) ?? []), { node: n, port }]);
    return from;
  };
  for (const n of p.nodes) {
    for (const v of nodeVars(n)) feeds(n, v);
    if (n.kind === 'output') feeds(n, 'in');
    if (n.kind === 'iterate') n.states.forEach((s) => (feeds(n, `in:${s}`), feeds(n, `next:${s}`)));
    if (n.kind === 'each') (feeds(n, 'in:lista'), feeds(n, 'next:resultado'));
  }
  const onlyReader = (r: PortRef) => (readers.get(keyOf(r)) ?? []).length === 1;
  const plain = (r: PortRef) => {
    const n = a.byId.get(r.node)!;
    return n.kind === 'value' || n.kind === 'formula' || n.kind === 'cases' ? n : null;
  };

  // The names that can't be chosen: inputs, states, elements.
  for (const n of a.inputs) take({ node: n.id, port: 'out' }, n.name);
  const helpers: { id: string; name: string; from: PortRef; frame: FrameNode; inside: boolean }[] = [];
  const frames = p.nodes.filter(isFrame);
  for (const f of frames) {
    if (f.kind === 'each') {
      take({ node: f.id, port: 'cur:item' }, f.item);
      names.set(`${f.id}:cur:index`, 'i');
      continue;
    }
    names.set(`${f.id}:cur:k`, 'k');
    for (const s of f.states) {
      take({ node: f.id, port: `cur:${s}` }, s);
      names.set(`${f.id}:out:${s}`, s);
      const first = resolve(p, f, `in:${s}`)!, next = resolve(p, f, `next:${s}`)!;
      // The first value: the node that gives it takes the state's name, if it is only for that.
      const giver = plain(first);
      if (giver && !giver.parent && onlyReader(first) && !names.has(keyOf(first))) names.set(keyOf(first), s);
      else if (names.get(keyOf(first))?.toLowerCase() !== s.toLowerCase() || a.byId.get(first.node)!.kind !== 'input') helpers.push({ id: `~init~${f.id}~${s}`, name: s, from: first, frame: f, inside: false });
      // The next one: the same, inside.
      const step = plain(next);
      if (step?.parent === f.id && onlyReader(next) && !names.has(keyOf(next))) names.set(keyOf(next), s);
      else helpers.push({ id: `~next~${f.id}~${s}`, name: s, from: next, frame: f, inside: true });
    }
  }
  // Each other node: the variable it is read by, so formulas stay as they are; its label; or the output it gives.
  const readAs = (r: PortRef) => (readers.get(keyOf(r)) ?? []).map(({ node, port }) => (node.kind === 'output' || isFrame(node) ? undefined : port));
  const givesTo = (r: PortRef) => (readers.get(keyOf(r)) ?? []).map(({ node }) => (node.kind === 'output' ? node.name : undefined));
  for (const n of p.nodes) {
    const r = { node: n.id, port: 'out' };
    if ((n.kind === 'value' || n.kind === 'formula' || n.kind === 'cases') && !names.has(keyOf(r))) take(r, free(...readAs(r), n.label, ...givesTo(r)));
    if (n.kind === 'each') {
      const out = { node: n.id, port: 'out:resultado' };
      take(out, free(...readAs(out), ...givesTo(out), 'R'));
      const from = resolve(p, n, 'next:resultado')!;
      if (plain(from)?.parent !== n.id) helpers.push({ id: `~out~${n.id}`, name: free('resultado'), from, frame: n, inside: true });
    }
  }
  const nameOf = (r: PortRef) => names.get(keyOf(r));

  const reads = new Map<string, Map<string, string>>();
  const nodos: NodoEditor[] = [];
  for (const n of p.nodes) {
    if (n.kind !== 'value' && n.kind !== 'formula' && n.kind !== 'cases' && n.kind !== 'stop') continue;
    const map = new Map<string, string>();
    const links: Record<string, string> = {};
    for (const v of nodeVars(n)) {
      const from = resolve(p, n, v);
      const name = from && nameOf(from);
      if (!from || !name) continue;
      map.set(v.toLowerCase(), name);
      // An input with a state's name, read before the frame: by hand, since the name is the state's.
      const giver = a.byId.get(from.node)!;
      if (giver.kind === 'input' && frames.some((f) => f.kind === 'iterate' && f.states.some((s) => s.toLowerCase() === name.toLowerCase()))) links[name] = `entrada:${name}`;
    }
    reads.set(n.id, map);
    const write = (formula: string) => mapNames(formula.replace(/^=/, ''), (w) => map.get(w.toLowerCase()));
    const name = nameOf({ node: n.id, port: 'out' });
    const title = n.label && n.label !== name ? { titulo: n.label } : {};
    const linked = Object.keys(links).length ? { vinculos: links } : {};
    if (n.kind === 'cases') nodos.push({ id: n.id, texto: name!, tramos: { casos: n.cases.map((c) => ({ valor: write(c.then), condicion: write(c.when) })), siNo: write(n.otherwise) }, ...title, ...linked });
    else if (n.kind === 'stop') nodos.push({ id: n.id, texto: write(n.formula), alto: true, ...title, ...linked });
    else nodos.push({ id: n.id, texto: `${name} = ${write(n.formula)}`, ...title, ...linked });
  }
  for (const h of helpers) nodos.push({ id: h.id, texto: `${h.name} = ${nameOf(h.from) ?? ''}`, titulo: h.id.startsWith('~init') ? 'valor inicial' : h.id.startsWith('~next') ? 'vuelta siguiente' : 'resultado' });

  const marcos: MarcoEditor[] = frames.map((f): MarcoEditor => {
    const inside = [...p.nodes.filter((n) => n.parent === f.id).map((n) => n.id), ...helpers.filter((h) => h.inside && h.frame.id === f.id).map((h) => h.id)];
    if (f.kind === 'each') {
      const list = resolve(p, f, 'in:lista'), out = resolve(p, f, 'next:resultado')!;
      return {
        id: f.id, titulo: f.label, nodos: inside, tipo: 'paraCada', lista: list ? nameOf(list) : undefined, elemento: f.item,
        resultado: plain(out)?.parent === f.id ? out.node : `~out~${f.id}`, salida: nameOf({ node: f.id, port: 'out:resultado' }),
      };
    }
    // The engine's own condition doesn't know the round k: one that uses it goes as an Alto.
    const stop = f.stop.trim();
    const asNode = !!stop && formulaVars(stop).vars.some((v) => v.toLowerCase() === 'k');
    if (asNode) {
      nodos.push({ id: `~stop~${f.id}`, texto: stop, alto: true, titulo: 'hasta que' });
      inside.push(`~stop~${f.id}`);
    }
    return { id: f.id, titulo: f.label, nodos: inside, tipo: 'iterar', condicion: asNode ? undefined : stop || undefined, tolerancia: f.tol, maximo: f.max };
  });

  const hidden: string[] = [];
  const salidas = a.outputs.flatMap((n) => {
    const from = resolve(p, n, 'in');
    const inside = from && (a.byId.get(from.node)!.parent || /^cur:/.test(from.port));
    const before = from && a.byId.get(from.node)!.kind === 'input' && frames.some((f) => f.kind === 'iterate' && f.states.some((s) => s.toLowerCase() === nameOf(from)?.toLowerCase()));
    if (!from || !shownPort(from) || inside || before || !nameOf(from)) {
      hidden.push(n.name);
      return [];
    }
    return [{ nombre: n.name, variable: nameOf(from)! }];
  });

  // Where each outer node is on Cells' canvas. The first value of a state is a card between what
  // gives it and its frame: from that frame on, everything goes to the right to make room for it.
  const first = helpers.filter((h) => !h.inside);
  const edge = first.length ? Math.min(...first.map((h) => h.frame.x)) : Infinity;
  const posiciones: NonNullable<Programa['posiciones']> = {};
  for (const n of p.nodes) {
    if (n.parent || (n.kind === 'output' && hidden.includes(n.name))) continue;
    const x = n.x + (n.x >= edge ? ROOM : 0);
    posiciones[n.kind === 'input' ? `entrada:${n.name}` : n.kind === 'output' ? `salida:${n.name}` : n.id] = isFrame(n) ? { x, y: n.y, ancho: n.w, alto: n.h } : { x, y: n.y };
  }
  let low = 10;
  for (const h of first.map((h) => ({ ...h, y: a.byId.get(h.from.node)!.y - 40 })).sort((u, v) => u.y - v.y)) {
    const y = Math.max(low, h.y);
    posiciones[h.id] = { x: h.frame.x - 10, y };
    low = y + 140;
  }

  return {
    program: {
      nombre: p.name, descripcion: p.about, nodos, marcos, salidas, posiciones, base: p,
      entradas: a.inputs.map((n) => ({ id: n.id, nombre: n.name, sample: n.sample })),
    },
    reads, hidden,
  };
}

/** The program for the engine's editor (`limits` must be empty), and the outputs it doesn't show. */
export function toEngine(p: Program): { program: EngineProgram; hidden: string[] } {
  const { program, hidden } = translate(p);
  return { program, hidden };
}

/** The nodes and wires of Cells' program after the changes made in the engine's editor. */
export function fromEngine(ep: EngineProgram): Program {
  const base = ep.base;
  const was = translate(base);
  const baseNode = new Map(base.nodes.map((n) => [n.id, n]));
  const oldNodo = new Map(was.program.nodos.map((n) => [n.id, n]));
  const written = (n: NodoEditor | undefined) => n && JSON.stringify([n.texto, n.tramos ?? null, !!n.alto]);
  const same = (n: NodoEditor) => written(oldNodo.get(n.id)) === written(n);
  const helper = (n: NodoEditor | undefined) => !!n && HELPER.test(n.id) && same(n);

  const entradas = ep.entradas ?? [], marcos = ep.marcos ?? [];
  const frameOf = new Map(marcos.flatMap((m) => m.nodos.map((id) => [id, m] as const)));
  const byId = new Map(ep.nodos.map((n) => [n.id, n]));
  const nameOf = (n: NodoEditor) => (n.alto ? null : n.tramos ? n.texto.split('=')[0].trim() || 'y' : splitNamed(n.texto).name);

  // Who gives each name, as the engine reads them (its fuente()).
  const outside = new Map<string, string>();
  for (const e of entradas) outside.set(e.nombre, e.id);
  for (const n of ep.nodos) {
    const name = nameOf(n);
    if (name && !frameOf.has(n.id) && !outside.has(name)) outside.set(name, n.id);
  }
  const insideOf = (m: MarcoEditor) => new Map(m.nodos.flatMap((id) => (byId.get(id) && nameOf(byId.get(id)!) ? [[nameOf(byId.get(id)!)!, id] as const] : [])));
  const each = (m: MarcoEditor) => m.tipo === 'paraCada';
  const statesOf = new Map(marcos.map((m) => [m.id, each(m) ? [] : [...insideOf(m).keys()].filter((x) => outside.has(x))]));
  const outName = (m: MarcoEditor) => m.salida ?? ((m.resultado && byId.get(m.resultado) && nameOf(byId.get(m.resultado)!)) || 'R').toUpperCase();
  const sourceOf = (name: string, m: MarcoEditor | undefined, self: string, links?: Record<string, string>): PortRef | null => {
    const byHand = links?.[name];
    if (byHand) {
      const input = entradas.find((e) => `entrada:${e.nombre}` === byHand);
      return input ? { node: input.id, port: 'out' } : byId.has(byHand) ? { node: byHand, port: 'out' } : null;
    }
    if (m) {
      if (statesOf.get(m.id)!.includes(name)) return { node: m.id, port: `cur:${name}` };
      const inner = insideOf(m).get(name);
      if (inner && inner !== self) return { node: inner, port: 'out' };
      if (each(m) && name === (m.elemento ?? 'x')) return { node: m.id, port: 'cur:item' };
      if (each(m) && name === 'i' && !outside.has('i')) return { node: m.id, port: 'cur:index' };
      if (!each(m) && name === 'k' && !outside.has('k')) return { node: m.id, port: 'cur:k' };
    }
    const list = marcos.find((x) => each(x) && x.id !== m?.id && outName(x) === name);
    if (list) return { node: list.id, port: 'out:resultado' };
    const final = marcos.find((x) => x.id !== m?.id && statesOf.get(x.id)!.includes(name));
    if (final) return { node: final.id, port: `out:${name}` };
    const node = outside.get(name);
    return node ? { node, port: 'out' } : null;
  };
  /** The value of a node: a helper's is that of what it reads. */
  const valueOf = (id: string): PortRef | null => {
    const n = byId.get(id);
    if (!n || !helper(n)) return { node: id, port: 'out' };
    return sourceOf(splitNamed(n.texto).formula, frameOf.get(id), id, n.vinculos);
  };

  const nodes: ProgramNode[] = [];
  const links: [PortRef, PortRef][] = [];
  const link = (from: PortRef | null, to: PortRef) => {
    if (from) links.push([from, to]);
  };
  const place = { x: 0, y: 0 };

  for (const e of entradas) {
    const b = baseNode.get(e.id);
    nodes.push({ ...(b?.kind === 'input' ? b : place), id: e.id, kind: 'input', name: e.nombre, sample: e.sample } as ProgramNode);
  }
  for (const n of ep.nodos) {
    if (helper(n)) continue;
    const m = frameOf.get(n.id);
    const b = baseNode.get(n.id), old = oldNodo.get(n.id);
    const name = nameOf(n);
    const label = old && n.titulo === old.titulo && nameOf(old) === name && b ? (b as { label?: string }).label : n.titulo || name || (n.alto ? 'alto' : undefined);
    const common = { id: n.id, x: b?.x ?? 0, y: b?.y ?? 0, ...(label ? { label } : {}), ...(m ? { parent: m.id } : {}) };
    if (b && same(n)) {
      // Not touched: its formula stays as it was written in Cells, and each variable goes to where its name is now.
      const kept = { ...b, ...common } as ProgramNode;
      if (!m) delete kept.parent;
      if (!label) delete (kept as { label?: string }).label;
      nodes.push(kept);
      const reads = was.reads.get(n.id);
      for (const v of nodeVars(b)) link(sourceOf(reads?.get(v.toLowerCase()) ?? v, m, n.id, n.vinculos), { node: n.id, port: v });
      continue;
    }
    const typed = n.alto || n.tramos ? n.texto.trim() : splitNamed(n.texto).formula;
    const formula = complexTyped(typed) ? `"${typed.replace(/\s+/g, '')}"` : typed; // as the sheet's reader takes it
    let made: ProgramNode;
    if (n.tramos) made = { ...common, kind: 'cases', cases: n.tramos.casos.map((c) => ({ when: c.condicion, then: c.valor })), otherwise: n.tramos.siNo } as CasesNode;
    else if (n.alto) made = { ...common, kind: 'stop', formula };
    else if (!formulaVars(formula).vars.length && (!formulaVars(formula).error || formula.includes('{'))) made = { ...common, kind: 'value', formula };
    else made = { ...common, kind: 'formula', formula };
    nodes.push(made);
    for (const v of nodeVars(made)) link(sourceOf(v, m, n.id, n.vinculos), { node: n.id, port: v });
  }

  for (const m of marcos) {
    const b = baseNode.get(m.id), old = was.program.marcos!.find((x) => x.id === m.id);
    const label = old && old.titulo === m.titulo && b ? (b as { label?: string }).label : m.titulo;
    const size = b && isFrame(b) ? { x: b.x, y: b.y, w: b.w, h: b.h } : { ...place, w: 0, h: 0 };
    if (each(m)) {
      nodes.push({ id: m.id, kind: 'each', ...size, item: m.elemento ?? 'x', index: b?.kind === 'each' ? b.index : 'i', ...(label ? { label } : {}) });
      if (m.lista) link(sourceOf(m.lista, undefined, m.id), { node: m.id, port: 'in:lista' });
      if (m.resultado) link(valueOf(m.resultado), { node: m.id, port: 'next:resultado' });
      continue;
    }
    const mine = statesOf.get(m.id)!;
    const before = b?.kind === 'iterate' ? b.states : [];
    const states = [...before.filter((s) => mine.includes(s)), ...mine.filter((s) => !before.includes(s))];
    const stopNode = m.nodos.map((id) => byId.get(id)).find((n) => n?.id.startsWith('~stop~') && helper(n));
    nodes.push({
      id: m.id, kind: 'iterate', ...size, states, stop: [m.condicion, stopNode?.texto].filter(Boolean).join('') && (m.condicion && stopNode ? `O(${m.condicion};${stopNode.texto})` : m.condicion || stopNode!.texto),
      tol: m.tolerancia ?? null, max: m.maximo ?? 100, ...(b?.kind === 'iterate' && b.exact ? { exact: true } : {}), ...(label ? { label } : {}),
    });
    for (const s of states) {
      link(valueOf(outside.get(s)!), { node: m.id, port: `in:${s}` });
      link(valueOf(insideOf(m).get(s)!), { node: m.id, port: `next:${s}` });
    }
  }

  // The outputs: those the editor shows, and those only Cells has.
  const has = (r: PortRef) => {
    const n = nodes.find((x) => x.id === r.node);
    const s = /^hist:(.+)$/.exec(r.port)?.[1];
    return !!n && (!s || (n.kind === 'iterate' && n.states.includes(s)));
  };
  const outs = base.nodes.filter((n) => n.kind === 'output');
  for (const n of outs) {
    if (!was.hidden.includes(n.name)) continue;
    nodes.push(n);
    const from = resolve(base, n, 'in');
    if (from && has(from)) link(from, { node: n.id, port: 'in' });
  }
  for (const s of ep.salidas ?? []) {
    const b = outs.find((n) => n.name === s.nombre && !was.hidden.includes(n.name));
    const id = b?.id ?? `${ep.base.id}~${s.nombre}`;
    nodes.push(b ?? { id, kind: 'output', name: s.nombre, ...place });
    link(sourceOf(s.variable, undefined, id), { node: id, port: 'in' });
  }

  const wires: Wire[] = links.map(([from, to]) => base.wires.find((w) => keyOf(w.from) === keyOf(from) && keyOf(w.to) === keyOf(to)) ?? { id: newId(), from, to });
  // As they were first, then what is new: a program not changed comes out the same.
  const order = new Map(base.nodes.map((n, i) => [n.id, i]));
  const wireOrder = new Map(base.wires.map((w, i) => [w.id, i]));
  nodes.sort((x, y) => (order.get(x.id) ?? 1e6) - (order.get(y.id) ?? 1e6));
  wires.sort((x, y) => (wireOrder.get(x.id) ?? 1e6) - (wireOrder.get(y.id) ?? 1e6));
  return arrange({ ...base, nodes, wires }, ep, was.program);
}

/** Puts on Cells' canvas what was moved in the editor and what is new; the frames grow to hold what is inside. */
function arrange(p: Program, ep: EngineProgram, was: EngineProgram): Program {
  const baseIds = new Set(ep.base.nodes.map((n) => n.id));
  const spotKey = (n: ProgramNode) => (n.kind === 'input' ? `entrada:${n.name}` : n.kind === 'output' ? `salida:${n.name}` : n.id);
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
    for (const m of p.nodes) if (m.parent === n.id && !isNew(m)) put(m.id, { x: m.x + dx, y: m.y + dy });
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
  // Every frame holds what is inside.
  for (const f of p.nodes) {
    if (!isFrame(f)) continue;
    const cur = nodes.get(f.id) as FrameNode;
    const inside = [...nodes.values()].filter((n) => n.parent === f.id);
    const box = isNew(f) && inside.length
      ? { x: Math.max(0, Math.min(...inside.map((n) => n.x)) - INNER - 130), y: Math.max(0, Math.min(...inside.map((n) => n.y)) - FRAME_HEAD - 20) }
      : { x: cur.x, y: cur.y };
    const min = frameMin({ ...cur, ...box });
    const right = Math.max(0, ...inside.map((n) => n.x + nodeWidth(n) + INNER + 130)), low = Math.max(0, ...inside.map((n) => n.y + nodeHeight(n) + 30));
    const grew = isNew(f) || inside.some((n) => isNew(n) || !ep.base.nodes.some((b) => b.id === n.id && b.parent === f.id));
    if (grew) put(f.id, { ...box, w: Math.max(cur.w, min.w, right - box.x), h: Math.max(cur.h, min.h, low - box.y) });
  }
  return now();
}
