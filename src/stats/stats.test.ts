import { describe as group, expect, it } from 'vitest';
import ref from './scipy-ref.json';
import { summary, histogram, boxStats } from './describe';
import { anova, bootstrap, chiSquare, pearson, regression, shapiroWilk, spearman } from './tests';
import { fitAll } from './fit';
import { betaInc, chi2Sf, fSf, gammaP, normCdf, normInv, tInvTwoTail, tTwoTail } from './special';
import { latinHypercube, rng, sample } from './random';

// Reference values computed with SciPy (scipy-ref.json): the same data, the same answers.

const d10 = [2.1, 3.4, 1.9, 5.6, 4.4, 3.3, 2.8, 4.0, 3.7, 2.5];
const d4 = [1.0, 2.0, 4.0, 8.5];
const d6 = [3.1, 2.2, 5.9, 4.4, 4.1, 3.0];
const sets: Record<string, number[]> = { d10, d4, d6, d50: ref.data.d50, d30: ref.data.d30 };

group('special functions', () => {
  it('match SciPy', () => {
    const [phi, inv, t2, chi, f, beta, gam] = ref.norm;
    expect(normCdf(1.3)).toBeCloseTo(phi, 12);
    expect(normInv(0.001)).toBeCloseTo(inv, 9);
    expect(tTwoTail(2.1, 7)).toBeCloseTo(t2, 12);
    expect(chi2Sf(7.3, 3)).toBeCloseTo(chi, 12);
    expect(fSf(3.2, 2, 12)).toBeCloseTo(f, 12);
    expect(betaInc(0.3, 2.5, 3.5)).toBeCloseTo(beta, 12);
    expect(gammaP(3.3, 2.1)).toBeCloseTo(gam, 12);
    expect(tInvTwoTail(0.05, 9)).toBeCloseTo(ref.tinv, 9);
  });
});

group('tests', () => {
  it('Shapiro–Wilk W and p for n = 4 to 50', () => {
    for (const [k, xs] of Object.entries(sets)) {
      const [w, p] = (ref as unknown as Record<string, number[]>)['sw_' + k];
      const out = shapiroWilk(xs)!;
      expect(out.w, k).toBeCloseTo(w, 4);
      expect(out.p, k).toBeCloseTo(p, 3);
    }
  });
  it('ANOVA, χ², Pearson and Spearman', () => {
    const a = anova([[4.2, 4.8, 5.1, 4.9], [5.5, 6.1, 5.8, 6.3, 5.9], [4.9, 5.2, 5.0]])!;
    expect(a.f).toBeCloseTo(ref.anova[0], 10);
    expect(a.p).toBeCloseTo(ref.anova[1], 10);
    const c = chiSquare([[20, 15, 5], [10, 25, 25]])!;
    expect(c.chi2).toBeCloseTo(ref.chi[0], 10);
    expect(c.p).toBeCloseTo(ref.chi[1], 10);
    expect(c.df).toBe(ref.chi[2]);
    const y = [...d6, ...d4];
    expect(pearson(d10, y)!.r).toBeCloseTo(ref.pearson[0], 12);
    expect(pearson(d10, y)!.p).toBeCloseTo(ref.pearson[1], 10);
    expect(spearman(d10, y)!.r).toBeCloseTo(ref.spearman[0], 12);
    expect(spearman(d10, y)!.p).toBeCloseTo(ref.spearman[1], 10);
  });
  it('regressions recover their curves', () => {
    const x = [1, 2, 3, 4, 5, 6];
    expect(regression(x, x.map((v) => 3 * Math.exp(0.5 * v)), 'exponencial')!.coef[1]).toBeCloseTo(0.5, 10);
    expect(regression(x, x.map((v) => 2 * v ** 1.5), 'potencia')!.coef).toEqual([expect.closeTo(2, 9), expect.closeTo(1.5, 9)]);
    const q = regression(x, x.map((v) => 1 - v + 0.5 * v * v), 'cuadratica')!;
    expect(q.r2).toBeCloseTo(1, 12);
    expect(q.text).toBe('y = 1 − 1·x + 0,5·x²');
    expect(regression(x, x.map((v) => 4 + 2 * Math.log(v)), 'logaritmica')!.coef[1]).toBeCloseTo(2, 10);
  });
  it('bootstrap repeats with the same seed and brackets the mean', () => {
    const a = bootstrap(ref.data.d30, 'media', rng(7))!, b = bootstrap(ref.data.d30, 'media', rng(7))!;
    expect(a).toEqual(b);
    expect(a.low).toBeLessThan(a.estimate);
    expect(a.high).toBeGreaterThan(a.estimate);
    const s = summary(ref.data.d30)!;
    expect(Math.abs(a.low - s.ciLow)).toBeLessThan(0.25);
  });
});

group('describe and fit', () => {
  it('summary skewness and kurtosis as Excel', () => {
    const s = summary(d10)!;
    expect(s.skew).toBeCloseTo(ref.skew[0], 12);
    expect(s.kurt).toBeCloseTo(ref.skew[1], 12);
    expect(histogram(ref.data.d50).reduce((t, b) => t + b.count, 0)).toBe(50);
    expect(boxStats([1, 2, 3, 4, 100]).outliers).toEqual([100]);
  });
  it('gamma and Weibull by maximum likelihood, as SciPy', () => {
    const fits = fitAll(ref.data.d50);
    const gamma = fits.find((f) => f.name === 'gamma')!, weib = fits.find((f) => f.name === 'weibull')!;
    expect(gamma.params[0].value).toBeCloseTo(ref.gamma[0], 5);
    expect(gamma.params[1].value).toBeCloseTo(ref.gamma[1], 5);
    expect(weib.params[0].value).toBeCloseTo(ref.weibull[0], 4);
    expect(weib.params[1].value).toBeCloseTo(ref.weibull[1], 4);
    expect(['gamma', 'weibull', 'lognormal']).toContain(fits[0].name);
    const d30 = fitAll(ref.data.d30);
    expect(d30.find((f) => f.name === 'normal')!.aic - d30[0].aic).toBeLessThan(2);
  });
});

group('random', () => {
  it('seeded samples repeat, and the hypercube fills every stratum once', () => {
    expect(sample('normal', [0, 1], 5, rng(3))).toEqual(sample('normal', [0, 1], 5, rng(3)));
    const lhs = latinHypercube(10, 3, rng(1));
    for (let j = 0; j < 3; j++) expect(lhs.map((r) => Math.floor(r[j] * 10)).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const xs = sample('entero', [1, 6], 600, rng(9));
    expect(new Set(xs)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
  });
});

group('datos constantes', () => {
  it('sin forma, sin ajuste y sin diferencia entre grupos', () => {
    const s = summary([5, 5, 5, 5, 5])!;
    expect(s.sd).toBe(0);
    expect(Number.isNaN(s.skew) && Number.isNaN(s.kurt)).toBe(true);
    expect(fitAll([5, 5, 5, 5])).toEqual([]);
    expect(anova([[1, 1], [1, 1]])).toBeNull();
  });
});
