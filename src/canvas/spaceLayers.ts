// Vector spaces on the canvas: a linear combination over the grid of its two vectors, the
// coordinates of a point in another basis, the kernel and image of a matrix, the plane moved from
// I to A little by little, the hunt for eigenvectors, and Gram–Schmidt step by step. The numbers
// come from the sheet's own linear algebra (engine/linalg.ts), drawn with calcDraw's pieces.

import { complexLabel } from '../engine/complex';
import { eigenvalueList, eigenvectors, nullSpace, rank, rref, type Matrix } from '../engine/linalg';
import { boxOf, empty, err, pt, type CalcDraw, type CalcFact, type CalcReady } from './calcDraw';
import { show } from './format';
import type { SpaceKind } from './linalgTools';
import type { Pt } from './maps';

type Result = CalcReady | { error: string };
type Ready = (draw: CalcDraw, facts: CalcFact[], box: [number, number, number, number]) => CalcReady;

/** What a space tool reads: its numbers, and its matrix (or the message that says what is missing). */
export interface SpaceInput {
  param(key: string): number;
  matrix(key: string, what: string): Matrix | string;
  raw(key: string): string;
}

const EPS = 1e-9;
const add = (p: Pt, q: Pt): Pt => [p[0] + q[0], p[1] + q[1]];
const scale = (k: number, p: Pt): Pt => [k * p[0], k * p[1]];
const apply = (m: Matrix, p: Pt): Pt => [m[0][0] * p[0] + m[0][1] * p[1], m[1][0] * p[0] + m[1][1] * p[1]];
const det2 = (m: Matrix) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
const len = (p: Pt) => Math.hypot(p[0], p[1]);
const vec = (v: number[]) => `(${v.map(show).join('; ')})`;
/** A matrix as written in a course: [a b; c d]. */
const matText = (m: Matrix) => `[${m.map((r) => r.map(show).join('  ')).join('; ')}]`;

/**
 * The grid of a basis: the lines k·q + s·p and k·p + s·q for k = −n…n, with a point at each
 * whole s (the canvas breaks a line where two points are far apart on screen).
 */
function grid(p: Pt, q: Pt, n = 5): Pt[][] {
  const out: Pt[][] = [];
  const along = (base: Pt, d: Pt) => Array.from({ length: 2 * n + 1 }, (_, i) => add(base, scale(i - n, d)));
  for (let k = -n; k <= n; k++) {
    out.push(along(scale(k, q), p));
    out.push(along(scale(k, p), q));
  }
  return out;
}

/** The plane's grid (lines x = k and y = k) carried by a matrix. */
const movedGrid = (m: Matrix, n = 5) => grid(apply(m, [1, 0]), apply(m, [0, 1]), n);

/** The line through 0 along d, as a·x + b·y = 0 for calcDraw. */
const lineAlong = (d: Pt, dash = true) => ({ a: d[1], b: -d[0], c: 0, dash });

/** What two vectors of the plane span: the plane, a line, or only 0. */
function spanText(u: Pt, v: Pt): string {
  if (Math.abs(u[0] * v[1] - u[1] * v[0]) > EPS) return 'todo ℝ²: u y v son linealmente independientes, son una base';
  const d = len(u) > EPS ? u : v;
  if (len(d) < EPS) return 'solo {0}: los dos vectores son nulos';
  return `solo la recta que pasa por 0 en la dirección ${pt(d[0], d[1])}: u y v son dependientes`;
}

export function prepareSpace(kind: SpaceKind, input: SpaceInput, ready: Ready): Result {
  switch (kind) {
    case 'combination':
      return combination(input, ready);
    case 'changeBasis':
      return changeBasis(input, ready);
    case 'gramSchmidt':
      return gramSchmidtSteps(input, ready);
    case 'kernel':
    case 'morph':
    case 'eigen': {
      const m = input.matrix('A', kind === 'kernel' ? 'la matriz A: un rango' : 'la matriz A: un rango de 2×2');
      if (typeof m === 'string') return { error: m };
      if (kind === 'kernel') return kernelImage(m, [input.param('x1'), input.param('x2')], ready);
      if (m.length !== 2 || m[0].length !== 2) return { error: `La matriz tiene que ser de 2×2 (${input.raw('A')} es de ${m.length}×${m[0].length}).` };
      return kind === 'morph' ? morph(m, Math.max(0, Math.min(1, input.param('t'))), ready) : eigenHunt(m, input.param('theta'), ready);
    }
  }
}

