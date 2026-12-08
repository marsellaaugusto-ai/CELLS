// A linear algebra layer made ready to draw (the tools of linalgTools.ts): a projection with
// Gram–Schmidt, a least squares fit, the SVD of a 2×2 matrix as three moves, and the iterates
// xₖ = Aᵏ·x₀. The vector space tools (combinations, bases, kernel…) are in spaceLayers.ts. The math is the sheet's own (engine/decompositions.ts, engine/vectors.ts), so the
// canvas and the functions of the sheet always agree.

import type { Value } from '../model/types';
import { complexLabel } from '../engine/complex';
import { polyFit, svd } from '../engine/decompositions';
import { eigenvalueList, eigenvectors, LinalgError, type Matrix } from '../engine/linalg';
import { orbit, steadyState } from '../engine/vectors';
import { readMatrix } from './analysis';
import { boxOf, empty, err, polyText, pt, type CalcDraw, type CalcFact, type CalcReady } from './calcDraw';
import { CALC_TOOLS } from './calcTools';
import { constant } from './expr';
import { show } from './format';
import { LINALG_TOOLS, type LinalgKind } from './linalgTools';
import { prepareSpace } from './spaceLayers';
import type { Pt } from './maps';
import type { Layer } from './types';

type Cell = (ref: string) => number;
type Result = CalcReady | { error: string };

export const isLinalg = (kind: string): kind is LinalgKind => kind in LINALG_TOOLS;

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const sub = (k: number) => String(k).replace(/\d/g, (d) => SUB[+d]);
const vecText = (v: number[]) => `(${v.map(show).join('; ')})`;
const unitCircle = (n = 120): Pt[] => Array.from({ length: n + 1 }, (_, i) => [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)]);

/** Prepares a linear algebra layer; numbers may be expressions or cells, matrices are ranges. */
export function prepareLinalg(layer: Layer & { kind: LinalgKind }, cell: Cell, values: Record<string, Value>): Result {
  const tool = CALC_TOOLS[layer.kind];
  const raw = (key: string) => (layer.params?.[key] ?? tool.params.find((p) => p.key === key)!.def).trim();
  const param = (key: string) => {
    const def = tool.params.find((p) => p.key === key)!.def;
    return constant(raw(key), constant(def, 0), cell);
  };
  /** A range parameter as a matrix of numbers, or the message that says what is missing. */
  const range = (key: string, what: string): Matrix | string => {
    const src = raw(key).toUpperCase().replace(/\$/g, '');
    if (!src) return `Elegí ${what}.`;
    const m = readMatrix(values, src);
    if (!m) return `«${raw(key)}» no es un rango: escribí algo como B3:C4.`;
    if (!m.flat().every(Number.isFinite)) return `Hay celdas sin número en ${src}.`;
    return m;
  };
  const ready: Ready = (draw, facts, box, stretch) => ({ kind: 'calc', layer, tool: layer.kind, draw, facts, box, ...(stretch ? { stretch } : {}) });
  try {
    switch (layer.kind) {
      case 'projection':
        return projection([param('ux'), param('uy')], [param('vx'), param('vy')], ready);
      case 'leastSquares': {
        const m = range('data', 'los puntos: un rango de dos columnas, x e y');
        return typeof m === 'string' ? { error: m } : leastSquaresFit(m, Math.round(param('n')), ready);
      }
      case 'svd': {
        const m = range('A', 'la matriz A: un rango de 2×2');
        if (typeof m === 'string') return { error: m };
        if (m.length !== 2 || m[0].length !== 2) return { error: `La matriz tiene que ser de 2×2 (${raw('A')} es de ${m.length}×${m[0].length}).` };
        return svdMoves(m, Math.max(0, Math.min(3, param('t'))), ready);
      }
      case 'dynamics': {
        const a = range('A', 'la matriz A: un rango cuadrado');
        if (typeof a === 'string') return { error: a };
        const x = range('x', 'el vector inicial x₀: una fila o una columna');
        if (typeof x === 'string') return { error: x };
        const x0 = x.length === 1 ? x[0] : x.map((r) => r[0]);
        if (a.length !== a[0].length) return { error: `A tiene que ser cuadrada (${raw('A')} es de ${a.length}×${a[0].length}).` };
        if (x0.length !== a.length || (x.length > 1 && x[0].length > 1)) return { error: `x₀ tiene que tener ${a.length} números, uno por fila de A.` };
        return dynamics(a, x0, Math.max(0, Math.min(500, Math.round(param('k')))), ready);
      }
      default:
        return prepareSpace(layer.kind, { param, matrix: range, raw }, ready);
    }
  } catch (e) {
    if (e instanceof LinalgError) return { error: e.message };
    throw e;
  }
}

