import { parseFormula, walk } from '../equations/parse';
import type { ProgramNode } from './types';

// The ports of each kind of node. A formula's inputs are its variables, found in its text, so
// writing n/2 gives the node an input «n». Frames have ports on both sides of their border: the
// outer ones take and give values to the rest of the program, the inner ones to the nodes inside.

export interface Port {
  id: string;
  label: string;
  /** An index written small after the label: n with k is nₖ (a state in a round). */
  sub?: string;
}

export interface NodePorts {
  ins: Port[];
  outs: Port[];
  /** A frame's ports on the inside of its border: values for the inner nodes (left)… */
  innerOuts?: Port[];
  /** …and the new values they give back (right). */
  innerIns?: Port[];
}

/** A variable name: it can't look like a cell (x1, AB12) and can't be TRUE or FALSE. */
export function variableProblem(name: string): string | null {
  if (!/^[A-Za-z_À-ɏ][\w.À-ɏ]*$/.test(name)) return `«${name}» no sirve como nombre: usá letras, números y _`;
  if (/^[A-Za-z]{1,3}\d+$/.test(name)) return `«${name}» se lee como una celda: usá ${name.replace(/(\d+)$/, '_$1')}`;
  if (/^(true|false|verdadero|falso)$/i.test(name)) return `«${name}» es un valor lógico, no un nombre`;
  return null;
}

const varCache = new Map<string, { vars: string[]; error: string | null }>();

/**
 * The variables a formula reads, in order of appearance (n/2+c → n, c), compared without
 * capitals. A formula that can't be read or that points at cells gives an error.
 */
export function formulaVars(formula: string): { vars: string[]; error: string | null } {
  const hit = varCache.get(formula);
  if (hit) return hit;
  let out: { vars: string[]; error: string | null };
  if (!formula.trim()) out = { vars: [], error: 'Falta la fórmula' };
  else {
    try {
      const seen = new Map<string, string>();
      let error: string | null = null;
      for (const n of walk(parseFormula(formula))) {
        if (n.t === 'name' && !seen.has(n.name.toLowerCase())) seen.set(n.name.toLowerCase(), n.name);
        if ((n.t === 'ref' || n.t === 'range') && !error)
          error = `${n.t === 'ref' ? n.key : `${n.from}:${n.to}`} se lee como una celda: un programa no lee celdas (pasalas como entrada) y los nombres no pueden parecer celdas`;
      }
      out = { vars: [...seen.values()], error };
    } catch (e) {
      out = { vars: [], error: (e as Error).message };
    }
  }
  if (varCache.size > 2000) varCache.clear();
  varCache.set(formula, out);
  return out;
}

/** Every formula a node holds. */
export function formulasOf(n: ProgramNode): string[] {
  switch (n.kind) {
    case 'value':
    case 'formula':
    case 'stop':
      return [n.formula];
    case 'cases':
      return [...n.cases.flatMap((c) => [c.when, c.then]), n.otherwise];
    default:
      return [];
  }
}

/** The variables a formula or Por tramos node reads: one input port each. */
export function nodeVars(n: ProgramNode): string[] {
  if (n.kind !== 'formula' && n.kind !== 'cases' && n.kind !== 'stop') return [];
  const seen = new Map<string, string>();
  for (const f of formulasOf(n)) for (const v of formulaVars(f).vars) if (!seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
  return [...seen.values()];
}

export const ITER_OUTS = { steps: 'pasos', reason: 'motivo' } as const;

export function portsOf(n: ProgramNode): NodePorts {
  switch (n.kind) {
    case 'input':
      return { ins: [], outs: [{ id: 'out', label: '' }] };
    case 'value':
      return { ins: [], outs: [{ id: 'out', label: '' }] };
    case 'formula':
    case 'cases':
      return { ins: nodeVars(n).map((v) => ({ id: v, label: v })), outs: [{ id: 'out', label: '' }] };
    case 'stop':
      return { ins: nodeVars(n).map((v) => ({ id: v, label: v })), outs: [] };
    case 'output':
      return { ins: [{ id: 'in', label: '' }], outs: [] };
    case 'iterate':
      return {
        // A state's start comes in where its current value goes out (n₀ → nₖ), and its new value
        // comes in where its final one goes out (nₖ₊₁ → n final): one row each, as a loop drawn round.
        ins: n.states.map((s) => ({ id: `in:${s}`, label: '' })),
        outs: [
          ...n.states.map((s) => ({ id: `out:${s}`, label: `${s} final` })),
          ...n.states.map((s) => ({ id: `hist:${s}`, label: `historial ${s}` })),
          { id: ITER_OUTS.steps, label: 'pasos' },
          { id: ITER_OUTS.reason, label: 'motivo' },
        ],
        innerOuts: [...n.states.map((s) => ({ id: `cur:${s}`, label: s, sub: 'k' })), { id: 'cur:k', label: 'k' }],
        innerIns: n.states.map((s) => ({ id: `next:${s}`, label: s, sub: 'k+1' })),
      };
    case 'each':
      return {
        ins: [{ id: 'in:lista', label: 'lista' }],
        outs: [{ id: 'out:resultado', label: 'resultados' }],
        innerOuts: [
          { id: 'cur:item', label: n.item },
          { id: 'cur:index', label: n.index },
        ],
        innerIns: [{ id: 'next:resultado', label: 'resultado' }],
      };
  }
}

/** The names a frame gives its inner nodes, by which they can read them without a wire. */
export function frameNames(n: ProgramNode): Record<string, string> {
  if (n.kind === 'iterate') return Object.fromEntries([...n.states.map((s) => [s.toLowerCase(), `cur:${s}`]), ['k', 'cur:k']]);
  if (n.kind === 'each') return { [n.item.toLowerCase()]: 'cur:item', [n.index.toLowerCase()]: 'cur:index' };
  return {};
}