/** w = a·u + b·v, walked along the grid that u and v make. */
function combination(input: SpaceInput, ready: Ready): Result {
  const u: Pt = [input.param('ux'), input.param('uy')], v: Pt = [input.param('vx'), input.param('vy')];
  const a = input.param('a'), b = input.param('b');
  const au = scale(a, u), w = add(au, scale(b, v));
  const independent = Math.abs(u[0] * v[1] - u[1] * v[0]) > EPS;
  const draw = empty();
  if (independent) draw.mesh = grid(u, v);
  else if (len(u) > EPS || len(v) > EPS) draw.lines.push(lineAlong(len(u) > EPS ? u : v, false));
  const bv = scale(b, v);
  // The parallelogram of a·u and b·v, whose far corner is w.
  draw.paths.push({ pts: [au, w, bv], dash: true });
  draw.arrows = [
    { from: [0, 0], to: au, label: 'a·u', alt: true },
    { from: [0, 0], to: bv, label: 'b·v', alt: true },
    { from: [0, 0], to: u, label: 'u' },
    { from: [0, 0], to: v, label: 'v' },
    { from: [0, 0], to: w, label: 'w = a·u + b·v' },
  ];
  const facts: CalcFact[] = [
    { label: 'w = a·u + b·v', value: `${show(a)}·${pt(u[0], u[1])} + ${show(b)}·${pt(v[0], v[1])} = ${pt(w[0], w[1])}` },
    { label: 'det [u v] = u₁v₂ − u₂v₁', value: show(u[0] * v[1] - u[1] * v[0]) },
    { label: 'El subespacio generado ⟨u, v⟩', value: spanText(u, v) },
  ];
  if (independent) facts.push({ label: 'Coordenadas de w en la base (u, v)', value: `(${show(a)}; ${show(b)}): cada punto de la cuadrícula es una combinación con a y b enteros` });
  else facts.push({ label: 'Con vectores dependientes', value: 'w nunca sale de la recta: hay infinitas maneras de escribir cada punto de ella' });
  return ready(draw, facts, boxOf([[0, 0], u, v, w, au, bv]));
}

/** The coordinates of p in the basis b₁, b₂: solve c₁·b₁ + c₂·b₂ = p, that is P·c = p. */
function changeBasis(input: SpaceInput, ready: Ready): Result {
  const b1: Pt = [input.param('b1x'), input.param('b1y')], b2: Pt = [input.param('b2x'), input.param('b2y')];
  const p: Pt = [input.param('px'), input.param('py')];
  const P: Matrix = [[b1[0], b2[0]], [b1[1], b2[1]]];
  const d = det2(P);
  if (Math.abs(d) < EPS) return { error: 'b₁ y b₂ son dependientes (det P = 0): no son una base, y hay puntos que no se pueden escribir con ellos.' };
  const inv: Matrix = [[P[1][1] / d, -P[0][1] / d], [-P[1][0] / d, P[0][0] / d]];
  const c = apply(inv, p);
  const step = scale(c[0], b1);
  const draw = empty();
  draw.mesh = grid(b1, b2);
  // The usual way to p (along the axes), and the way along the new basis.
  draw.paths.push({ pts: [[0, 0], [p[0], 0], p], dash: true });
  draw.arrows = [
    { from: [0, 0], to: b1, label: 'b₁' },
    { from: [0, 0], to: b2, label: 'b₂' },
    { from: [0, 0], to: step, label: 'c₁·b₁', alt: true },
    { from: step, to: p, label: 'c₂·b₂', alt: true },
  ];
  draw.dots.push({ p, label: 'p' });
  const facts: CalcFact[] = [
    { label: 'P = [b₁ b₂] (las columnas son la base)', value: `${matText(P)} · det P = ${show(d)}` },
    { label: 'Coordenadas en la base canónica', value: pt(p[0], p[1]) },
    { label: '[p]_B = P⁻¹·p: las coordenadas en la base B', value: `(${show(c[0])}; ${show(c[1])})` },
    { label: 'Comprobación c₁·b₁ + c₂·b₂', value: `${show(c[0])}·${pt(b1[0], b1[1])} + ${show(c[1])}·${pt(b2[0], b2[1])} = ${pt(...add(step, scale(c[1], b2)))}` },
    { label: 'P⁻¹ (de la base canónica a B)', value: matText(inv) },
  ];
  if (Math.abs(b1[0] * b2[0] + b1[1] * b2[1]) < EPS) facts.push({ label: 'b₁ ⟂ b₂', value: 'la base es ortogonal: cᵢ = (p·bᵢ)/(bᵢ·bᵢ), sin invertir P' });
  return ready(draw, facts, boxOf([[0, 0], b1, b2, p, step]));
}