type Ready = (draw: CalcDraw, facts: CalcFact[], box: [number, number, number, number], stretch?: boolean) => CalcReady;

/** u and v: their dot product and angle, u projected on v, and what is left (Gram–Schmidt's second vector). */
function projection(u: number[], v: number[], ready: Ready): Result {
  const vv = v[0] ** 2 + v[1] ** 2;
  if (vv === 0) return { error: 'v no puede ser el vector nulo: no hay sobre qué proyectar.' };
  const uv = u[0] * v[0] + u[1] * v[1];
  const nu = Math.hypot(u[0], u[1]), nv = Math.sqrt(vv);
  const k = uv / vv;
  const p: Pt = [k * v[0], k * v[1]];
  const w: Pt = [u[0] - p[0], u[1] - p[1]];
  const nw = Math.hypot(w[0], w[1]);
  const det = u[0] * v[1] - u[1] * v[0];
  const draw = empty();
  // The parallelogram of u and v (its area is |u × v|), the line spanned by v, and the right angle.
  draw.fills.push([[0, 0], [u[0], u[1]], [u[0] + v[0], u[1] + v[1]], [v[0], v[1]]]);
  draw.lines.push({ a: v[1], b: -v[0], c: 0, dash: true });
  draw.paths.push({ pts: [p, [u[0], u[1]]], dash: true });
  if (nw > 1e-9 && Math.hypot(...p) > 1e-9) {
    const s = 0.12 * Math.min(nv, nw, Math.hypot(...p)) / 1;
    const a: Pt = [(-p[0] / Math.hypot(...p)) * s, (-p[1] / Math.hypot(...p)) * s];
    const b: Pt = [(w[0] / nw) * s, (w[1] / nw) * s];
    draw.paths.push({ pts: [[p[0] + a[0], p[1] + a[1]], [p[0] + a[0] + b[0], p[1] + a[1] + b[1]], [p[0] + b[0], p[1] + b[1]]] });
  }
  draw.arrows = [
    { from: [0, 0], to: [u[0], u[1]], label: 'u' },
    { from: [0, 0], to: [v[0], v[1]], label: 'v' },
    { from: [0, 0], to: p, label: 'proyᵥ u', alt: true },
    { from: [0, 0], to: w, label: 'u − proyᵥ u', alt: true },
  ];
  const theta = nu > 0 ? Math.acos(Math.max(-1, Math.min(1, uv / (nu * nv)))) : NaN;
  const facts: CalcFact[] = [
    { label: 'Producto escalar u·v = u₁v₁ + u₂v₂', value: show(uv) },
    { label: 'Normas', value: `|u| = ${show(nu)} · |v| = ${show(nv)}` },
    { label: 'Ángulo θ, con cos θ = u·v / (|u|·|v|)', value: Number.isFinite(theta) ? `${show(theta)} rad = ${show((theta * 180) / Math.PI)}°${Math.abs(uv) < 1e-12 ? ' (u ⟂ v)' : ''}` : 'u es nulo: no tiene dirección' },
    { label: 'proyᵥ u = (u·v / v·v)·v', value: `${show(k)}·v = ${pt(p[0], p[1])}` },
    { label: 'u − proyᵥ u, perpendicular a v', value: `${pt(w[0], w[1])} · su producto con v: ${err(w[0] * v[0] + w[1] * v[1])}` },
    {
      label: 'Gram–Schmidt de (v, u)',
      value: nw > 1e-9 ? `q₁ = v/|v| = ${pt(v[0] / nv, v[1] / nv)} · q₂ = (u − proyᵥ u)/|…| = ${pt(w[0] / nw, w[1] / nw)}` : 'u es múltiplo de v: no aporta una segunda dirección',
    },
    { label: 'Área del paralelogramo |u × v| = |u₁v₂ − u₂v₁|', value: show(Math.abs(det)) },
  ];
  return ready(draw, facts, boxOf([[0, 0], [u[0], u[1]], [v[0], v[1]], [u[0] + v[0], u[1] + v[1]]]));
}

