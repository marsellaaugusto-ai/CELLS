// What a 2×2 matrix does to the plane, in words a linear algebra course uses: it rotates,
// reflects, shears, stretches along its eigenvectors, or flattens the plane onto a line.

export interface Transform2 {
  det: number;
  trace: number;
  /** Real eigenvalues with a unit eigenvector each (one vector for a repeated, defective one). */
  eigen: { value: number; vector: [number, number] }[];
  /** Complex eigenvalues a ± bi, when there are no real ones. */
  complex?: { re: number; im: number };
  /** The kind of map, in one sentence. */
  what: string;
}

const deg = (r: number) => (r * 180) / Math.PI;
const round = (v: number) => +v.toPrecision(5);
const txt = (v: number) => String(round(v)).replace('.', ',').replace('-', '−');

/** A unit vector of the null space of the 2×2 matrix [[p, q], [r, s]] (assumed singular). */
function kernel(p: number, q: number, r: number, s: number): [number, number] {
  const [x, y] = Math.hypot(p, q) >= Math.hypot(r, s) ? [-q, p] : [-s, r];
  const n = Math.hypot(x, y);
  if (!n) return [1, 0];
  // Pointing right (or up), so the same direction always reads the same.
  const sign = x < -1e-12 || (Math.abs(x) <= 1e-12 && y < 0) ? -1 : 1;
  return [(sign * x) / n || 0, (sign * y) / n || 0];
}

export function transform2(m: number[][]): Transform2 {
  const [[a, b], [c, d]] = m;
  const scale = Math.max(1, ...[a, b, c, d].map(Math.abs));
  const tol = 1e-9 * scale;
  const det = a * d - b * c, trace = a + d;
  const disc = trace * trace - 4 * det;
  const eigen: Transform2['eigen'] = [];
  let complex: Transform2['complex'];
  if (disc < -tol * scale) complex = { re: trace / 2, im: Math.sqrt(-disc) / 2 };
  else {
    const r = Math.sqrt(Math.max(0, disc));
    const values = r <= tol ? [trace / 2] : [(trace + r) / 2, (trace - r) / 2];
    for (const l of values) {
      const p = a - l, s = d - l;
      // A scalar matrix (λI): every direction is an eigenvector; show the two axes.
      if (Math.abs(p) <= tol && Math.abs(b) <= tol && Math.abs(c) <= tol && Math.abs(s) <= tol) {
        eigen.push({ value: l, vector: [1, 0] }, { value: l, vector: [0, 1] });
      } else eigen.push({ value: l, vector: kernel(p, b, c, s) });
    }
  }

  let what: string;
  const orthogonal = Math.abs(a * a + c * c - 1) <= 1e-9 && Math.abs(b * b + d * d - 1) <= 1e-9 && Math.abs(a * b + c * d) <= 1e-9;
  if (Math.abs(det) <= tol * scale) what = Math.max(...[a, b, c, d].map(Math.abs)) <= tol ? 'Manda todo el plano al origen.' : 'Aplasta el plano sobre una recta: no es invertible (det = 0).';
  else if (orthogonal && det > 0) {
    const t = deg(Math.atan2(c, a));
    what = Math.abs(t) < 1e-9 ? 'Es la identidad: no mueve nada.' : `Rotación de ${txt(t)}° alrededor del origen (conserva largos y ángulos).`;
  } else if (orthogonal) what = `Reflexión respecto de la recta que forma ${txt(deg(Math.atan2(c, a)) / 2)}° con el eje x.`;
  else if (Math.abs(b) <= tol && Math.abs(c) <= tol) what = Math.abs(a - d) <= tol ? `Homotecia: agranda todo ${txt(a)} veces.` : `Escala: multiplica x por ${txt(a)} e y por ${txt(d)}.`;
  else if (complex) what = `Gira ${txt(deg(Math.atan2(complex.im, complex.re)))}° y escala por ${txt(Math.hypot(complex.re, complex.im))} (autovalores complejos: ninguna dirección queda fija).`;
  else if (eigen.length === 1) what = Math.abs(eigen[0].value - 1) <= tol ? 'Cizalla (corte): desliza el plano en la dirección de su autovector.' : `Escala por ${txt(eigen[0].value)} y cizalla: tiene una sola dirección fija.`;
  else if (Math.abs(b - c) <= tol) what = 'Estira según dos direcciones perpendiculares (sus autovectores; es simétrica).';
  else what = 'Estira según sus dos autovectores, que no son perpendiculares.';
  if (det < -tol * scale && !orthogonal) what += ' Además invierte la orientación (det < 0).';
  return { det, trace, eigen, complex, what };
}

/** σ_min of a 2×2 matrix: how much it can shrink a vector (0 when it is singular). */
export function smallestStretch(m: number[][]): number {
  const [[a, b], [c, d]] = m;
  const s = a * a + b * b + c * c + d * d, det = a * d - b * c;
  return Math.sqrt(Math.max(0, (s - Math.sqrt(Math.max(0, s * s - 4 * det * det))) / 2));
}
