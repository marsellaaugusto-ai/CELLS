// Random numbers that repeat: every generator starts from a seed, so the same seed gives the same
// numbers (a simulation can be checked and shared). And Latin hypercube sampling, which covers each
// variable's range evenly with few draws.

export { rng } from '../whatif/montecarlo';

export type Gen = 'uniforme' | 'normal' | 'exponencial' | 'lognormal' | 'triangular' | 'entero';
export const GENERATORS: Gen[] = ['uniforme', 'normal', 'exponencial', 'lognormal', 'triangular', 'entero'];

/** What each generator's parameters mean, and their defaults. */
export const GEN_PARAMS: Record<Gen, { names: string[]; defaults: number[] }> = {
  uniforme: { names: ['mínimo', 'máximo'], defaults: [0, 1] },
  normal: { names: ['media', 'desvío'], defaults: [0, 1] },
  exponencial: { names: ['media'], defaults: [1] },
  lognormal: { names: ['μ de ln x', 'σ de ln x'], defaults: [0, 1] },
  triangular: { names: ['mínimo', 'más probable', 'máximo'], defaults: [0, 0.5, 1] },
  entero: { names: ['mínimo', 'máximo'], defaults: [1, 6] },
};

/** What is wrong with the parameters, in words (null when they're fine). */
export function genProblem(gen: Gen, p: number[]): string | null {
  if (p.some((v) => !Number.isFinite(v))) return 'Los parámetros tienen que ser números.';
  switch (gen) {
    case 'uniforme':
    case 'entero':
      return p[0] > p[1] ? 'El mínimo es mayor que el máximo.' : null;
    case 'normal':
    case 'lognormal':
      return p[1] < 0 ? 'El desvío no puede ser negativo.' : null;
    case 'exponencial':
      return p[0] <= 0 ? 'La media de una exponencial tiene que ser positiva.' : null;
    case 'triangular':
      return p[0] > p[2] ? 'El mínimo es mayor que el máximo.' : p[1] < p[0] || p[1] > p[2] ? 'El más probable tiene que estar entre el mínimo y el máximo.' : null;
  }
}

/** One value from a uniform u in [0, 1) (and a second one for the normal's Box–Muller). */
export function fromUniform(gen: Gen, p: number[], u: number, next: () => number): number {
  switch (gen) {
    case 'uniforme':
      return p[0] + (p[1] - p[0]) * u;
    case 'entero':
      return Math.ceil(p[0]) + Math.floor(u * (Math.floor(p[1]) - Math.ceil(p[0]) + 1));
    case 'exponencial':
      return -p[0] * Math.log(1 - u);
    case 'triangular': {
      const [a, c, b] = p;
      if (b === a) return a;
      const f = (c - a) / (b - a);
      return u < f ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c));
    }
    case 'normal':
    case 'lognormal': {
      const z = Math.sqrt(-2 * Math.log(Math.max(u, 1e-300))) * Math.cos(2 * Math.PI * next());
      const v = p[0] + p[1] * z;
      return gen === 'normal' ? v : Math.exp(v);
    }
  }
}

export function sample(gen: Gen, p: number[], n: number, next: () => number): number[] {
  return Array.from({ length: n }, () => fromUniform(gen, p, next(), next));
}

/**
 * Latin hypercube: n points in [0, 1)^k. Each variable's range is cut into n equal strata and each
 * stratum gets exactly one point, the strata paired at random between variables.
 */
export function latinHypercube(n: number, k: number, next: () => number): number[][] {
  const out = Array.from({ length: n }, () => new Array<number>(k));
  for (let j = 0; j < k; j++) {
    const perm = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const r = Math.floor(next() * (i + 1));
      [perm[i], perm[r]] = [perm[r], perm[i]];
    }
    for (let i = 0; i < n; i++) out[i][j] = (perm[i] + next()) / n;
  }
  return out;
}