/** The least squares polynomial of a degree through the points, with each residual drawn. */
function leastSquaresFit(m: Matrix, degree: number, ready: Ready): Result {
  const pts: Pt[] = m.length === 2 && m[0].length > 2 ? m[0].map((x, i) => [x, m[1][i]]) : m[0].length === 2 ? m.map((r) => [r[0], r[1]]) : [];
  if (!pts.length) return { error: 'Los puntos van en dos columnas (x, y) o en dos filas.' };
  if (pts.length < 2) return { error: 'Hacen falta al menos dos puntos.' };
  const n = Math.max(0, Math.min(degree, 8, pts.length - 1));
  const c = polyFit(pts.map((p) => p[0]), pts.map((p) => p[1]), n);
  const P = (x: number) => c.reduce((s, ck, k) => s + ck * x ** k, 0);
  const draw = empty();
  draw.approx = P;
  const residuals = pts.map(([x, y]) => y - P(x));
  pts.forEach(([x, y]) => {
    draw.paths.push({ pts: [[x, y], [x, P(x)]], dash: true });
    draw.dots.push({ p: [x, y] });
  });
  const mean = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const ssr = residuals.reduce((s, r) => s + r * r, 0);
  const sst = pts.reduce((s, p) => s + (p[1] - mean) ** 2, 0);
  const facts: CalcFact[] = [
    { label: `Polinomio de grado ${n}${n < degree ? ` (con ${pts.length} puntos, el grado llega hasta ${pts.length - 1})` : ''}`, value: `y = ${polyText(c, 0)}` },
    { label: 'Suma de los residuos al cuadrado ‖y − A·c‖²', value: err(ssr) },
    { label: 'R² = 1 − ‖residuos‖² / Σ(y − ȳ)²', value: sst > 0 ? show(1 - ssr / sst) : '—' },
    { label: 'Cómo se calcula', value: `A tiene las columnas 1, x${n > 1 ? `, …, x${'⁰¹²³⁴⁵⁶⁷⁸'[n]}` : ''}; c resuelve las ecuaciones normales AᵀA·c = Aᵀy` },
  ];
  if (n === pts.length - 1 && pts.length > 2) facts.push({ label: 'Ojo', value: 'con tantos coeficientes como puntos, el polinomio pasa por todos: interpola, y entre los puntos puede oscilar.' });
  return ready(draw, facts, boxOf(pts));
}

const rot = (a: number): Matrix => [[Math.cos(a), -Math.sin(a)], [Math.sin(a), Math.cos(a)]];
const mul = (a: Matrix, b: Matrix): Matrix => a.map((r) => [r[0] * b[0][0] + r[1] * b[1][0], r[0] * b[0][1] + r[1] * b[1][1]]);
const apply = (m: Matrix, p: Pt): Pt => [m[0][0] * p[0] + m[0][1] * p[1], m[1][0] * p[0] + m[1][1] * p[1]];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/**
 * A = U·Σ·Vᵀ as three moves of the unit circle: Vᵀ turns it (v₁, v₂ land on the axes), Σ stretches
 * the axes by σ₁ and σ₂, U turns the ellipse into place. t goes 0 → 3 through them.
 * U and V are taken as rotations; a reflection, when A has one (det A < 0), goes into Σ as −σ₂.
 */
function svdMoves(a: Matrix, t: number, ready: Ready): Result {
  const { U, s, V } = svd(a);
  const u = U.map((r) => [...r]), v = V.map((r) => [...r]);
  const det = (m: Matrix) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
  if (det(v) < 0) for (const m of [u, v]) for (const r of m) r[1] = -r[1];
  let s2 = s[1];
  if (det(u) < 0) {
    for (const r of u) r[1] = -r[1];
    s2 = -s2;
  }
  const phi = Math.atan2(v[1][0], v[0][0]), psi = Math.atan2(u[1][0], u[0][0]);
  const t1 = clamp01(t), t2 = clamp01(t - 1), t3 = clamp01(t - 2);
  const stretch: Matrix = [[1 + (s[0] - 1) * t2, 0], [0, 1 + (s2 - 1) * t2]];
  const M = mul(mul(rot(psi * t3), stretch), rot(-phi * t1));
  const v1: Pt = [v[0][0], v[1][0]], v2: Pt = [v[0][1], v[1][1]];
  const draw = empty();
  const circle = unitCircle();
  draw.paths.push({ pts: circle, dash: true });
  // Where it ends: A·(unit circle), faint, so the moves have a destination.
  draw.paths.push({ pts: circle.map((p) => apply(a, p)), dash: true });
  draw.curve = { fx: (q) => apply(M, [Math.cos(q), Math.sin(q)])[0], fy: (q) => apply(M, [Math.cos(q), Math.sin(q)])[1], t0: 0, t1: 2 * Math.PI };
  const end = t >= 3 - 1e-9;
  draw.arrows = [
    { from: [0, 0], to: apply(M, v1), label: t === 0 ? 'v₁' : end ? 'σ₁u₁' : undefined },
    { from: [0, 0], to: apply(M, v2), label: t === 0 ? 'v₂' : end ? 'σ₂u₂' : undefined, alt: true },
  ];
  // A marked point of the circle, to see it turn (and flip, when det A < 0).
  draw.dots.push({ p: apply(M, [Math.cos(0.6), Math.sin(0.6)]), hollow: true });
  const stage = t === 0 ? 'el círculo unidad, con v₁ y v₂' : t <= 1 ? 'Vᵀ lo gira: v₁ y v₂ van a los ejes' : t <= 2 ? 'Σ estira los ejes por σ₁ y σ₂' : 'U lo gira a su lugar: es A·(círculo)';
  const facts: CalcFact[] = [
    { label: 'Valores singulares', value: `σ₁ = ${show(s[0])} · σ₂ = ${show(s[1])}` },
    { label: `Paso ${show(t)} de 3`, value: stage },
    { label: 'v₁, v₂ (columnas de V): las direcciones que A estira más y menos', value: `${pt(...v1)} · ${pt(...v2)}` },
    { label: 'u₁, u₂ (columnas de U): adónde van', value: `${pt(u[0][0], u[1][0])} · ${pt(u[0][1], u[1][1])}` },
    { label: '|det A| = σ₁·σ₂ (cuánto cambia el área)', value: `${show(Math.abs(det(a)))}${det(a) < 0 ? ' (det A < 0: A da vuelta el plano, y Σ lo muestra con −σ₂)' : ''}` },
    { label: 'Número de condición σ₁/σ₂', value: s[1] > 0 ? show(s[0] / s[1]) : 'infinito: A aplasta el plano en una recta (no es invertible)' },
  ];
  const r = Math.max(1, s[0]) * 1.1;
  return ready(draw, facts, [-r, r, -r, r]);
}

