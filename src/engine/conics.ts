// Conics given by their 3×3 matrix M: [x y 1]·M·[x y 1]ᵀ = 0. Their type comes from the
// invariants Δ = det M and δ = det of the 2×2 quadratic part; the centre, the turn of the axes,
// the semi-axes and the reduced equation follow. Used by the canvas and by the sheet's
// TIPO.CONICA, CENTRO.CONICA and CONICA.REDUCIDA.

export type ConicKind =
  | 'ellipse' | 'circle' | 'imaginary' | 'point'
  | 'hyperbola' | 'crossing-lines'
  | 'parabola' | 'parallel-lines' | 'double-line' | 'no-points' | 'none';

export const CONIC_NAMES: Record<ConicKind, string> = {
  ellipse: 'Elipse',
  circle: 'Circunferencia',
  imaginary: 'Elipse imaginaria (ningún punto real)',
  point: 'Un punto (elipse degenerada)',
  hyperbola: 'Hipérbola',
  'crossing-lines': 'Dos rectas que se cortan (hipérbola degenerada)',
  parabola: 'Parábola',
  'parallel-lines': 'Dos rectas paralelas',
  'double-line': 'Una recta doble',
  'no-points': 'Rectas paralelas imaginarias (ningún punto real)',
  none: 'No es una cónica (la parte cuadrática es cero)',
};

export interface ConicInfo {
  kind: ConicKind;
  /** det M (Δ): zero for degenerate conics. */
  det: number;
  /** det of the 2×2 quadratic part (δ): its sign is the conic's genus. */
  det2: number;
  trace2: number;
  center?: { x: number; y: number };
  /** Angle of the first principal axis with the x axis, in degrees. */
  angle: number;
  /** Eigenvalues of the quadratic part (λ₁, λ₂). */
  lambdas: [number, number];
  /** Semi-axes of an ellipse or hyperbola, when it has them. */
  semiAxes?: [number, number];
  /** The reduced equation, e.g. "2x'² + 8y'² − 8 = 0". */
  canonical: string;
}

const near0 = (v: number, scale: number) => Math.abs(v) <= 1e-9 * Math.max(1, scale);

function signed(v: number, first: boolean) {
  const t = Math.abs(+v.toPrecision(6)).toString().replace('.', ',');
  return first ? (v < 0 ? `−${t}` : t) : v < 0 ? ` − ${t}` : ` + ${t}`;
}

/** Type, centre, axes and reduced equation of the conic [x y 1]·M·[x y 1]ᵀ = 0. */
export function conicInfo(m: number[][]): ConicInfo {
  const s = (i: number, j: number) => (m[i][j] + m[j][i]) / 2;
  const [a, b, c, d, e, f] = [s(0, 0), s(0, 1), s(1, 1), s(0, 2), s(1, 2), s(2, 2)];
  const scale = Math.max(...[a, b, c, d, e, f].map(Math.abs));
  const det2 = a * c - b * b;
  const det = a * (c * f - e * e) - b * (b * f - e * d) + d * (b * e - c * d);
  const trace2 = a + c;
  const disc = Math.sqrt(((a - c) / 2) ** 2 + b * b);
  const lambdas: [number, number] = [trace2 / 2 + disc, trace2 / 2 - disc];
  const angle = (Math.atan2(2 * b, a - c) / 2) * (180 / Math.PI);
  const D = near0(det, scale ** 3) ? 0 : det;
  const g = near0(det2, scale ** 2) ? 0 : det2;
  const base = { det, det2, trace2, angle, lambdas };

  if (near0(a, scale) && near0(b, scale) && near0(c, scale)) return { ...base, kind: 'none', canonical: '—' };

  if (g !== 0) {
    // Centre: where the gradient vanishes. Moving the origin there leaves λ₁x'² + λ₂y'² + Δ/δ = 0.
    const clean = (v: number) => (Math.abs(v) < 1e-12 * Math.max(1, scale) ? 0 : v);
    const center = { x: clean((b * e - c * d) / det2), y: clean((b * d - a * e) / det2) };
    const k = det / det2;
    const canonical = `${signed(lambdas[0], true)}x'²${signed(lambdas[1], false)}y'²${near0(k, scale) ? '' : signed(k, false)} = 0`;
    const semi = (l: number) => Math.sqrt(Math.abs(k / l));
    if (g > 0) {
      const kind: ConicKind = D === 0 ? 'point' : D * trace2 > 0 ? 'imaginary' : near0(lambdas[0] - lambdas[1], scale) ? 'circle' : 'ellipse';
      return { ...base, kind, center, canonical, semiAxes: kind === 'ellipse' || kind === 'circle' ? [semi(lambdas[0]), semi(lambdas[1])] : undefined };
    }
    return { ...base, kind: D === 0 ? 'crossing-lines' : 'hyperbola', center, canonical, semiAxes: D === 0 ? undefined : [semi(lambdas[0]), semi(lambdas[1])] };
  }
  // δ = 0: a parabola, or a pair of parallel lines.
  const l = Math.abs(lambdas[0]) > Math.abs(lambdas[1]) ? lambdas[0] : lambdas[1];
  if (D !== 0) {
    // λ y'² + 2p x' = 0 with p = ±√(−Δ/λ).
    const p = Math.sqrt(Math.abs(-det / l));
    return { ...base, kind: 'parabola', canonical: `${signed(l, true)}y'²${signed(2 * p, false)}x' = 0` };
  }
  // Degenerate with δ = 0: the lines are real, double or imaginary by the sign of a 2×2 minor.
  const minor = near0(a, scale) ? c * f - e * e : a * f - d * d;
  const kind: ConicKind = near0(minor, scale ** 2) ? 'double-line' : minor < 0 ? 'parallel-lines' : 'no-points';
  return { ...base, kind, canonical: '—' };
}
