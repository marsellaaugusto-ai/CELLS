// A program drawn by motor-esquemas (its main, copied in src/vendor/motor-esquemas-2) in the R4
// skin: Cells' program becomes the engine's scene. Pure: from the program and its last run, the
// scene's data (pills), cards and Iterar / Para cada frames; the view (ProgramScene.tsx) draws it.
//
// - Entrada and Valor are pills; Fórmula, Por tramos and Salida are cards; Iterar and Para cada are
//   frames with their states; Alto is the frame's «hasta» condition (with the frame's own one).
// - A node has no name of its own: its symbol is the variable it feeds (paso → nₖ₊₁ when it feeds
//   the state n's new value, b when it feeds a port «b»), or its label.
// - Cells still calculates: the values are those of the run, not the engine's.
// What the engine can't show yet (k, a state's history, a frame's steps and reason as wires, frames
// inside frames) is listed in docs/prompt-motor-esquemas.md.

import { nodoDesdeCells, simboloCells, type NodoCells } from '../vendor/motor-esquemas-2/adaptadores/cells';
import { casos, fila, rel, txt, type Color, type Nodo } from '../vendor/motor-esquemas-2/notacion/arbol';
import { conVuelta, estadoActual, estadoFinal, type DatosMarco } from '../vendor/motor-esquemas-2/tarjeta/marco';
import type { DatosEscena, Dato } from '../vendor/motor-esquemas-2/tarjeta/escena';
import type { DatosTarjeta } from '../vendor/motor-esquemas-2/tarjeta/tarjeta';
import type { Valor } from '../vendor/motor-esquemas-2/tarjeta/valores';
import { parseFormula, type Node } from '../equations/parse';
import { SPANISH_FUNCTIONS, translateFormula } from '../engine/translate';
import { isError } from '../model/types';
import type { RunResult } from './run';
import { shortValue } from './sample';
import { isFrame, type FrameNode, type PValue, type Program, type ProgramNode } from './types';
import { frameNames } from './ports';

const PALETTE: Color[] = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'];
const FRAME_OUT: Record<string, string> = { pasos: 'las vueltas del marco', motivo: 'por qué paró el marco', 'cur:k': 'la vuelta' };

/** A value of the run as the engine writes it: a number, a text, or a list of rows. */
export function motorValue(v: PValue | undefined): Valor | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'number') return Number.isFinite(v) ? v : String(v);
  if (Array.isArray(v)) {
    const rows = v.map((r) => r.map((x) => (typeof x === 'number' ? x : NaN)));
    if (rows.every((r) => r.every(Number.isFinite))) return rows.length === 1 ? rows[0] : rows;
    return shortValue(v);
  }
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
  if (isError(v)) return v.error;
  return shortValue(v);
}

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

/** A formula of a node, written as the engine's math; null if it can't be read. */
export function formulaNode(text: string, symbol: (name: string) => Nodo): Nodo | null {
  let tree: Node;
  try {
    tree = parseFormula(`=${translateFormula(text.replace(/^=/, ''))}`);
  } catch {
    return null;
  }
  return inSpanish(nodoDesdeCells(namesToRefs(tree), {
    ref: (r) => symbol(r.key),
    rango: (r) => ({ celdas: [txt(`${r.from}:${r.to}`)] }),
  }));
}

/** A frame's state shows one number or text: a list is written short. */
const scalar = (v: Valor | undefined): number | string | undefined => (Array.isArray(v) ? `[${v.length}]` : v);