/** The kernel (what A sends to 0) and the image (what A reaches), with the rank–nullity theorem. */
function kernelImage(a: Matrix, x: Pt, ready: Ready): Result {
  const m = a.length, n = a[0].length;
  const r = rank(a);
  const ker = nullSpace(a).map((v) => v.map((row) => row[0]));
  const { pivots } = rref(a);
  const image = pivots.map((j) => a.map((row) => row[j]));
  const facts: CalcFact[] = [
    { label: `A es de ${m}×${n}: va de ℝ${n === 2 ? '²' : n === 3 ? '³' : `^${n}`} a ℝ${m === 2 ? '²' : m === 3 ? '³' : `^${m}`}`, value: `rango ${r} · nulidad ${n - r}` },
    { label: 'Teorema de la dimensión: rango + nulidad = n', value: `${r} + ${n - r} = ${n}` },
    { label: 'Base del núcleo Nu(A) (A·x = 0)', value: ker.length ? ker.map(vec).join(' · ') : '{0}: solo el vector nulo; A es inyectiva' },
    { label: 'Base de la imagen Im(A) (columnas pivote de A)', value: image.length ? image.map(vec).join(' · ') : '{0}: A es la matriz nula' },
  ];
  const draw = empty();
  if (m !== 2 || n !== 2) {
    facts.push({ label: 'Dibujo', value: 'se dibuja cuando A es de 2×2; los datos de arriba valen para cualquier tamaño' });
    return ready(draw, facts, [-5, 5, -5, 5]);
  }
  const ax = apply(a, x);
  if (r === 2) draw.mesh = movedGrid(a);
  else if (r === 1) {
    // The image is a line (solid), the kernel another (dashed): points of the kernel go to 0.
    draw.lines.push(lineAlong([image[0][0], image[0][1]], false));
    const k: Pt = [ker[0][0], ker[0][1]];
    draw.lines.push(lineAlong(k));
    for (const t of [-2, -1, 1, 2]) draw.dots.push({ p: scale(t / len(k), k), hollow: true });
    // x and x + (a kernel vector) land on the same point: A only sees x up to its kernel.
    const shifted = add(x, scale(1.5 / len(k), k));
    draw.paths.push({ pts: [x, shifted], dash: true });
    draw.arrows = [{ from: [0, 0], to: shifted, label: 'x + k' }];
    facts.push({ label: 'x y x + k (k del núcleo) van al mismo lugar', value: `A·x = A·(x + k) = ${pt(ax[0], ax[1])}` });
  }
  draw.arrows = [...(draw.arrows ?? []), { from: [0, 0], to: x, label: 'x' }, { from: [0, 0], to: ax, label: 'A·x', alt: true }];
  facts.push({ label: 'A·x', value: pt(ax[0], ax[1]) });
  if (r === 2) facts.push({ label: 'Imagen = ℝ²', value: 'A es invertible: la cuadrícula se mueve pero no se aplasta; el núcleo es {0}' });
  return ready(draw, facts, boxOf([[0, 0], x, ax, [1, 1], [-1, -1]]));
}

