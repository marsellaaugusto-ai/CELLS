import type { Node } from '../equations/parse';
import type { Block } from './blocks';
import type { Piece } from './pieces';

// Recognizes what a copied formula approximates, to show it as the math it stands for:
//
//   T = (four neighbours)/4              → ∇²T = 0            (Laplace, 5-point stencil)
//   T = (two neighbours)/2               → d²T/dx² = 0
//   (Y_{i+1} − Y_i)/h                    → dY/dx               (forward; backward and central too)
//   (Y_{i+1} − 2Y_i + Y_{i−1})/h²        → d²Y/dx²
//   (Y_{i+1} − Y_i)/(X_{i+1} − X_i)      → dY/dX
//   S_i = S_{i−1} + Δt·F                 → dS/dt = F           (explicit Euler)
//   S_i = S_{i−1} + (Y_i+Y_{i−1})/2·(X_i−X_{i−1}) → S = ∫ Y dX (trapezoids)
//   S_i = S_{i−1} + G                    → S_i = Σ_{k≤i} G_k   (running sum)
//
// It only answers when the shape matches exactly (coefficients included). Anything else is
// left alone: the notation then stays at the level of names, never a guess.

export type PatternKind =
  | 'laplace-2d'
  | 'laplace-1d'
  | 'derivative'
  | 'second-derivative'
  | 'derivative-of'
  | 'euler'
  | 'integral'
  | 'running-sum';

/** How the recognized equation is written: the notation provides these. */
export interface MathWriter {
  /** A sub-formula at the level of names, with the index letters given (i and j by default). */
  node(n: Node, letters?: { i?: string; j?: string }): string;
  /** A variable's bare name (T, not T_{i,j}), lighting up all its cells on hover. */
  variable(p: Piece): string;
  /** A variable with its index, as in the formula. */
  term(p: Piece, letters?: { i?: string; j?: string }): string;
}

export interface Interpretation {
  kind: PatternKind;
  /** Short name of the method: "Laplace, diferencias finitas de 5 puntos". */
  title: string;
  /** One or two sentences on what was recognized and what it assumes. */
  detail: string;
  /** The equation it approximates, in LaTeX. */
  tex(w: MathWriter): string;
}

// ── Reading a formula as a linear combination of indexed values ──

interface Term { piece: Piece; coef: number }
interface Lin { terms: Map<string, Term>; c: number }

const termKey = (p: Piece) => `${p.name.varId}|${p.di}|${p.dj}`;
const isIndexed = (p: Piece | undefined) => !!p && (p.di !== null || p.dj !== null);
const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const strip = (n: Node): Node => (n.t === 'par' ? strip(n.a) : n);

function scale(l: Lin, k: number): Lin {
  const terms = new Map<string, Term>();
  for (const [key, t] of l.terms) terms.set(key, { piece: t.piece, coef: t.coef * k });
  return { terms, c: l.c * k };
}

function add(a: Lin, b: Lin, sign: 1 | -1): Lin {
  const terms = new Map(a.terms);
  for (const [key, t] of b.terms) {
    const coef = (terms.get(key)?.coef ?? 0) + sign * t.coef;
    if (close(coef, 0)) terms.delete(key);
    else terms.set(key, { piece: t.piece, coef });
  }
  return { terms, c: a.c + sign * b.c };
}

/** The formula as Σ coef·value + c, when it is one (only numbers multiply or divide values). */
function linear(n: Node, pieces: Map<Node, Piece>): Lin | null {
  switch (n.t) {
    case 'num': return { terms: new Map(), c: n.v };
    case 'par': return linear(n.a, pieces);
    case 'neg': {
      const a = linear(n.a, pieces);
      return a && scale(a, -1);
    }
    case 'ref': {
      const p = pieces.get(n);
      return isIndexed(p) ? { terms: new Map([[termKey(p!), { piece: p!, coef: 1 }]]), c: 0 } : null;
    }
    case 'op': {
      const a = linear(n.a, pieces), b = linear(n.b, pieces);
      if (!a || !b) return null;
      if (n.o === '+') return add(a, b, 1);
      if (n.o === '-') return add(a, b, -1);
      if (n.o === '*') return !a.terms.size ? scale(b, a.c) : !b.terms.size ? scale(a, b.c) : null;
      if (n.o === '/') return !b.terms.size && b.c !== 0 ? scale(a, 1 / b.c) : null;
      return null;
    }
  }
  return null;
}

