// The hydrogen atom: Schrödinger's equation solved exactly. ψₙₗₘ(r, θ, φ) = Rₙₗ(r) · Yₗₘ(θ, φ), in
// atomic units (lengths in Bohr radii a₀ ≈ 0.529 Å). The angular part is the REAL spherical
// harmonic (the p_x, p_y, d_xy… of chemistry books): m > 0 takes cos(mφ), m < 0 takes sin(|m|φ).
// Used by the sheet (H.RADIAL, H.PSI, H.ENERGIA) and by the 3D views and canvases (psi, ylm, radial).

/** Rydberg energy in eV: Eₙ = −13.6 eV / n². */
export const RYDBERG_EV = 13.605693;

const factorial = (n: number) => {
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
};

/** Quantum numbers that go together: n ≥ 1, 0 ≤ l < n, |m| ≤ l (all whole). */
export function validQuantum(n: number, l: number, m = 0): boolean {
  return [n, l, m].every(Number.isInteger) && n >= 1 && l >= 0 && l < n && Math.abs(m) <= l;
}

/** Generalized Laguerre polynomial L_k^(a)(x), by its three-term recurrence. */
export function laguerre(k: number, a: number, x: number): number {
  if (k === 0) return 1;
  let prev = 1,
    cur = 1 + a - x;
  for (let i = 1; i < k; i++) {
    const next = ((2 * i + 1 + a - x) * cur - (i + a) * prev) / (i + 1);
    prev = cur;
    cur = next;
  }
  return cur;
}

/** Associated Legendre function P_l^m(x), m ≥ 0, without the (−1)^m phase. */
export function legendre(l: number, m: number, x: number): number {
  // P_m^m, then up in l.
  let pmm = 1;
  const s = Math.sqrt(Math.max(0, 1 - x * x));
  for (let i = 1; i <= m; i++) pmm *= (2 * i - 1) * s;
  if (l === m) return pmm;
  let pm1 = x * (2 * m + 1) * pmm;
  if (l === m + 1) return pm1;
  let pl = 0;
  for (let ll = m + 2; ll <= l; ll++) {
    pl = (x * (2 * ll - 1) * pm1 - (ll + m - 1) * pmm) / (ll - m);
    pmm = pm1;
    pm1 = pl;
  }
  return pl;
}

/** The radial part Rₙₗ(r), normalized so that ∫ R² r² dr = 1. */
export function radialH(n: number, l: number, r: number): number {
  if (!validQuantum(n, l) || r < 0) return NaN;
  const rho = (2 * r) / n;
  const norm = Math.sqrt((2 / n) ** 3 * (factorial(n - l - 1) / (2 * n * factorial(n + l))));
  return norm * Math.exp(-rho / 2) * rho ** l * laguerre(n - l - 1, 2 * l + 1, rho);
}

/** The real spherical harmonic Yₗₘ(θ, φ): θ from the z axis, φ around it. */
export function realYlm(l: number, m: number, theta: number, phi: number): number {
  if (!validQuantum(l + 1, l, m)) return NaN;
  const am = Math.abs(m);
  const norm = Math.sqrt(((2 * l + 1) / (4 * Math.PI)) * (factorial(l - am) / factorial(l + am)));
  const p = legendre(l, am, Math.cos(theta));
  if (m === 0) return norm * p;
  return Math.SQRT2 * norm * p * (m > 0 ? Math.cos(am * phi) : Math.sin(am * phi));
}

/** ψₙₗₘ at the point (x, y, z), in Bohr radii. |ψ|² is the probability density. */
export function psiH(n: number, l: number, m: number, x: number, y: number, z: number): number {
  if (!validQuantum(n, l, m)) return NaN;
  const r = Math.hypot(x, y, z);
  const theta = r === 0 ? 0 : Math.acos(z / r);
  return radialH(n, l, r) * realYlm(l, m, theta, Math.atan2(y, x));
}

/** The energy of level n in eV. */
export const energyH = (n: number) => (Number.isInteger(n) && n >= 1 ? -RYDBERG_EV / (n * n) : NaN);
