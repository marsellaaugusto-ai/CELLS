import type { Value } from '../model/types';
import { isError } from '../model/types';
import { parseComplex } from '../engine/complex';
import { FormulaRunner, isMatrix, truthy, type Bindings } from './formula';
import { formulaVars, frameNames, nodeVars, portsOf } from './ports';
import { parseFormula, walk, type Node } from '../equations/parse';
import { analyze, type Analysis } from './structure';
import { Unsupported, prepareExact, wireToDecimal } from './exactFormula';
import type { CasesNode, EachNode, IterateNode, Program, ProgramNode, PValue } from './types';

// Runs a program: its nodes in the order the wires ask, frames round after round. Everything a
// frame stops for is told apart (a condition, convergence, a cycle, an error, the round limit,
// the time limit), because «it stopped» is not «it converged».

type Fns = Record<string, (...args: never[]) => unknown>;

export type StopReason = 'condition' | 'converged' | 'max' | 'cycle' | 'error' | 'time' | 'precision' | 'done';

export const REASON_TEXT: Record<StopReason, string> = {
  condition: 'condición cumplida',
  converged: 'convergió',
  max: 'máximo de vueltas',
  cycle: 'ciclo',
  error: 'error',
  time: 'tiempo agotado',
  precision: 'números demasiado grandes para ser exactos',
  done: 'lista recorrida',
};

/** What a frame did, round by round when asked to record it (the editor's Recorrer). */
export interface FrameTrace {
  reason: StopReason;
  /** The reason in words, with details (the cycle's length, the error). */
  message: string;
  steps: number;
  /** Per round: the value on every port inside the frame ("nodeId:port"). */
  rounds: Map<string, PValue>[];
  /** Per round: the case a Por tramos node inside chose (its index; -1: «si no»). */
  chosen: Map<string, number>[];
  /** More rounds than were recorded. */
  truncated: boolean;
}

export interface RunProblem {
  node?: string;
  message: string;
}

export interface RunResult {
  outputs: { name: string; value: PValue }[];
  /** The last value on every port ("nodeId:port"), for the editor. */
  values: Map<string, PValue>;
  /** The case each Por tramos node chose last. */
  chosen: Map<string, number>;
  frames: Map<string, FrameTrace>;
  problems: RunProblem[];
}

export interface RunOptions {
  /** The functions formulas can use: the sheet's and the book's programs. */
  functions: Fns;
  /** Record every round of every frame (for the editor). */
  trace?: boolean;
  /** When to give up (performance.now()). */
  deadline?: number;
}

/** The longest a program may run in one calculation, so the screen never freezes. */
export const RUN_BUDGET_MS = 1000;
/** Rounds recorded per frame for Recorrer. */
const TRACE_ROUNDS = 5000;

class Env {
  readonly vals = new Map<string, PValue>();
  readonly names = new Map<string, string>();
  constructor(readonly parent?: Env) {}
  get(key: string): PValue | undefined {
    return this.vals.get(key) ?? this.parent?.get(key);
  }
  named(name: string): string | undefined {
    return this.names.get(name) ?? this.parent?.named(name);
  }
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** A state's key to find it again (cycles): only plain values; null when it can't be compared. */
function stateKey(vs: PValue[]): string | null {
  for (const v of vs) if (isMatrix(v) || (v !== null && typeof v === 'object')) return null;
  return JSON.stringify(vs);
}

/** How far apart two values are: numbers, or complex numbers written as text. */
function distance(a: PValue, b: PValue): number | null {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b);
  if (isMatrix(a) || isMatrix(b)) return null;
  const za = typeof a === 'string' ? parseComplex(a) : null;
  const zb = typeof b === 'string' ? parseComplex(b) : null;
  if ((za || typeof a === 'number') && (zb || typeof b === 'number')) {
    const x = za ?? { re: a as number, im: 0 };
    const y = zb ?? { re: b as number, im: 0 };
    return Math.hypot(x.re - y.re, x.im - y.im);
  }
  return null;
}