/** xₖ = Aᵏ·x₀: in the plane when x has two components, otherwise each component against k. */
function dynamics(a: Matrix, x0: number[], k: number, ready: Ready): Result {
  const xs = orbit(a, x0, k);
  const n = a.length;
  const draw = empty();
  const last = xs[k];
  const facts: CalcFact[] = [{ label: `x${sub(k)} = A${k === 1 ? '' : String(k).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d])}·x₀`, value: vecText(last) }];
  const lambdas = eigenvalueList(a);
  facts.push({ label: 'Autovalores de A', value: lambdas.map((z) => complexLabel(z)).join(' · ') });
  const dominant = lambdas.reduce((b, z) => (Math.hypot(z.re, z.im) > Math.hypot(b.re, b.im) ? z : b), lambdas[0]);
  let box: [number, number, number, number];
  const series = n !== 2;
  if (!series) {
    const pts = xs.map((x) => [x[0], x[1]] as Pt);
    draw.paths.push({ pts });
    pts.forEach((p, i) => draw.dots.push({ p, hollow: i > 0 && i < k, label: i === 0 ? 'x₀' : i === k ? `x${sub(k)}` : undefined }));
    // The eigenvector lines: the directions A only stretches.
    try {
      const ev = eigenvectors(a);
      ev.vectors[0].forEach((_, j) => draw.lines.push({ a: ev.vectors[1][j], b: -ev.vectors[0][j], c: 0, dash: true }));
    } catch {
      // No real eigenvectors (a rotation): the orbit turns around the origin.
    }
    box = boxOf([...pts, [0, 0]]);
  } else {
    // One polyline per component, against k, with its name at the end.
    for (let i = 0; i < n; i++) {
      const pts = xs.map((x, j) => [j, x[i]] as Pt);
      draw.paths.push({ pts });
      draw.dots.push({ p: pts[k], label: `x${sub(i + 1)}` });
    }
    box = boxOf([...xs.flatMap((x, j) => x.map((v) => [j, v] as Pt)), [0, 0]]);
  }
  if (k >= 1) {
    const total = (x: number[]) => x.reduce((s, v) => s + v, 0);
    const prev = xs[k - 1];
    const ratio = total(prev) !== 0 ? total(last) / total(prev) : NaN;
    if (Number.isFinite(ratio)) facts.push({ label: `Crecimiento de la suma: Σx${sub(k)} / Σx${sub(k - 1)}`, value: `${show(ratio)}${dominant.im === 0 ? ` (tiende al autovalor dominante, ${show(dominant.re)})` : ''}` });
    if (total(last) !== 0) facts.push({ label: 'Proporciones de xₖ (cada componente / la suma)', value: vecText(last.map((v) => v / total(last))) });
  }
  const markov = a.every((r) => r.every((v) => v >= 0)) && a[0].every((_, j) => Math.abs(a.reduce((s, r) => s + r[j], 0) - 1) < 1e-9);
  if (markov) {
    try {
      facts.push({ label: 'A es de Markov (columnas que suman 1): estado estacionario', value: vecText(steadyState(a)) });
    } catch {
      // Several steady states: the chain has more than one closed class.
    }
  }
  return ready(draw, facts, box, series);
}