/** M(t) = (1 − t)·I + t·A: the plane moving from where it is to where A takes it. */
function morph(a: Matrix, t: number, ready: Ready): Result {
  const M: Matrix = [[1 - t + t * a[0][0], t * a[0][1]], [t * a[1][0], 1 - t + t * a[1][1]]];
  const draw = empty();
  draw.mesh = movedGrid(M);
  const square: Pt[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  draw.fills.push(square.map((p) => apply(M, p)));
  const circle = Array.from({ length: 121 }, (_, i): Pt => [Math.cos((i * Math.PI) / 60), Math.sin((i * Math.PI) / 60)]);
  draw.paths.push({ pts: circle.map((p) => apply(M, p)), dash: true });
  const e1 = apply(M, [1, 0]), e2 = apply(M, [0, 1]);
  const end = t >= 1 - 1e-9;
  draw.arrows = [
    { from: [0, 0], to: e1, label: end ? 'A·e₁' : 'e₁' },
    { from: [0, 0], to: e2, label: end ? 'A·e₂' : 'e₂', alt: true },
  ];
  // det M(t) = 1 + t·tr(B) + t²·det(B), with B = A − I: where it vanishes, the plane goes flat.
  const B: Matrix = [[a[0][0] - 1, a[0][1]], [a[1][0], a[1][1] - 1]];
  const tr = B[0][0] + B[1][1], dB = det2(B);
  const flat = (Math.abs(dB) < EPS ? (Math.abs(tr) < EPS ? [] : [-1 / tr]) : (() => {
    const disc = tr * tr - 4 * dB;
    return disc < 0 ? [] : [(-tr - Math.sqrt(disc)) / (2 * dB), (-tr + Math.sqrt(disc)) / (2 * dB)];
  })()).filter((s) => s > 1e-9 && s <= 1 + 1e-9);
  const facts: CalcFact[] = [
    { label: 'M(t) = (1 − t)·I + t·A', value: `t = ${show(t)}: ${matText(M)}` },
    { label: 'det M(t): cuánto cambia el área del cuadrado', value: `${show(det2(M))}${det2(M) < 0 ? ' (negativo: el plano quedó dado vuelta)' : ''}` },
    { label: 'det A', value: show(det2(a)) },
    { label: 'Las columnas de A', value: `son adónde van e₁ y e₂: ${pt(a[0][0], a[1][0])} y ${pt(a[0][1], a[1][1])}` },
  ];
  if (flat.length) facts.push({ label: 'En el camino, el plano se aplasta en', value: flat.map((s) => `t = ${show(s)}`).join(' y ') + (det2(a) < 0 ? ': para dar vuelta el plano tiene que pasar por det = 0' : '') });
  const reach = [a, M].flatMap((m) => [apply(m, [1, 1]), apply(m, [-1, -1]), apply(m, [1, -1]), apply(m, [-1, 1])]);
  return ready(draw, facts, boxOf([...reach, [1.5, 1.5], [-1.5, -1.5]]));
}

/** x turns around the unit circle; A·x follows. When they are parallel, x is an eigenvector. */
function eigenHunt(a: Matrix, theta: number, ready: Ready): Result {
  const x: Pt = [Math.cos(theta), Math.sin(theta)];
  const ax = apply(a, x);
  const draw = empty();
  const circle = Array.from({ length: 121 }, (_, i): Pt => [Math.cos((i * Math.PI) / 60), Math.sin((i * Math.PI) / 60)]);
  draw.paths.push({ pts: circle, dash: true });
  draw.curve = { fx: (q) => apply(a, [Math.cos(q), Math.sin(q)])[0], fy: (q) => apply(a, [Math.cos(q), Math.sin(q)])[1], t0: 0, t1: 2 * Math.PI };
  draw.arrows = [
    { from: [0, 0], to: x, label: 'x' },
    { from: [0, 0], to: ax, label: 'A·x', alt: true },
  ];
  const lambdas = eigenvalueList(a);
  const facts: CalcFact[] = [{ label: 'Autovalores (raíces de det(A − λI) = 0)', value: lambdas.map((z) => complexLabel(z)).join(' · ') }];
  try {
    const ev = eigenvectors(a);
    ev.values.forEach((lambda, j) => {
      const d: Pt = [ev.vectors[0][j], ev.vectors[1][j]];
      draw.lines.push(lineAlong(d));
      facts.push({ label: `Autovector de λ = ${show(lambda)}`, value: `${pt(d[0], d[1])}: A lo ${Math.abs(lambda) < EPS ? 'manda a 0' : lambda < 0 ? `da vuelta y estira por ${show(Math.abs(lambda))}` : `estira por ${show(lambda)}`}` });
    });
  } catch {
    facts.push({ label: 'Sin autovectores reales', value: 'A gira el plano: A·x nunca es paralelo a x' });
  }
  const cross = x[0] * ax[1] - x[1] * ax[0], dot = x[0] * ax[0] + x[1] * ax[1];
  const angle = Math.atan2(cross, dot);
  const parallel = len(ax) < 1e-6 || Math.abs(Math.sin(angle)) < Math.sin(Math.PI / 180);
  facts.push({ label: 'x = (cos θ; sen θ) y A·x', value: `${pt(x[0], x[1])} → ${pt(ax[0], ax[1])}` });
  facts.push({ label: 'Ángulo de x a A·x', value: `${show((angle * 180) / Math.PI)}°${parallel ? ` · ¡paralelos! x es (casi) un autovector, con A·x ≈ ${show(dot)}·x` : ''}` });
  facts.push({ label: 'La curva', value: 'es A·(círculo unidad): una elipse; los autovectores reales son las rectas punteadas' });
  const r = Math.max(1.2, ...circle.map((p) => len(apply(a, p)))) * 1.1;
  return ready(draw, facts, [-r, r, -r, r]);
}

/** Gram–Schmidt on v₁, v₂, one step at a time. */
function gramSchmidtSteps(input: SpaceInput, ready: Ready): Result {
  const v1: Pt = [input.param('v1x'), input.param('v1y')], v2: Pt = [input.param('v2x'), input.param('v2y')];
  const step = Math.max(0, Math.min(4, Math.round(input.param('step'))));
  if (len(v1) < EPS) return { error: 'v₁ no puede ser el vector nulo: no tiene dirección.' };
  const q1 = scale(1 / len(v1), v1);
  const c = v2[0] * q1[0] + v2[1] * q1[1];
  const proj = scale(c, q1);
  const w = add(v2, scale(-1, proj));
  const nw = len(w);
  const draw = empty();
  const circle = Array.from({ length: 121 }, (_, i): Pt => [Math.cos((i * Math.PI) / 60), Math.sin((i * Math.PI) / 60)]);
  draw.paths.push({ pts: circle, dash: true });
  const arrows: NonNullable<CalcDraw['arrows']> = [
    { from: [0, 0], to: v1, label: 'v₁' },
    { from: [0, 0], to: v2, label: 'v₂' },
  ];
  const facts: CalcFact[] = [];
  const stage = [
    'Paso 0: dos vectores linealmente independientes',
    'Paso 1: q₁ = v₁/|v₁|, el primero normalizado',
    'Paso 2: la proyección de v₂ sobre q₁',
    'Paso 3: w₂ = v₂ − (v₂·q₁)·q₁, perpendicular a q₁',
    'Paso 4: q₂ = w₂/|w₂|: (q₁, q₂) es una base ortonormal',
  ][step];
  facts.push({ label: `Paso ${step} de 4`, value: stage });
  if (step >= 1) {
    arrows.push({ from: [0, 0], to: q1, label: 'q₁', alt: true });
    facts.push({ label: 'q₁ = v₁ / |v₁|', value: `${pt(v1[0], v1[1])} / ${show(len(v1))} = ${pt(q1[0], q1[1])}` });
  }
  if (step >= 2) {
    draw.lines.push(lineAlong(q1));
    draw.paths.push({ pts: [v2, proj], dash: true });
    draw.dots.push({ p: proj, label: '(v₂·q₁)·q₁', hollow: true });
    facts.push({ label: 'v₂·q₁ (cuánto de v₂ va en la dirección de q₁)', value: show(c) });
  }
  if (step >= 3) {
    arrows.push({ from: [0, 0], to: w, label: 'w₂', alt: true });
    draw.paths.push({ pts: [proj, v2], dash: true });
    facts.push({ label: 'w₂ = v₂ − (v₂·q₁)·q₁', value: `${pt(w[0], w[1])} · su producto con q₁: ${err(w[0] * q1[0] + w[1] * q1[1])}` });
  }
  if (step >= 4) {
    if (nw < EPS) facts.push({ label: 'w₂ = 0', value: 'v₂ es múltiplo de v₁: no aporta una dirección nueva (son dependientes)' });
    else {
      const q2 = scale(1 / nw, w);
      arrows.push({ from: [0, 0], to: q2, label: 'q₂', alt: true });
      facts.push({ label: 'q₂ = w₂ / |w₂|', value: pt(q2[0], q2[1]) });
      facts.push({ label: 'Comprobación: q₁·q₂ = 0 y |q₁| = |q₂| = 1', value: `q₁·q₂ = ${err(q1[0] * q2[0] + q1[1] * q2[1])}` });
      facts.push({ label: 'Q = [q₁ q₂] y R = QᵀV (triangular): V = Q·R', value: `R = ${matText([[len(v1), c], [0, nw]])}` });
    }
  }
  draw.arrows = arrows;
  return ready(draw, facts, boxOf([[0, 0], v1, v2, [1, 1], [-1, -1]]));
}