/** A sub-formula that doesn't change from one cell of the block to the next (a step, a constant). */
function isFixed(n: Node, pieces: Map<Node, Piece>): boolean {
  switch (n.t) {
    case 'num': case 'name': return true;
    case 'ref': return !isIndexed(pieces.get(n));
    case 'par': case 'neg': return isFixed(n.a, pieces);
    case 'op': return isFixed(n.a, pieces) && isFixed(n.b, pieces);
    case 'fn': return n.args.every((a) => isFixed(a, pieces));
  }
  return false;
}

/** The terms of a sum, with their signs: a + b − c → [+a, +b, −c]. */
function summands(n: Node, sign = 1): { node: Node; sign: number }[] {
  const s = strip(n);
  if (s.t === 'op' && (s.o === '+' || s.o === '-')) return [...summands(s.a, sign), ...summands(s.b, s.o === '-' ? -sign : sign)];
  if (s.t === 'neg') return summands(s.a, -sign);
  return [{ node: s, sign }];
}

/** The factors of a product, numbers gathered in one coefficient: (a·b)/2 → [a, b] × 0.5. */
function factors(n: Node): { nodes: Node[]; k: number } {
  const s = strip(n);
  if (s.t === 'num') return { nodes: [], k: s.v };
  if (s.t === 'neg') {
    const a = factors(s.a);
    return { nodes: a.nodes, k: -a.k };
  }
  if (s.t === 'op' && s.o === '*') {
    const a = factors(s.a), b = factors(s.b);
    return { nodes: [...a.nodes, ...b.nodes], k: a.k * b.k };
  }
  if (s.t === 'op' && s.o === '/' && strip(s.b).t === 'num') {
    const a = factors(s.a);
    return { nodes: a.nodes, k: a.k / (strip(s.b) as { v: number }).v };
  }
  return { nodes: [s], k: 1 };
}

/** The step in a denominator: h, 2·h, h², h·h, POTENCIA(h;2). */
function stepOf(d: Node, pieces: Map<Node, Piece>): { h: Node; k: number; power: 1 | 2 } | null {
  if (!isFixed(d, pieces)) return null;
  const { nodes, k } = factors(d);
  if (nodes.length === 0) return { h: d, k: 1, power: 1 }; // a plain number: /0.1
  if (nodes.length === 2 && JSON.stringify(nodes[0]) === JSON.stringify(nodes[1])) return { h: nodes[0], k, power: 2 };
  if (nodes.length !== 1) return null;
  const only = nodes[0];
  if (only.t === 'op' && only.o === '^' && strip(only.b).t === 'num' && (strip(only.b) as { v: number }).v === 2) return { h: strip(only.a), k, power: 2 };
  if (only.t === 'fn' && only.f === 'POWER' && only.args[1] && strip(only.args[1]).t === 'num' && (strip(only.args[1]) as { v: number }).v === 2) return { h: strip(only.args[0]), k, power: 2 };
  return { h: only, k, power: 1 };
}

/** Offsets of a combination along one axis, all of one variable: {+1: 1, 0: −1}. */
function along(l: Lin): { varId: string; axis: 'i' | 'j'; at: Map<number, number>; sample: Piece } | null {
  const ts = [...l.terms.values()];
  if (!ts.length || !close(l.c, 0)) return null;
  const varId = ts[0].piece.name.varId;
  if (!ts.every((t) => t.piece.name.varId === varId)) return null;
  const movesI = ts.some((t) => t.piece.di !== 0 && t.piece.di !== null);
  const movesJ = ts.some((t) => t.piece.dj !== 0 && t.piece.dj !== null);
  if (movesI === movesJ) return null; // along exactly one axis
  const axis = movesI ? 'i' : 'j';
  const at = new Map<number, number>();
  for (const t of ts) at.set((axis === 'i' ? t.piece.di : t.piece.dj) ?? 0, t.coef);
  return { varId, axis, at, sample: ts[0].piece };
}

const same = (at: Map<number, number>, want: [number, number][]) =>
  at.size === want.length && want.every(([o, c]) => at.has(o) && close(at.get(o)!, c));

/** The kind of difference: forward (+1, 0), backward (0, −1) or central (+1, −1). */
function difference(at: Map<number, number>): { kind: 'adelante' | 'atrás' | 'centrada'; width: number } | null {
  if (same(at, [[1, 1], [0, -1]])) return { kind: 'adelante', width: 1 };
  if (same(at, [[0, 1], [-1, -1]])) return { kind: 'atrás', width: 1 };
  if (same(at, [[1, 1], [-1, -1]])) return { kind: 'centrada', width: 2 };
  return null;
}

