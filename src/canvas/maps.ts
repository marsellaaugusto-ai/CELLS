// Maps of the plane: a point (u, v) goes to (x, y). Three ways to give one:
//   • w = f(z), with z = u + i·v (z², e^z, 1/z, Joukowski…);
//   • coordinates x(u, v), y(u, v) (polar, parabolic, elliptic, bipolar…);
//   • a matrix of the sheet: 2×2 (linear) or 3×3 (affine or projective, in homogeneous coordinates).
// The canvas draws the image of the (u, v) grid; this module reads what the map does there:
// how it stretches and turns each little square (its Jacobian), whether it keeps right angles,
// and where a point of the plane comes from (the inverse, by Newton's method).

export type MapMode = 'complex' | 'coords' | 'matrix';

/** The (u, v) grid: from, to and step on each axis, as expressions ("0", "2*pi", "pi/6"). */
export interface MapGrid {
  u0: string;
  u1: string;
  du: string;
  v0: string;
  v1: string;
  dv: string;
}

export type Pt = [number, number];
export type PlaneFn = (u: number, v: number) => Pt;

export interface MapPreset {
  id: string;
  label: string;
  mode: MapMode;
  expr?: string;
  expr2?: string;
  grid: MapGrid;
  /** One line about it, for the side panel. */
  about: string;
}

// Written with a decimal comma, as everything else on screen (the canvas reads both).
const dec = (x: string) => x.replace(/(\d)\.(\d)/g, '$1,$2');
const g = (u0: string, u1: string, du: string, v0: string, v1: string, dv: string): MapGrid => ({ u0: dec(u0), u1: dec(u1), du: dec(du), v0: dec(v0), v1: dec(v1), dv: dec(dv) });

export const MAP_PRESETS: MapPreset[] = [
  { id: 'square', label: 'w = z²', mode: 'complex', expr: 'z^2', grid: g('-4', '4', '1', '-4', '4', '1'), about: 'Eleva al cuadrado: duplica los ángulos y eleva al cuadrado los módulos. Los enteros de Gauss a+bi van a (a²−b²) + 2ab·i, y |z²| = a² + b²: así salen las ternas pitagóricas.' },
  { id: 'exp', label: 'w = e^z', mode: 'complex', expr: 'e^z', grid: g('-2', '2', '0.5', '-pi', 'pi', 'pi/8'), about: 'Las rectas verticales van a circunferencias y las horizontales a rayos desde 0: e^(a+bi) = e^a·(cos b + i·sen b).' },
  { id: 'inverse', label: 'w = 1/z', mode: 'complex', expr: '1/z', grid: g('-3', '3', '0.5', '-3', '3', '0.5'), about: 'La inversión: las rectas pasan a circunferencias por el origen; lo que está cerca de 0 se va lejos.' },
  { id: 'joukowski', label: 'w = z + 1/z (Joukowski)', mode: 'complex', expr: 'z + 1/z', grid: g('-3', '3', '0.25', '-3', '3', '0.25'), about: 'La transformación de Joukowski: la circunferencia |z| = 1 se aplasta en el segmento [−2, 2]; se usa para perfiles de alas.' },
  { id: 'polar', label: 'Coordenadas polares', mode: 'coords', expr: 'u cos(v)', expr2: 'u sen(v)', grid: g('0', '5', '0.5', '0', '2*pi', 'pi/12'), about: 'x = r·cos θ, y = r·sen θ (u = r, v = θ): circunferencias y rayos, ortogonales entre sí.' },
  { id: 'parabolic', label: 'Coordenadas parabólicas', mode: 'coords', expr: 'u v', expr2: '(v^2 - u^2)/2', grid: g('0', '3', '0.25', '-3', '3', '0.25'), about: 'x = u·v, y = (v² − u²)/2: dos familias de parábolas con el mismo foco que se cortan en ángulo recto. Es z²/2 con z = v + iu.' },
  { id: 'elliptic', label: 'Coordenadas elípticas', mode: 'coords', expr: 'cosh(u) cos(v)', expr2: 'senh(u) sen(v)', grid: g('0', '2', '0.2', '0', '2*pi', 'pi/12'), about: 'x = cosh u·cos v, y = senh u·sen v: elipses e hipérbolas con los mismos focos (±1; 0).' },
  { id: 'bipolar', label: 'Coordenadas bipolares', mode: 'coords', expr: 'senh(v)/(cosh(v) - cos(u))', expr2: 'sen(u)/(cosh(v) - cos(u))', grid: g('pi/12', '23*pi/12', 'pi/12', '-2', '2', '0.25'), about: 'Dos familias de circunferencias alrededor de los focos (±1; 0), ortogonales entre sí.' },
  { id: 'matrix', label: 'Matriz de la hoja', mode: 'matrix', grid: g('-5', '5', '1', '-5', '5', '1'), about: 'Una matriz 2×2 es lineal; una 3×3 actúa en coordenadas homogéneas [x y 1]: traslaciones (afín) o perspectivas (proyectiva).' },
  { id: 'own-complex', label: 'Propia: w = f(z)', mode: 'complex', expr: 'z^3', grid: g('-2', '2', '0.25', '-2', '2', '0.25'), about: 'Escribí f(z) con z, i, números, funciones (e^z, sen, ln, raiz, conj) y celdas.' },
  { id: 'own-coords', label: 'Propia: x(u, v), y(u, v)', mode: 'coords', expr: 'u + v/2', expr2: 'v', grid: g('-4', '4', '1', '-4', '4', '1'), about: 'Escribí x e y en función de u y v (también con celdas como A1).' },
];

