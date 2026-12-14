// Fitting distributions to data by maximum likelihood, and ranking them by AIC (the lower, the
// better: it rewards fit and charges for each parameter). Also the Kolmogorov–Smirnov distance,
// so a winner that still fits badly shows it.

import { mean } from './describe';
import { digamma, gammaP, lgamma, normCdf, trigamma } from './special';

export type DistName = 'normal' | 'lognormal' | 'exponencial' | 'gamma' | 'weibull' | 'uniforme';

export interface DistFit {
  name: DistName;
  label: string;
  params: { name: string; value: number }[];
  logLik: number;
  aic: number;
  /** Largest gap between the fitted and the data's cumulative distribution. */
  ks: number;
  cdf(x: number): number;
  pdf(x: number): number;
}

const LN2PI = Math.log(2 * Math.PI);

function ks(sorted: number[], cdf: (x: number) => number): number {
  const n = sorted.length;
  let d = 0;
  sorted.forEach((x, i) => {
    const f = cdf(x);
    d = Math.max(d, Math.abs(f - i / n), Math.abs((i + 1) / n - f));
  });
  return d;
}

function make(name: DistName, label: string, params: DistFit['params'], logpdf: (x: number) => number, cdf: (x: number) => number, xs: number[], sorted: number[]): DistFit {
  const logLik = xs.reduce((s, x) => s + logpdf(x), 0);
  return { name, label, params, logLik, aic: 2 * params.length - 2 * logLik, ks: ks(sorted, cdf), cdf, pdf: (x) => Math.exp(logpdf(x)) };
}

/** Every distribution the data allow (positive ones only for positive data), best AIC first. */
export function fitAll(xs: number[]): DistFit[] {
  const n = xs.length;
  if (n < 3) return [];
  const s = [...xs].sort((a, b) => a - b);
  // All the same: no distribution with a spread describes it.
  if (s[0] === s[n - 1]) return [];
  const out: DistFit[] = [];
  const m = mean(xs);
  const sd = Math.sqrt(xs.reduce((t, x) => t + (x - m) ** 2, 0) / n);
  if (sd > 0) {
    out.push(make('normal', 'Normal', [{ name: 'μ', value: m }, { name: 'σ', value: sd }], (x) => -0.5 * LN2PI - Math.log(sd) - ((x - m) / sd) ** 2 / 2, (x) => normCdf((x - m) / sd), xs, s));
  }
  const min = s[0], max = s[n - 1];
  if (max > min) {
    out.push(make('uniforme', 'Uniforme', [{ name: 'a', value: min }, { name: 'b', value: max }], (x) => (x < min || x > max ? -Infinity : -Math.log(max - min)), (x) => Math.min(1, Math.max(0, (x - min) / (max - min))), xs, s));
  }
  if (min >= 0 && m > 0) {
    const lambda = 1 / m;
    out.push(make('exponencial', 'Exponencial', [{ name: 'λ', value: lambda }], (x) => (x < 0 ? -Infinity : Math.log(lambda) - lambda * x), (x) => (x < 0 ? 0 : 1 - Math.exp(-lambda * x)), xs, s));
  }
  if (min > 0 && max > min) {
    const ln = xs.map(Math.log);
    const lm = mean(ln);
    const ls = Math.sqrt(ln.reduce((t, v) => t + (v - lm) ** 2, 0) / n);
    out.push(make('lognormal', 'Lognormal', [{ name: 'μ (de ln x)', value: lm }, { name: 'σ (de ln x)', value: ls }], (x) => (x <= 0 ? -Infinity : -0.5 * LN2PI - Math.log(ls) - Math.log(x) - ((Math.log(x) - lm) / ls) ** 2 / 2), (x) => (x <= 0 ? 0 : normCdf((Math.log(x) - lm) / ls)), xs, s));

    // Gamma: Minka's start, then Newton on the shape k.
    const g = Math.log(m) - lm;
    let k = (3 - g + Math.sqrt((g - 3) ** 2 + 24 * g)) / (12 * g);
    for (let i = 0; i < 50; i++) {
      const step = (Math.log(k) - digamma(k) - g) / (1 / k - trigamma(k));
      k = Math.max(k - step, k / 10);
      if (Math.abs(step) < 1e-12 * k) break;
    }
    const theta = m / k;
    out.push(make('gamma', 'Gamma', [{ name: 'k (forma)', value: k }, { name: 'θ (escala)', value: theta }], (x) => (x <= 0 ? -Infinity : (k - 1) * Math.log(x) - x / theta - lgamma(k) - k * Math.log(theta)), (x) => (x <= 0 ? 0 : gammaP(k, x / theta)), xs, s));

    // Weibull: Newton on the shape c, from the log-data's spread.
    let c = 1.2 / (ls || 1);
    for (let i = 0; i < 100; i++) {
      let a = 0, b = 0, d = 0;
      for (let j = 0; j < n; j++) {
        const xc = xs[j] ** c, l = ln[j];
        a += xc;
        b += xc * l;
        d += xc * l * l;
      }
      const f = b / a - 1 / c - lm;
      const df = (d * a - b * b) / (a * a) + 1 / (c * c);
      const next = c - f / df;
      const done = Math.abs(next - c) < 1e-12 * c;
      c = next > 0 ? next : c / 2;
      if (done) break;
    }
    const scale = (xs.reduce((t, x) => t + x ** c, 0) / n) ** (1 / c);
    out.push(make('weibull', 'Weibull', [{ name: 'k (forma)', value: c }, { name: 'λ (escala)', value: scale }], (x) => (x <= 0 ? -Infinity : Math.log(c / scale) + (c - 1) * Math.log(x / scale) - (x / scale) ** c), (x) => (x <= 0 ? 0 : 1 - Math.exp(-((x / scale) ** c))), xs, s));
  }
  return out.filter((f) => Number.isFinite(f.aic)).sort((a, b) => a.aic - b.aic);
}