export function programScene(program: Program, run: RunResult | null): DatosEscena {
  const byId = new Map(program.nodes.map((n) => [n.id, n]));
  const value = (key: string) => motorValue(run?.values.get(key));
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
    const s = simboloCells(name, color.get(n.id));
    return next ? conVuelta(s, true) : s;
  };
  const stateSymbol = (f: string, s: string, round: 'k' | 'k+1' | 'final') => {
    const base = simboloCells(s, stateColor(f, s));
    return round === 'final' ? base : conVuelta(base, round === 'k+1');
  };

  /** Where a wire's value comes from, as an id of the scene, and its symbol; null: not shown. */
  const source = (from: { node: string; port: string }): { de: string; simbolo: Nodo } | null => {
    const n = byId.get(from.node);
    if (!n) return null;
    if (!isFrame(n)) return { de: n.id, simbolo: symbolOfNode(n) };
    const [kind, s] = from.port.split(':');
    if (n.kind === 'iterate' && kind === 'cur' && s !== 'k') return { de: estadoActual(n.id, s), simbolo: stateSymbol(n.id, s, 'k') };
    if (n.kind === 'iterate' && (kind === 'out' || kind === 'hist')) return { de: estadoFinal(n.id, s), simbolo: stateSymbol(n.id, s, 'final') };
    if (n.kind === 'each' && kind === 'cur') {
      const name = s === 'index' ? n.index : n.item;
      return { de: estadoActual(n.id, 'item'), simbolo: simboloCells(name) };
    }
    if (n.kind === 'each' && kind === 'out') return { de: estadoFinal(n.id, 'item'), simbolo: simboloCells('resultados') };
    return null; // k, pasos, motivo: the engine has no port for them yet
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
  const symbolIn = (n: ProgramNode) => (name: string) => reads(n, name)?.simbolo ?? simboloCells(name);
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
    for (const t of texts) {
      try {
        const walkNames = (x: Node): void => {
          if (x.t === 'name') out.push(x.name);
          else if (x.t === 'fn') x.args.forEach(walkNames);
          else if (x.t === 'op') { walkNames(x.a); walkNames(x.b); }
          else if (x.t === 'neg' || x.t === 'pct' || x.t === 'par') walkNames(x.a);
        };
        walkNames(parseFormula(`=${translateFormula(t)}`));
      } catch {
        // unreadable: it has no inputs to draw
      }
    }
    return [...new Set(out)];
  };

  const datos: Dato[] = [];
  const tarjetas: DatosTarjeta[] = [];
  for (const n of program.nodes) {
    if (n.kind === 'input' || n.kind === 'value') {
      const v = value(`${n.id}:out`);
      datos.push({
        id: n.id,
        simbolo: symbolOfNode(n),
        valor: v ?? (n.kind === 'input' ? n.sample : n.formula),
        color: color.get(n.id),
        ayuda: n.kind === 'input' ? `Entrada ${n.name}: el valor de prueba` : n.label || 'Valor',
      });
    } else if (n.kind === 'formula' || n.kind === 'cases') {
      const out = symbolOfNode(n);
      const texts = n.kind === 'formula' ? [n.formula] : [...n.cases.flatMap((c) => [c.when, c.then]), n.otherwise];
      const ecuacion = n.kind === 'formula'
        ? fila(out, rel('='), math(n, n.formula))
        : fila(out, rel('='), casos(...n.cases.map((c): [Nodo, Nodo] => [math(n, c.then), fila(txt('si '), math(n, c.when))]), [math(n, n.otherwise), txt('si no')]));
      tarjetas.push({
        id: n.id,
        titulo: n.label || (n.kind === 'cases' ? 'Por tramos' : 'Fórmula'),
        color: color.get(n.id) ?? 'k',
        entradas: inputsOf(n, varsOf(texts)),
        ecuacion,
        resultado: { simbolo: out, valor: value(`${n.id}:out`) },
      });
    } else if (n.kind === 'output') {
      const w = wireInto(n.id, 'in');
      const src = w && source(w.from);
      const out = simboloCells(n.name);
      const v = motorValue(run?.outputs.find((o) => o.name === n.name)?.value ?? (w ? run?.values.get(`${w.from.node}:${w.from.port}`) : undefined));
      tarjetas.push({
        id: n.id,
        titulo: n.name,
        color: (w && color.get(w.from.node)) ?? 'k',
        entradas: src ? [src] : [],
        // A frame's steps or reason has no port in the engine yet: said in words.
        ecuacion: fila(out, rel('='), src ? src.simbolo : txt(w ? FRAME_OUT[w.from.port] ?? w.from.port : '—')),
        resultado: { simbolo: out, valor: v },
      });
    }
  }

  const marcos: DatosMarco[] = program.nodes.filter(isFrame).map((f) => {
    const inner = program.nodes.filter((m) => m.parent === f.id && (m.kind === 'formula' || m.kind === 'cases')).map((m) => m.id);
    const trace = run?.frames.get(f.id);
    const resultado = trace ? { vueltas: trace.steps, motivo: trace.message } : undefined;
    const from = (port: string) => {
      const w = wireInto(f.id, port);
      return w ? source(w.from)?.de ?? '' : '';
    };
    if (f.kind === 'each') {
      return {
        id: f.id, titulo: f.label || 'Para cada', tipo: 'paraCada', tarjetas: inner, resultado,
        estados: [{ id: 'item', simbolo: simboloCells(f.item), inicial: from('in:lista'), nuevo: wireInto(f.id, 'next:resultado')?.from.node ?? '' }],
      };
    }
    const stops = program.nodes.filter((m) => m.parent === f.id && m.kind === 'stop').map((m) => math(m, (m as { formula: string }).formula));
    if (f.stop.trim()) stops.unshift(formulaNode(f.stop, (name) => (f.states.some((s) => s.toLowerCase() === name.toLowerCase()) ? stateSymbol(f.id, name, 'k') : simboloCells(name))) ?? txt(f.stop));
    return {
      id: f.id,
      titulo: f.label || 'Iterar',
      tarjetas: inner,
      estados: f.states.map((s) => ({
        id: s,
        simbolo: simboloCells(s, stateColor(f.id, s)),
        inicial: from(`in:${s}`),
        nuevo: wireInto(f.id, `next:${s}`)?.from.node ?? '',
        valorFinal: scalar(value(`${f.id}:out:${s}`)),
      })),
      condicion: stops.length ? fila(...stops.flatMap((s, i) => (i ? [txt(' o '), s] : [s]))) : undefined,
      tolerancia: f.tol ?? undefined,
      maximo: f.max,
      resultado,
    };
  });

  return { datos, tarjetas, marcos };
}