export const presetOf = (id: string | undefined) => MAP_PRESETS.find((p) => p.id === id);

// ---- the map from a matrix ------------------------------------------------------------------

/** 2×2: (u, v) ↦ A·(u, v). 3×3: [x y w]ᵀ = M·[u v 1]ᵀ, and the point is (x/w, y/w). */
export function matrixMap(m: number[][]): PlaneFn {
  if (m.length === 2) {
    const [[a, b], [c, d]] = m;
    return (u, v) => [a * u + b * v, c * u + d * v];
  }
  const [[a, b, c], [d, e, f], [p, q, r]] = m;
  return (u, v) => {
    const w = p * u + q * v + r;
    return Math.abs(w) < 1e-12 ? [NaN, NaN] : [(a * u + b * v + c) / w, (d * u + e * v + f) / w];
  };
}

export function matrixKind(m: number[][]): string {
  if (m.length === 2) return 'lineal';
  const [, , [p, q, r]] = m;
  return p === 0 && q === 0 && r !== 0 ? 'afín (lineal más una traslación)' : 'proyectiva (una perspectiva: las rectas siguen rectas, las paralelas pueden cortarse)';
}

// ---- the grid -------------------------------------------------------------------------------

export interface GridValues {
  u0: number;
  u1: number;
  du: number;
  v0: number;
  v1: number;
  dv: number;
}

/** The values along one axis of the grid, at most `max` (the step grows if needed). */
export function steps(a: number, b: number, d: number, max = 81): number[] {
  if (![a, b, d].every(Number.isFinite) || b < a) return [];
  let step = Math.abs(d) || (b - a) / 10 || 1;
  if ((b - a) / step + 1 > max) step = (b - a) / (max - 1);
  const out: number[] = [];
  for (let k = 0; a + k * step <= b + step * 1e-9; k++) out.push(+(a + k * step).toPrecision(12));
  return out;
}