const firstError = (vs: PValue[]): Value | null => {
  for (const v of vs) {
    if (isMatrix(v)) continue;
    if (v !== null && typeof v === 'object' && isError(v)) return v;
  }
  return null;
};

/** A column of values (a state's history); a matrix in it shows as #VALUE!. */
const column = (vs: PValue[]): Value[][] => vs.map((v) => [isMatrix(v) ? { error: '#VALUE!' } : v]);

const isComplexText = (v: PValue) => typeof v === 'string' && !!parseComplex(v) && /i|j/.test(v);

const ORDER = new Set(['<', '>', '<=', '>=']);
const bare = (n: Node): Node => (n.t === 'par' ? bare(n.a) : n);

/** Does the formula put a variable holding a complex number on a side of <, >, <= or >=? */
function comparesComplex(formula: string, b: Bindings): boolean {
  if (![...b.values()].some(isComplexText)) return false;
  try {
    for (const n of walk(parseFormula(formula))) {
      if (n.t !== 'op' || !ORDER.has(n.o)) continue;
      for (const side of [bare(n.a), bare(n.b)]) if (side.t === 'name' && isComplexText(b.get(side.name.toLowerCase()) ?? null)) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/** Runs a program with these arguments (in the order of its input nodes). */
export function runProgram(program: Program, args: PValue[], options: RunOptions): RunResult {
  const a = analyze(program);
  /** Which step of a frame gave the error first, as « (en «condición»: …)», so it can be fixed there. */
  const whereError = (scope: string, env: { vals: Map<string, PValue> }): string => {
    for (const n of a.order.get(scope) ?? []) {
      const v = env.vals.get(`${n.id}:out`);
      if (v === undefined || v === null || typeof v !== 'object' || Array.isArray(v) || !isError(v as Value)) continue;
      const name = 'label' in n && n.label ? `«${n.label}»` : 'un paso';
      const complex = [...env.vals.values()].some((x) => typeof x === 'string' && /^[-+]?[\d.]*[-+]?[\d.]*[ij]$/.test(x) && /[ij]$/.test(x));
      return ` en ${name}${complex ? ': esa fórmula no acepta números complejos (usá funciones IM.…)' : ''}`;
    }
    return '';
  };
  const runner = new FormulaRunner(options.functions);
  const byId = new Map(program.nodes.map((n) => [n.id, n]));
  /** Is this node inside an Iterar that calculates with fractions? */
  const exactAt = (id: string | undefined): boolean => {
    for (let n = id ? byId.get(id) : undefined; n; n = n.parent ? byId.get(n.parent) : undefined) if (n.kind === 'iterate' && n.exact) return true;
    return false;
  };
  const NOT_EXACT = 'Esta fórmula usa una función sin versión con fracciones: se calcula con decimales';
  /** A formula with fractions when its frame asks for them (and it can), else with decimals. */
  const calc = (formula: string, vars: string[], b: Bindings, exact: boolean, node?: string): PValue => {
    if (exact) {
      try {
        return prepareExact(formula).run(b);
      } catch (e) {
        if (!(e instanceof Unsupported)) throw e;
        problem(node, NOT_EXACT);
      }
      b = new Map([...b].map(([k, v]) => [k, wireToDecimal(v)]));
    }
    return runner.prepare(formula, vars).run(b);
  };
  const deadline = options.deadline ?? now() + RUN_BUDGET_MS;
  const result: RunResult = { outputs: [], values: new Map(), chosen: new Map(), frames: new Map(), problems: [...a.problems] };
  const problem = (node: string | undefined, message: string) => {
    if (!result.problems.some((p) => p.node === node && p.message === message)) result.problems.push({ node, message });
  };
  const root = new Env();
  a.inputs.forEach((n, i) => {
    root.vals.set(`${n.id}:out`, args[i] ?? { error: '#VALUE!' });
    root.names.set(n.name.toLowerCase(), `${n.id}:out`);
  });

  const inputOf = (node: ProgramNode, port: string, env: Env): PValue => {
    const w = a.wireTo.get(`${node.id}:${port}`);
    if (w) return env.get(`${w.from.node}:${w.from.port}`) ?? { error: '#N/A' };
    // No wire: the name of a frame's value or of an input.
    const name = port.replace(/^(in|next):/, '').toLowerCase();
    const key = port.startsWith('next:') ? undefined : env.named(name);
    if (key) return env.get(key) ?? { error: '#N/A' };
    problem(
      node.id,
      port.startsWith('next:')
        ? `Falta el cable con el valor nuevo de «${port.slice(5)}»`
        : node.kind === 'output'
          ? 'Falta el cable que trae su valor'
          : `«${port.replace(/^in:/, '')}» no está conectada`,
    );
    return { error: '#NAME?' };
  };

  const bindingsOf = (node: ProgramNode, vars: string[], env: Env): Bindings => new Map(vars.map((v) => [v.toLowerCase(), inputOf(node, v, env)]));

  /** A formula of a frame (its stop condition), reading names only. */
  const byName = (formula: string, env: Env, exact = false, frame?: string): PValue => {
    const { vars, error } = formulaVars(formula);
    if (error) return { error: '#VALUE!' };
    const b: Bindings = new Map();
    for (const v of vars) {
      const key = env.named(v.toLowerCase());
      b.set(v.toLowerCase(), key ? (env.get(key) ?? { error: '#N/A' }) : { error: '#NAME?' });
    }
    if (comparesComplex(formula, b)) return { error: '#VALUE!' };
    return calc(formula, vars, b, exact, frame);
  };

  /**
   * A complex number compared with < or >: the engine would compare the text letter by letter and
   * give a meaningless TRUE or FALSE, so it is an error with what to compare instead.
   */
  const COMPLEX_ORDER = 'Los complejos no se ordenan: compará IM.ABS(z), IM.REAL(z) o IM.ANGULO(z)';
  const run = (node: ProgramNode, formula: string, vars: string[], b: Bindings): PValue => {
    if (comparesComplex(formula, b)) {
      problem(node.id, COMPLEX_ORDER);
      return { error: '#VALUE!' };
    }
    return calc(formula, vars, b, exactAt(node.id), node.id);
  };

  const runCases = (n: CasesNode, env: Env): { v: PValue; chosen: number } => {
    const vars = nodeVars(n);
    const b = bindingsOf(n, vars, env);
    for (let i = 0; i < n.cases.length; i++) {
      const c = run(n, n.cases[i].when, vars, b);
      if (!isMatrix(c) && isError(c)) return { v: c, chosen: i };
      if (truthy(c)) return { v: run(n, n.cases[i].then, vars, b), chosen: i };
    }
    return { v: run(n, n.otherwise, vars, b), chosen: -1 };
  };

  const runScope = (scope: string, env: Env, chosen: Map<string, number>) => {
    const order = a.order.get(scope) ?? [];
    for (const n of order) {
      if (a.cyclic.has(n.id)) {
        for (const p of portsOf(n).outs) env.vals.set(`${n.id}:${p.id}`, { error: '#CIRC!' });
        continue;
      }
      switch (n.kind) {
        case 'input':
          break;
        case 'value':
          env.vals.set(`${n.id}:out`, calc(n.formula, [], new Map(), exactAt(n.id), n.id));
          break;
        case 'formula': {
          const vars = nodeVars(n);
          const b = bindingsOf(n, vars, env);
          env.vals.set(`${n.id}:out`, run(n, n.formula, vars, b));
          break;
        }
        case 'cases': {
          const { v, chosen: c } = runCases(n, env);
          chosen.set(n.id, c);
          env.vals.set(`${n.id}:out`, v);
          break;
        }
        case 'stop': {
          const vars = nodeVars(n);
          env.vals.set(`${n.id}:out`, run(n, n.formula, vars, bindingsOf(n, vars, env)));
          break;
        }
        case 'output':
          env.vals.set(`${n.id}:in`, inputOf(n, 'in', env));
          break;
        case 'iterate':
          runIterate(n, env);
          break;
        case 'each':
          runEach(n, env);
          break;
      }
    }
  };

  const newTrace = (): FrameTrace => ({ reason: 'done', message: '', steps: 0, rounds: [], chosen: [], truncated: false });
  const record = (t: FrameTrace, inner: Env, chosen: Map<string, number>) => {
    if (!options.trace) return;
    if (t.rounds.length >= TRACE_ROUNDS) {
      t.truncated = true;
      return;
    }
    t.rounds.push(new Map(inner.vals));
    t.chosen.push(new Map(chosen));
  };
  const keepLast = (inner: Env, chosen: Map<string, number>) => {
    if (!options.trace) return;
    for (const [k, v] of inner.vals) result.values.set(k, v);
    for (const [k, v] of chosen) result.chosen.set(k, v);
  };

  function runIterate(f: IterateNode, env: Env) {
    const t = newTrace();
    const inner = new Env(env);
    for (const [name, port] of Object.entries(frameNames(f))) inner.names.set(name, `${f.id}:${port}`);
    let cur = f.states.map((s) => inputOf(f, `in:${s}`, env));
    const hist: PValue[][] = f.states.map((_, i) => [cur[i]]);
    const seen = new Map<string, number>();
    const chosen = new Map<string, number>();
    let k = 0;
    let reason: StopReason = 'max';
    let message = '';
    let failed: Value | null = firstError(cur);
    if (failed) {
      reason = 'error';
      message = `el valor inicial es ${(failed as { error: string }).error}`;
    }
    const max = Math.max(0, Math.min(1_000_000, Math.floor(f.max || 0)));
    // Alto nodes read this round's values: the round's nodes run first, and the frame stops
    // before taking their new values.
    const stops = program.nodes.filter((n) => n.kind === 'stop' && n.parent === f.id);
    while (!failed) {
      f.states.forEach((s, i) => inner.vals.set(`${f.id}:cur:${s}`, cur[i]));
      inner.vals.set(`${f.id}:cur:k`, k);
      let ran = false;
      if (stops.length) {
        runScope(f.id, inner, chosen);
        ran = true;
        const said = stops.map((n) => inner.vals.get(`${n.id}:out`) ?? null);
        const bad = said.find((v) => v !== null && !isMatrix(v) && isError(v));
        if (bad) {
          failed = bad as Value;
          reason = 'error';
          message = `el Alto da ${(bad as { error: string }).error}`;
          break;
        }
        if (said.some((v) => v !== null && truthy(v))) {
          reason = 'condition';
          break;
        }
      }
      if (f.stop.trim()) {
        const s = byName(f.stop, inner, exactAt(f.id), f.id);
        if (!isMatrix(s) && isError(s)) {
          failed = s;
          reason = 'error';
          message = `la condición de parada da ${s.error}`;
          break;
        }
        if (truthy(s)) {
          reason = 'condition';
          break;
        }
      }
      const key = f.cycle === false ? null : stateKey(cur);
      if (key !== null) {
        const at = seen.get(key);
        if (at !== undefined) {
          reason = 'cycle';
          message = `vuelve al estado de la vuelta ${at} (largo ${k - at})`;
          break;
        }
        seen.set(key, k);
      }
      if (k >= max) {
        reason = 'max';
        break;
      }
      if (now() > deadline) {
        reason = 'time';
        break;
      }
      if (!ran) runScope(f.id, inner, chosen);
      const next = f.states.map((s) => inputOf(f, `next:${s}`, inner));
      f.states.forEach((s, i) => inner.vals.set(`${f.id}:next:${s}`, next[i]));
      record(t, inner, chosen);
      const err = firstError(next);
      if (err) {
        failed = err;
        reason = 'error';
        message = `en la vuelta ${k + 1} da ${(err as { error: string }).error}${whereError(f.id, inner)}`;
        cur = next;
        k++;
        break;
      }
      if (cur.some((v, i) => typeof v === 'number' && Number.isInteger(v) && typeof next[i] === 'number' && Math.abs(next[i] as number) > Number.MAX_SAFE_INTEGER)) {
        reason = 'precision';
        message = `en la vuelta ${k + 1} pasa de 9.007.199.254.740.991 y los enteros dejan de ser exactos`;
        failed = { error: '#NUM!' };
        break;
      }
      const tol = f.tol;
      const settled = tol !== null && tol >= 0 && cur.every((v, i) => {
        const d = distance(v, next[i]);
        return d !== null && d <= tol;
      });
      cur = next;
      k++;
      f.states.forEach((_, i) => hist[i].push(cur[i]));
      if (settled) {
        reason = 'converged';
        break;
      }
    }
    keepLast(inner, chosen);
    t.reason = reason;
    t.message = message ? `${REASON_TEXT[reason]}: ${message}` : REASON_TEXT[reason];
    t.steps = k;
    result.frames.set(f.id, t);
    if (reason === 'error' || reason === 'precision') problem(f.id, t.message);
    f.states.forEach((s, i) => {
      env.vals.set(`${f.id}:out:${s}`, failed ?? cur[i]);
      env.vals.set(`${f.id}:hist:${s}`, column(hist[i]));
    });
    env.vals.set(`${f.id}:pasos`, k);
    env.vals.set(`${f.id}:motivo`, t.message);
  }

  function runEach(f: EachNode, env: Env) {
    const t = newTrace();
    const inner = new Env(env);
    for (const [name, port] of Object.entries(frameNames(f))) inner.names.set(name, `${f.id}:${port}`);
    const list = inputOf(f, 'in:lista', env);
    const grid: Value[][] = isMatrix(list) ? list : [[list]];
    // By rows, each round gets a whole row, as a list (a column), as in the engine's editor.
    const byRows = f.by === 'rows';
    /** A round that gives a list gives a row: by rows, and over a plain list. */
    const gathers = byRows || grid.every((r) => r.length === 1);
    const rounds: PValue[][] = !byRows ? grid : (grid.length > 1 && grid[0].length > 1 ? grid.map((r) => r.map((x) => [x])) : grid.flat()).map((x) => [x]);
    const chosen = new Map<string, number>();
    const out: Value[][] = [];
    let i = 0;
    let stopped: StopReason = 'done';
    for (const row of rounds) {
      const outRow: Value[] = [];
      for (const item of row) {
        if (now() > deadline) {
          stopped = 'time';
          outRow.push({ error: '#N/A' });
          continue;
        }
        i++;
        inner.vals.set(`${f.id}:cur:item`, item);
        inner.vals.set(`${f.id}:cur:index`, i);
        runScope(f.id, inner, chosen);
        const r = inputOf(f, 'next:resultado', inner);
        inner.vals.set(`${f.id}:next:resultado`, r);
        record(t, inner, chosen);
        if (gathers && isMatrix(r) && r.length && (r.length === 1 || r.every((x) => x.length === 1))) outRow.push(...r.flat());
        else outRow.push(isMatrix(r) ? (r.length === 1 && r[0].length === 1 ? r[0][0] : { error: '#VALUE!' }) : r);
      }
      out.push(outRow);
    }
    // (rows of different lengths don't make a table)
    if (gathers) out.forEach((r, j) => r.length !== out[0].length && out.splice(j, 1, [{ error: '#VALUE!' }]));
    keepLast(inner, chosen);
    t.reason = stopped;
    t.message = REASON_TEXT[stopped];
    t.steps = i;
    result.frames.set(f.id, t);
    env.vals.set(`${f.id}:out:resultado`, out.length === 1 && out[0].length === 1 ? out[0][0] : out);
  }

  const chosen = new Map<string, number>();
  runScope('', root, chosen);
  for (const [k, v] of root.vals) result.values.set(k, v);
  for (const [k, v] of chosen) result.chosen.set(k, v);
  result.outputs = a.outputs.map((n) => ({ name: n.name, value: root.get(`${n.id}:in`) ?? { error: '#N/A' } }));
  return result;
}

export type { Analysis };