/** The variable a step stands for: Δx → x, dt → t, delta_t → t; otherwise the default. */
export function stepVariable(symbol: string | undefined, fallback: string): string {
  const m = symbol ? /^(?:Δ|δ|delta_?|d)\{?([A-Za-zα-ω])\}?$/i.exec(symbol.trim()) : null;
  return m ? m[1] : fallback;
}

/** What the copied formula of a block approximates, or null if it isn't a known pattern. */
export function recognize(tree: Node, self: Piece, pieces: Map<Node, Piece>, block: Block | null): Interpretation | null {
  if (!block) return null;
  const rhs = strip(tree);
  const field = block.alongRows && block.alongCols;
  const d = field ? '\\partial' : 'd';
  const axisName = (axis: 'i' | 'j') => (field ? (axis === 'j' ? 'x' : 'y') : 'x');
  const stepName = (h: Node, fallback: string) => {
    const p = h.t === 'ref' ? pieces.get(h) : undefined;
    return stepVariable(p?.name.status === 'address' ? undefined : p?.name.symbol, fallback);
  };

  // 1. The value is the mean of its neighbours: Laplace.
  const all = linear(rhs, pieces);
  if (all && close(all.c, 0) && [...all.terms.values()].every((t) => t.piece.name.varId === self.name.varId)) {
    const offs = [...all.terms.values()].map((t) => ({ di: t.piece.di ?? 0, dj: t.piece.dj ?? 0, coef: t.coef }));
    const is = (want: [number, number][], coef: number) =>
      offs.length === want.length && want.every(([di, dj]) => offs.some((o) => o.di === di && o.dj === dj && close(o.coef, coef)));
    if (field && is([[0, 1], [0, -1], [1, 0], [-1, 0]], 0.25))
      return {
        kind: 'laplace-2d',
        title: 'Ecuación de Laplace · diferencias finitas de 5 puntos',
        detail: 'Cada valor es el promedio de sus 4 vecinos. Es la forma discreta de ∇²T = 0 con el mismo paso en x (columnas) y en y (filas): conducción de calor en estado estacionario, potencial, flujo ideal.',
        tex: (w) => {
          const T = w.variable(self);
          return `\\nabla^2 ${T} = \\frac{\\partial^2 ${T}}{\\partial x^2} + \\frac{\\partial^2 ${T}}{\\partial y^2} \\approx 0`;
        },
      };
    const axis = block.alongRows ? 'i' : 'j';
    const pair: [number, number][] = axis === 'i' ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
    if (!field && is(pair, 0.5))
      return {
        kind: 'laplace-1d',
        title: 'Diferencias finitas de 3 puntos',
        detail: 'Cada valor es el promedio de sus 2 vecinos: la forma discreta de d²T/dx² = 0 con paso constante (por ejemplo, conducción en una barra sin fuentes de calor).',
        tex: (w) => `\\frac{d^2 ${w.variable(self)}}{d x^2} \\approx 0`,
      };
  }

  // 2. A difference over a step: a derivative.
  if (rhs.t === 'op' && rhs.o === '/') {
    const top = linear(rhs.a, pieces);
    const line = top && along(top);
    if (line) {
      const V = line.sample;
      const step = stepOf(rhs.b, pieces);
      const diff = difference(line.at);
      if (step && diff && step.power === 1 && close(step.k, diff.width)) {
        const x = stepName(step.h, axisName(line.axis));
        return {
          kind: 'derivative',
          title: `Derivada · diferencia ${diff.kind}`,
          detail: `Diferencia ${diff.kind} sobre un paso fijo: aproxima la derivada con un error del orden de ${diff.kind === 'centrada' ? 'h²' : 'h'}.`,
          tex: (w) => `${w.term(self)} \\approx \\frac{${d} ${w.variable(V)}}{${d} ${x}}`,
        };
      }
      if (step && step.power === 2 && close(step.k, 1) && same(line.at, [[1, 1], [0, -2], [-1, 1]])) {
        const x = stepName(step.h, axisName(line.axis));
        return {
          kind: 'second-derivative',
          title: 'Segunda derivada · diferencia centrada',
          detail: 'Diferencia centrada de 3 puntos sobre el paso al cuadrado: aproxima la segunda derivada con un error del orden de h².',
          tex: (w) => `${w.term(self)} \\approx \\frac{${d}^2 ${w.variable(V)}}{${d} ${x}^2}`,
        };
      }
      // Over the difference of another column: dY/dX.
      const bottom = linear(rhs.b, pieces);
      const xLine = bottom && along(bottom);
      if (diff && xLine && xLine.varId !== line.varId && xLine.axis === line.axis && same(xLine.at, [...line.at.entries()])) {
        const X = xLine.sample;
        return {
          kind: 'derivative-of',
          title: `Derivada · cociente de diferencias (${diff.kind})`,
          detail: 'El cambio de una variable sobre el cambio de otra, entre filas vecinas: aproxima la derivada de una respecto de la otra.',
          tex: (w) => `${w.term(self)} \\approx \\frac{${d} ${w.variable(V)}}{${d} ${w.variable(X)}}`,
        };
      }
    }
  }

  // 3. The previous value plus something: Euler, an integral or a running sum.
  const axis: 'i' | 'j' | null = block.alongRows && !block.alongCols ? 'i' : block.alongCols && !block.alongRows ? 'j' : null;
  if (!axis) return null;
  const parts = summands(rhs);
  const prevAt = parts.findIndex(({ node, sign }) => {
    const p = node.t === 'ref' ? pieces.get(node) : undefined;
    return sign > 0 && !!p && p.name.varId === self.name.varId && (axis === 'i' ? p.di === -1 && p.dj === null : p.dj === -1 && p.di === null);
  });
  if (prevAt < 0 || parts.length < 2) return null;
  const rest = parts.filter((_, k) => k !== prevAt);
  const S = self;
  if (rest.length === 1 && rest[0].sign > 0) {
    const { nodes, k } = factors(rest[0].node);
    // (Y_i + Y_{i−1})/2 · (X_i − X_{i−1}), or Y · (X_i − X_{i−1}): the area under Y.
    if (nodes.length === 2) {
      const lin = nodes.map((n) => linear(n, pieces));
      const dxAt = lin.findIndex((l) => {
        const a = l && along(l);
        return !!a && a.axis === axis && same(a.at, [[0, 1], [-1, -1]]);
      });
      if (dxAt >= 0) {
        const X = along(lin[dxAt]!)!.sample;
        const y = lin[1 - dxAt] ? along(scale(lin[1 - dxAt]!, k)) : null;
        const trapezoid = y && same(y.at, [[0, 0.5], [-1, 0.5]]);
        const rectangle = y && close(k, 1) && y.at.size === 1 && (y.at.has(0) || y.at.has(-1)) && close([...y.at.values()][0], 1);
        if (y && (trapezoid || rectangle))
          return {
            kind: 'integral',
            title: trapezoid ? 'Integral · regla de los trapecios' : 'Integral · suma de rectángulos',
            detail: trapezoid
              ? 'Cada fila suma el área de un trapecio bajo la curva: el resultado acumulado es la integral, con un error del orden de h².'
              : 'Cada fila suma el área de un rectángulo bajo la curva: el resultado acumulado es la integral, con un error del orden de h.',
            tex: (w) => `${w.variable(S)} \\approx \\int ${w.variable(y.sample)} \\, d${w.variable(X)}`,
          };
      }
    }
    // Δt · F: explicit Euler.
    const fixedAt = nodes.findIndex((n) => isFixed(n, pieces) && n.t !== 'num');
    if (nodes.length === 2 && fixedAt >= 0 && !isFixed(nodes[1 - fixedAt], pieces)) {
      const t = stepName(nodes[fixedAt], 't');
      const F = nodes[1 - fixedAt];
      return {
        kind: 'euler',
        title: 'Ecuación diferencial · paso de Euler explícito',
        detail: `Cada valor es el anterior más el paso Δ${t} por la tasa de cambio: integra la ecuación diferencial hacia adelante. El error crece con el tamaño del paso.`,
        tex: (w) => `\\frac{d ${w.variable(S)}}{d ${t}} \\approx ${k === 1 ? '' : `${String(k).replace('.', '{,}')} \\cdot `}${w.node(F)}`,
      };
    }
  }
  return {
    kind: 'running-sum',
    title: 'Suma acumulada',
    detail: 'Cada valor es el anterior más un término: el resultado es la suma de todos los términos hasta esa fila, desde el valor inicial.',
    tex: (w) => {
      const letters = axis === 'i' ? { i: 'k' } : { j: 'k' };
      const g = rest.map(({ node, sign }, n) => `${sign < 0 ? '-' : n ? '+' : ''}${w.node(node, letters)}`).join(' ');
      const first = w.term(S, axis === 'i' ? { i: '0' } : { j: '0' });
      return `${w.term(S)} = ${first} + \\sum_{k \\le ${axis}} \\left(${g}\\right)`;
    },
  };
}