/** The image of each grid line, sampled: lines of constant u (v runs) and of constant v (u runs). */
export function gridLines(F: PlaneFn, g: GridValues, samples = 160): { u: Pt[][]; v: Pt[][] } {
  const us = steps(g.u0, g.u1, g.du), vs = steps(g.v0, g.v1, g.dv);
  const line = (fixed: number, a: number, b: number, along: 'u' | 'v') =>
    Array.from({ length: samples + 1 }, (_, i) => {
      const s = a + ((b - a) * i) / samples;
      return along === 'v' ? F(fixed, s) : F(s, fixed);
    });
  return { u: us.map((u) => line(u, g.v0, g.v1, 'v')), v: vs.map((v) => line(v, g.u0, g.u1, 'u')) };
}

/** The grid's nodes (u, v) with their images. */
export function gridNodes(F: PlaneFn, g: GridValues, max = 900): { src: Pt; img: Pt }[] {
  const us = steps(g.u0, g.u1, g.du), vs = steps(g.v0, g.v1, g.dv);
  if (us.length * vs.length > max) return [];
  return us.flatMap((u) => vs.map((v) => ({ src: [u, v] as Pt, img: F(u, v) })));
}

// ---- what the map does near a point -----------------------------------------------------------

export interface Local {
  /** Jacobian [[∂x/∂u, ∂x/∂v], [∂y/∂u, ∂y/∂v]]: how a little square around (u, v) is carried. */
  J: [[number, number], [number, number]];
  /** det J: how much areas grow there (negative: the orientation flips). */
  det: number;
  /** Scale factors h_u = |∂r/∂u|, h_v = |∂r/∂v| (Lamé coefficients). */
  hu: number;
  hv: number;
  /** The angle, in degrees, between the images of the u and v directions. */
  angle: number;
}

