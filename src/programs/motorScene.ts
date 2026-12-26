// A program drawn by motor-esquemas (its main, copied in src/vendor/motor-esquemas) in the R4
// skin: Cells' program becomes the engine's scene, each piece as what it is. Pure: from the
// program and its last run; the view (ProgramScene.tsx) draws it.
//
// - Entrada and Valor are data (a complex number as {re, im}, a list as a vector).
// - Fórmula and Por tramos are cards (with the case the run chose); Alto is a card with the «alto»
//   facet inside its frame; Salida is an output pill at the end of its wire.
// - Iterar and Para cada are frames: states, condition, limit, how they ended and their trace
//   (to go through it round by round); k, the steps, the reason, a state's history, the element,
//   its position and the gathered results are the engine's own ports. A frame inside a frame is
//   one of its cards.
// - A node has no name of its own: its symbol is the variable it feeds (paso → nₖ₊₁ when it feeds
//   the state n's new value, b when it feeds a port «b»), or its label.
// - Cells calculates: the values are those of the run, not the engine's.

import {
  casos, complejoDeTexto, conVuelta, elementoDe, estadoActual, estadoFinal, fila, historial, nodoDesdeCells, posicionDe, rel,
  resultadosDe, salidaMarco, simboloCells, txt, vueltaActual,
  type Color, type DatosEscena, type DatosMarco, type DatosTarjeta, type Dato, type Elemento, type Nodo, type NodoCells, type NodoSalida, type PosicionNodo, type Valor,
} from '../vendor/motor-esquemas';
import { parseFormula, type Node } from '../equations/parse';
import { SPANISH_FUNCTIONS, translateFormula } from '../engine/translate';
import { isError } from '../model/types';
import { chartSpot } from './framePath';
import type { RunResult } from './run';
import { shortValue } from './sample';
import { isFrame, type FrameNode, type PValue, type Program, type ProgramNode } from './types';
import { frameNames, ITER_OUTS } from './ports';
import { fractionOf } from './motorNames';

const PALETTE: Color[] = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'];

/**
 * A value of the run as the engine writes it: a number, a complex one, a text, or a list of rows.
 * `exact`: the program calculates with fractions, so 37/32 is one (the engine cuts a very long one).
 */
export function motorValue(v: PValue | undefined, exact = false): Valor | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'number') return Number.isFinite(v) ? v : String(v);
  if (Array.isArray(v)) {
    // Each element as it is: a number, a text, a complex number, a fraction (an error, its text).
    const rows = v.map((r) => r.map((x) => (motorValue(x, exact) ?? '') as Elemento));
    return rows.length === 1 ? rows[0] : rows;
  }
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
  if (isError(v)) return v.error;
  // a complex number, as the engine writes it (a + bi)
  if (typeof v === 'string') {
    const f = exact ? fractionOf(v) : null;
    if (f) return f;
    const z = complejoDeTexto(v);
    if (z && z.im !== 0) return z;
  }
  return shortValue(v);
}

/** A column of values of any kind as a list (each element alone, not in a row of its own). */
const asList = (x: Valor): Valor =>
  Array.isArray(x) && x.every((r) => Array.isArray(r) && r.length === 1) ? (x as Elemento[][]).map((r) => r[0]) : x;

/** Variable names in a formula become refs (named by `refName`), so the translator calls us to write them. */
function namesToRefs(n: Node): NodoCells {
  const T = (x: Node) => namesToRefs(x);
  switch (n.t) {
    case 'name': return { t: 'ref', key: n.name };
    case 'fn': return { t: 'fn', f: n.f, args: n.args.map(T) };
    case 'op': return { t: 'op', o: n.o, a: T(n.a), b: T(n.b) };
    case 'neg': case 'pct': case 'par': return { t: n.t, a: T(n.a) } as NodoCells;
    default: return n as NodoCells;
  }
}

/** The engine writes the functions it doesn't know by their English name: back to the Spanish one. */
const SPANISH_NAME = new Map<string, string>();
for (const [es, en] of Object.entries(SPANISH_FUNCTIONS)) if (!SPANISH_NAME.has(en.toLowerCase())) SPANISH_NAME.set(en.toLowerCase(), es.toLowerCase());
function inSpanish(x: Nodo): Nodo {
  const fix = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(fix);
    if (!v || typeof v !== 'object') return v;
    const o = Object.fromEntries(Object.entries(v).map(([k, y]) => [k, fix(y)])) as Record<string, unknown>;
    if (o.t === 'fn' && typeof o.s === 'string') o.s = SPANISH_NAME.get(o.s) ?? o.s;
    return o;
  };
  return fix(x) as Nodo;
}

const trees = new Map<string, Node | null>();
/** A formula's tree, read once; null when it can't be read. */
function treeOf(text: string): Node | null {
  let tree = trees.get(text);
  if (tree === undefined) {
    try {
      tree = parseFormula(`=${translateFormula(text.replace(/^=/, ''))}`);
    } catch {
      tree = null;
    }
    if (trees.size > 2000) trees.clear();
    trees.set(text, tree);
  }
  return tree;
}

/** A formula of a node, written as the engine's math; null if it can't be read. */
export function formulaNode(text: string, symbol: (name: string) => Nodo): Nodo | null {
  const tree = treeOf(text);
  if (!tree) return null;
  return inSpanish(nodoDesdeCells(namesToRefs(tree), {
    ref: (r) => symbol(r.key),
    rango: (r) => ({ celdas: [txt(`${r.from}:${r.to}`)] }),
  }));
}

/**
 * A program's variable as a symbol: one letter, maybe with a number or a k (n0 → n₀, x1 → x₁), or a
 * Greek name is math; a word (paso, siguiente, par) is written upright, whole. In the sheet's
 * dictionary «par» would be p with subscript ar: a program's names are words.
 */
export function programSymbol(name: string, c?: Color): Nodo {
  const s = name.trim();
  if (/^[A-Za-z](\d+|_.+)?'*$/.test(s) || /^(alfa|alpha|beta|gamma|delta|epsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|fi|omega)$/i.test(s)) return simboloCells(s, c);
  return { t: 'letra', s, alf: 'rm', c };
}

/** Only numbers (a list of them, or a column) as a list; undefined when there is something else. */
const numbers = (v: PValue | undefined): number[] | undefined => {
  const x = motorValue(v);
  if (typeof x === 'number') return [x];
  if (Array.isArray(x) && x.every((r) => typeof r === 'number')) return x as number[];
  if (Array.isArray(x) && x.every((r) => Array.isArray(r) && r.length === 1 && typeof r[0] === 'number')) return (x as number[][]).map((r) => r[0]);
  return undefined;
};

export function programScene(program: Program, run: RunResult | null): DatosEscena {
  const byId = new Map(program.nodes.map((n) => [n.id, n]));
  const exact = program.nodes.some((n) => n.kind === 'iterate' && n.exact);
  const shown = (v: PValue | undefined) => motorValue(v, exact);
  const value = (key: string) => shown(run?.values.get(key));
  const wireInto = (node: string, port: string) => program.wires.find((w) => w.to.node === node && w.to.port.toLowerCase() === port.toLowerCase());
  const outsOf = (node: string) => program.wires.filter((w) => w.from.node === node);

  // Colors: each node that gives values, in the order of the canvas (left to right, top to bottom).
  const color = new Map<string, Color>();
  [...new Set(program.wires.map((w) => w.from.node))]
    .map((id) => byId.get(id))
    .filter((n): n is ProgramNode => !!n && !isFrame(n))
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .forEach((n, i) => color.set(n.id, PALETTE[i % PALETTE.length]));
  /** A frame's state wears the color of the node that gives its new value. */
  const stateColor = (f: string, s: string) => color.get(wireInto(f, `next:${s}`)?.from.node ?? '');

  /** The frames a node is inside, from the nearest out. */
  const framesOf = (n: ProgramNode): FrameNode[] => {
    const out: FrameNode[] = [];
    for (let p = n.parent && byId.get(n.parent); p && isFrame(p); p = p.parent ? byId.get(p.parent) : undefined) out.push(p);
    return out;
  };

  /** The name a node's value goes by: the variable it feeds, else its label, else its kind. */
  const nameOf = (n: ProgramNode): { name: string; next?: string } => {
    if (n.kind === 'input' || n.kind === 'output') return { name: n.name };
    for (const w of outsOf(n.id)) {
      if (w.to.port.startsWith('next:')) return { name: w.to.port.slice(5), next: w.to.node };
      if (!w.to.port.includes(':') && w.to.port !== 'in') return { name: w.to.port };
    }
    return { name: ('label' in n && n.label) || (n.kind === 'value' ? 'v' : 'y') };
  };
  const symbolOfNode = (n: ProgramNode): Nodo => {
    const { name, next } = nameOf(n);
    const s = programSymbol(name, color.get(n.id));
    return next ? conVuelta(s, true) : s;
  };
  const stateSymbol = (f: string, s: string, round: 'k' | 'k+1' | 'final') => {
    const base = programSymbol(s, stateColor(f, s));
    return round === 'final' ? base : conVuelta(base, round === 'k+1');
  };

  /** Where a wire's value comes from, as an id of the scene, and its symbol; null: not shown. */
  const source = (from: { node: string; port: string }): { de: string; simbolo: Nodo } | null => {
    const n = byId.get(from.node);
    if (!n) return null;
    if (!isFrame(n)) return { de: n.id, simbolo: symbolOfNode(n) };
    const [kind, s] = from.port.split(':');
    if (n.kind === 'iterate') {
      if (kind === 'cur' && s === 'k') return { de: vueltaActual(n.id), simbolo: programSymbol('k') };
      if (kind === 'cur') return { de: estadoActual(n.id, s), simbolo: stateSymbol(n.id, s, 'k') };
      if (kind === 'out') return { de: estadoFinal(n.id, s), simbolo: stateSymbol(n.id, s, 'final') };
      if (kind === 'hist') return { de: historial(n.id, s), simbolo: programSymbol(`historial ${s}`) };
      if (from.port === ITER_OUTS.steps) return { de: salidaMarco(n.id, 'vueltas'), simbolo: txt('vueltas') };
      if (from.port === ITER_OUTS.reason) return { de: salidaMarco(n.id, 'motivo'), simbolo: txt('motivo') };
    }
    if (n.kind === 'each') {
      if (kind === 'cur') return s === 'index' ? { de: posicionDe(n.id), simbolo: programSymbol(n.index) } : { de: elementoDe(n.id), simbolo: programSymbol(n.item) };
      if (kind === 'out') return { de: resultadosDe(n.id), simbolo: programSymbol('resultados') };
    }
    return null;
  };

  /** What a variable of node `n` reads: its wire, else a state of a frame around it, else an input. */
  const reads = (n: ProgramNode, name: string): { de: string; simbolo: Nodo } | null => {
    const w = wireInto(n.id, name);
    if (w) return source(w.from);
    for (const f of framesOf(n)) {
      const port = frameNames(f)[name.toLowerCase()];
      if (port) return source({ node: f.id, port });
    }
    const input = program.nodes.find((m) => m.kind === 'input' && m.name.toLowerCase() === name.toLowerCase());
    return input ? { de: input.id, simbolo: symbolOfNode(input) } : null;
  };
  const symbolIn = (n: ProgramNode) => (name: string) => reads(n, name)?.simbolo ?? programSymbol(name);
  const math = (n: ProgramNode, text: string) => formulaNode(text, symbolIn(n)) ?? txt(text);
  const inputsOf = (n: ProgramNode, names: string[]) => {
    const seen = new Set<string>();
    return names.flatMap((name) => {
      const r = reads(n, name);
      if (!r || seen.has(r.de)) return [];
      seen.add(r.de);
      return [r];
    });
  };
  const varsOf = (texts: string[]) => {
    const out: string[] = [];
    const walkNames = (x: Node): void => {
      if (x.t === 'name') out.push(x.name);
      else if (x.t === 'fn') x.args.forEach(walkNames);
      else if (x.t === 'op') { walkNames(x.a); walkNames(x.b); }
      else if (x.t === 'neg' || x.t === 'pct' || x.t === 'par') walkNames(x.a);
    };
    for (const t of texts) {
      const tree = treeOf(t);
      if (tree) walkNames(tree); // (unreadable: it has no inputs to draw)
    }
    return [...new Set(out)];
  };

  const datos: Dato[] = [];
  const tarjetas: DatosTarjeta[] = [];
  const salidas: NodoSalida[] = [];
  for (const n of program.nodes) {
    if (n.kind === 'input' || n.kind === 'value') {
      const v = value(`${n.id}:out`);
      datos.push({
        id: n.id,
        simbolo: symbolOfNode(n),
        valor: v ?? (n.kind === 'input' ? n.sample : n.formula),
        color: color.get(n.id),
        ayuda: n.kind === 'input' ? n.about || `Entrada ${n.name}: el valor de prueba` : n.label || 'Valor',
        ...(n.unit ? { unidad: n.unit } : {}),
      });
    } else if (n.kind === 'formula' || n.kind === 'cases') {
      const out = symbolOfNode(n);
      const texts = n.kind === 'formula' ? [n.formula] : [...n.cases.flatMap((c) => [c.when, c.then]), n.otherwise];
      const ecuacion = n.kind === 'formula'
        ? fila(out, rel('='), math(n, n.formula))
        : fila(out, rel('='), casos(...n.cases.map((c): [Nodo, Nodo] => [math(n, c.then), fila(txt('si '), math(n, c.when))]), [math(n, n.otherwise), txt('si no')]));
      const chosen = n.kind === 'cases' ? run?.chosen.get(n.id) : undefined;
      tarjetas.push({
        id: n.id,
        titulo: n.label || (n.kind === 'cases' ? 'Por tramos' : 'Fórmula'),
        color: color.get(n.id) ?? 'k',
        entradas: inputsOf(n, varsOf(texts)),
        ecuacion,
        resultado: { simbolo: out, valor: value(`${n.id}:out`), ...(n.unit ? { unidad: n.unit } : {}) },
        // the case the run chose (−1: «si no»)
        ...(chosen !== undefined ? { rama: chosen } : {}),
      });
    } else if (n.kind === 'stop') {
      // Alto: a condition of its frame, looked at before each round
      const frame = n.parent ? byId.get(n.parent) : undefined;
      tarjetas.push({
        id: n.id,
        titulo: n.label || 'Alto',
        color: 'k',
        entradas: inputsOf(n, varsOf([n.formula])),
        ecuacion: math(n, n.formula),
        alto: frame?.kind === 'iterate' && frame.tol !== null ? { tolerancia: frame.tol } : {},
      });
    } else if (n.kind === 'output') {
      const w = wireInto(n.id, 'in');
      const src = w && source(w.from);
      if (!src) continue;
      const v = shown(run?.outputs.find((o) => o.name === n.name)?.value ?? (w ? run?.values.get(`${w.from.node}:${w.from.port}`) : undefined));
      salidas.push({ id: n.id, de: src.de, simbolo: programSymbol(n.name), ...(v !== undefined ? { valor: v } : {}) });
    }
  }

  /** What a frame holds: its cards, its Alto conditions and the frames inside it. */
  const inside = (f: FrameNode) => program.nodes.filter((m) => m.parent === f.id && (m.kind === 'formula' || m.kind === 'cases' || m.kind === 'stop' || isFrame(m))).map((m) => m.id);
  /** The trace of a frame, round by round: each state's value and each inner card's result. */
  const traceOf = (f: FrameNode, states: { id: string; port: string }[]): DatosMarco['traza'] => {
    const t = run?.frames.get(f.id);
    if (!t?.rounds.length) return undefined;
    const cards = program.nodes.filter((m) => m.parent === f.id && (m.kind === 'formula' || m.kind === 'cases'));
    return {
      estados: t.rounds.map((r) => Object.fromEntries(states.flatMap((s) => {
        const x = shown(r.get(`${f.id}:${s.port}`));
        return x === undefined ? [] : [[s.id, x]];
      }))),
      tarjetas: t.rounds.map((r) => Object.fromEntries(cards.flatMap((c) => {
        const x = shown(r.get(`${c.id}:out`));
        return x === undefined ? [] : [[c.id, x]];
      }))),
    };
  };
  /** Several results as a list, whatever the shape of the list that was gone through. */
  const gatheredList = (v: PValue | undefined) => {
    const x = shown(v);
    return numbers(v) ?? (x === undefined ? x : asList(x));
  };
  /** The outputs a frame gives besides its states' final values, when something reads them. */
  const usedOuts = (f: FrameNode) => {
    const ports = new Set(outsOf(f.id).map((w) => w.from.port));
    return { vueltas: ports.has(ITER_OUTS.steps), motivo: ports.has(ITER_OUTS.reason), historial: f.kind === 'iterate' ? f.states.filter((s) => ports.has(`hist:${s}`)) : [] };
  };

  /** The histories that aren't of plain numbers (fractions, complex…): the engine makes by itself only those of numbers. */
  const historiesOf = (f: FrameNode, states: string[]) => {
    const own = states.flatMap((s) => {
      const v = run?.values.get(`${f.id}:hist:${s}`);
      return v === undefined || numbers(v) ? [] : [[s, asList(shown(v)!)] as const];
    });
    return own.length ? { historiales: Object.fromEntries(own) } : {};
  };
  const marcos: DatosMarco[] = program.nodes.filter(isFrame).map((f) => {
    const trace = run?.frames.get(f.id);
    const resultado = trace ? { vueltas: trace.steps, motivo: trace.message } : undefined;
    const from = (port: string) => {
      const w = wireInto(f.id, port);
      return w ? source(w.from) : null;
    };
    // (only an outer frame shows the chart of its rounds)
    const recorrido = f.path && !f.parent ? { recorrido: f.path } : {};
    if (f.kind === 'each') {
      const list = from('in:lista'), w = wireInto(f.id, 'in:lista');
      const items = w && run?.values.get(`${w.from.node}:${w.from.port}`);
      const gathered = wireInto(f.id, 'next:resultado');
      const gatheredFrom = gathered && source(gathered.from);
      return {
        id: f.id,
        titulo: f.label || 'Para cada',
        ...recorrido,
        tipo: 'paraCada',
        tarjetas: inside(f),
        estados: [],
        resultado,
        lista: { de: list?.de ?? '', simbolo: list?.simbolo ?? programSymbol('lista'), elemento: programSymbol(f.item), posicion: programSymbol(f.index), valores: items === undefined ? undefined : (!Array.isArray(items) ? [items] : f.by === 'rows' && items.length > 1 && items[0].length > 1 ? items.map((r) => [r]) : items.flat()).map((x) => shown(x) ?? '') },
        ...(gatheredFrom ? { resultados: { de: gatheredFrom.de, simbolo: programSymbol('resultados'), valores: gatheredList(run?.values.get(`${f.id}:out:resultado`)) } } : {}),
        traza: traceOf(f, [{ id: 'elemento', port: 'cur:item' }]),
      };
    }
    const outs = usedOuts(f);
    return {
      id: f.id,
      titulo: f.label || 'Iterar',
      ...recorrido,
      tipo: 'iterar',
      tarjetas: inside(f),
      estados: f.states.map((s) => ({
        id: s,
        simbolo: programSymbol(s, stateColor(f.id, s)),
        inicial: from(`in:${s}`)?.de ?? '',
        nuevo: wireInto(f.id, `next:${s}`)?.from.node ?? '',
        valorFinal: value(`${f.id}:out:${s}`),
      })),
      // the frame's own condition; the Alto nodes inside are cards with the «alto» facet
      condicion: f.stop.trim() ? formulaNode(f.stop, (name) => (f.states.some((s) => s.toLowerCase() === name.toLowerCase()) ? stateSymbol(f.id, name, 'k') : name.toLowerCase() === 'k' ? programSymbol('k') : programSymbol(name))) ?? txt(f.stop) : undefined,
      tolerancia: f.tol ?? undefined,
      maximo: f.max,
      resultado,
      ...(outs.vueltas || outs.motivo || outs.historial.length ? { salidas: outs } : {}),
      ...historiesOf(f, outs.historial),
      traza: traceOf(f, f.states.map((s) => ({ id: s, port: `cur:${s}` }))),
    };
  });

  // Where each node is on Cells' canvas (the outer ones: the engine lays out what is inside a frame).
  const posiciones: Record<string, PosicionNodo> = {};
  for (const n of program.nodes) {
    if (n.parent) continue;
    posiciones[n.id] = isFrame(n) ? { x: n.x, y: n.y, ancho: n.w, alto: n.h } : { x: n.x, y: n.y };
    if (isFrame(n)) Object.assign(posiciones, chartSpot(n));
  }

  return { datos, tarjetas, marcos, salidas, posiciones };
}

/**
 * What the engine can't read from the scene's data: the steps and the reason of each frame (on
 * its own ports) and each state's history, from the run. Given with `escena.ponerValores`.
 */
export function frameValues(program: Program, run: RunResult | null): Record<string, Valor> {
  const out: Record<string, Valor> = {};
  if (!run) return out;
  const exact = program.nodes.some((n) => n.kind === 'iterate' && n.exact);
  for (const f of program.nodes.filter(isFrame)) {
    const t = run.frames.get(f.id);
    if (t) {
      out[salidaMarco(f.id, 'vueltas')] = t.steps;
      out[salidaMarco(f.id, 'motivo')] = t.message;
    }
    if (f.kind === 'iterate')
      for (const s of f.states) {
        const v = run.values.get(`${f.id}:hist:${s}`), h = numbers(v) ?? asList(motorValue(v, exact) ?? []);
        if (v !== undefined) out[historial(f.id, s)] = h;
      }
  }
  return out;
}