export function local(F: PlaneFn, u: number, v: number): Local | null {
  const h = 1e-6 * Math.max(1, Math.abs(u), Math.abs(v));
  const [a1, a2] = F(u + h, v), [b1, b2] = F(u - h, v), [c1, c2] = F(u, v + h), [d1, d2] = F(u, v - h);
  const xu = (a1 - b1) / (2 * h), yu = (a2 - b2) / (2 * h), xv = (c1 - d1) / (2 * h), yv = (c2 - d2) / (2 * h);
  if (![xu, yu, xv, yv].every(Number.isFinite)) return null;
  const hu = Math.hypot(xu, yu), hv = Math.hypot(xv, yv);
  const cos = hu && hv ? (xu * xv + yu * yv) / (hu * hv) : NaN;
  return { J: [[xu, xv], [yu, yv]], det: xu * yv - xv * yu, hu, hv, angle: (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI };
}

export interface MapCharacter {
  /** The u and v curves always cross at right angles (an orthogonal coordinate system). */
  orthogonal: boolean;
  /** …and stretch the same both ways: angles and small shapes are kept (holomorphic, f′ ≠ 0). */
  conformal: boolean;
  /** Like conformal, but flipping the orientation (as conj z does). */
  antiConformal: boolean;
  /** The largest departure from a right angle seen, in degrees. */
  worstAngle: number;
  /** Grid nodes where det J ≈ 0: the map folds or pinches there (f′(z) = 0, the pole of polar coordinates). */
  critical: Pt[];
  /** The range of det J seen: one value when the map stretches areas evenly (linear maps). */
  detRange: [number, number];
}

/** What kind of map it is, judged on a sample of the grid. */
export function character(F: PlaneFn, g: GridValues, n = 17): MapCharacter {
  const us = steps(g.u0, g.u1, (g.u1 - g.u0) / (n - 1), n), vs = steps(g.v0, g.v1, (g.v1 - g.v0) / (n - 1), n);
  let worst = 0, conformal = true, anti = true, seen = 0;
  let dmin = Infinity, dmax = -Infinity;
  const critical: Pt[] = [];
  const scale: number[] = [];
  const locals: { p: Pt; l: Local }[] = [];
  for (const u of us)
    for (const v of vs) {
      const l = local(F, u, v);
      if (!l) continue;
      locals.push({ p: [u, v], l });
      scale.push(Math.max(l.hu, l.hv));
    }
  const typical = scale.sort((a, b) => a - b)[Math.floor(scale.length / 2)] ?? 1;
  for (const { p, l } of locals) {
    dmin = Math.min(dmin, l.det);
    dmax = Math.max(dmax, l.det);
    // Where it pinches, angles mean nothing: those points are listed, not judged.
    if (Math.max(l.hu, l.hv) < 1e-6 * typical || Math.min(l.hu, l.hv) < 1e-6 * typical || Math.abs(l.det) < 1e-9 * typical * typical) {
      if (critical.length < 12) critical.push(p);
      continue;
    }
    seen++;
    worst = Math.max(worst, Math.abs(90 - l.angle));
    const same = Math.abs(l.hu - l.hv) <= 1e-4 * Math.max(l.hu, l.hv);
    const right = Math.abs(90 - l.angle) < 0.01;
    if (!(same && right && l.det > 0)) conformal = false;
    if (!(same && right && l.det < 0)) anti = false;
  }
  return {
    orthogonal: seen > 0 && worst < 0.01,
    conformal: seen > 0 && conformal,
    antiConformal: seen > 0 && anti,
    worstAngle: worst,
    critical,
    detRange: [dmin, dmax],
  };
}

// ---- where a point comes from ------------------------------------------------------------

/**
 * A (u, v) that the map sends to (x, y), by Newton's method started from the grid nodes whose
 * images fall nearest. Prefers a solution inside the grid (a map like z² has two: ±z).
 */
export function preimage(F: PlaneFn, x: number, y: number, g: GridValues): Pt | null {
  const nodes = gridNodes(F, { ...g, du: (g.u1 - g.u0) / 24, dv: (g.v1 - g.v0) / 24 }, 2000)
    .filter((n) => n.img.every(Number.isFinite))
    .sort((a, b) => Math.hypot(a.img[0] - x, a.img[1] - y) - Math.hypot(b.img[0] - x, b.img[1] - y));
  const tol = 1e-9 * Math.max(1, Math.hypot(x, y));
  const inside = ([u, v]: Pt) => u >= g.u0 - 1e-9 && u <= g.u1 + 1e-9 && v >= g.v0 - 1e-9 && v <= g.v1 + 1e-9;
  let fallback: Pt | null = null;
  for (const seed of nodes.slice(0, 10)) {
    let [u, v] = seed.src;
    for (let i = 0; i < 60; i++) {
      const [fx, fy] = F(u, v);
      const ex = fx - x, ey = fy - y;
      if (Math.hypot(ex, ey) < tol) break;
      const l = local(F, u, v);
      if (!l || Math.abs(l.det) < 1e-14) break;
      const [[a, b], [c, d]] = l.J;
      // Solve J·δ = e, then step back by δ (damped when it would overshoot).
      let du = (d * ex - b * ey) / l.det, dv = (-c * ex + a * ey) / l.det;
      const big = Math.hypot(du, dv), room = Math.max(1, Math.hypot(u, v));
      if (big > room) {
        du *= room / big;
        dv *= room / big;
      }
      u -= du;
      v -= dv;
    }
    const [fx, fy] = F(u, v);
    if (Math.hypot(fx - x, fy - y) < 1e-7 * Math.max(1, Math.hypot(x, y))) {
      const p: Pt = [Math.abs(u) < 1e-12 ? 0 : u, Math.abs(v) < 1e-12 ? 0 : v];
      if (inside(p)) return p;
      fallback ??= p;
    }
  }
  return fallback;
}

/** Whole numbers a, b, c with a² + b² = c² (c > 0), read from the legs of a right triangle. */
export function pythagorean(x: number, y: number): [number, number, number] | null {
  const a = Math.abs(x), b = Math.abs(y);
  const int = (v: number) => Math.abs(v - Math.round(v)) < 1e-9;
  if (!int(a) || !int(b) || a === 0 || b === 0) return null;
  const c = Math.hypot(a, b);
  return int(c) ? [Math.round(a), Math.round(b), Math.round(c)] : null;
}
