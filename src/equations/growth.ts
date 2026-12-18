// How a result changes when one of its data changes, sampled with Cells' engine, and a reading of
// the shape: constant, linear, a power (square, cube, inverse…) or something else.

import { show } from '../canvas/format';

export interface Sample {
  x: number;
  y: number | null;
}

/** Evenly spaced samples of f from `from` to `to`. */
export function sweep(f: (x: number) => number | null, from: number, to: number, n = 61): Sample[] {
  return Array.from({ length: n }, (_, i) => {
    const x = from + ((to - from) * i) / (n - 1);
    const y = f(x);
    return { x, y: y !== null && Number.isFinite(y) ? y : null };
  });
}

/** Least squares line through the points, with how well it fits (r², 1 = exactly a line). */
function fit(xs: number[], ys: number[]) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  const slope = sxx ? sxy / sxx : 0;
  return { slope, intercept: my - slope * mx, r2: syy ? (sxy * sxy) / (sxx * syy) : 1 };
}

const POWER_NAMES: Record<string, string> = {
  '2': 'cuadrática: al duplicar el dato, el resultado se multiplica por 4',
  '3': 'cúbica: al duplicar el dato, el resultado se multiplica por 8',
  '4': 'de cuarto grado: al duplicar el dato, el resultado se multiplica por 16',
  '0.5': 'como raíz cuadrada: hay que cuadruplicar el dato para duplicar el resultado',
  '-1': 'inversa: al duplicar el dato, el resultado se reduce a la mitad',
  '-2': 'inversa al cuadrado: al duplicar el dato, el resultado se reduce a la cuarta parte',
};

const POWER_SHORT: Record<string, string> = { '2': '∝ x²', '3': '∝ x³', '4': '∝ x⁴', '0.5': '∝ √x', '-1': '∝ 1/x', '-2': '∝ 1/x²' };

export interface Growth {
  kind: 'constant' | 'linear' | 'power' | 'other' | 'none';
  /** One sentence in plain Spanish. */
  text: string;
  /** A few characters for a small chart: "lineal", "∝ x³", "∝ 1/x"… */
  short: string;
  slope?: number;
  exponent?: number;
}

export function readGrowth(samples: Sample[], fmt: (v: number) => string = (v) => show(Number(v.toPrecision(3)))): Growth {
  const pts = samples.filter((s): s is { x: number; y: number } => s.y !== null);
  if (pts.length < 3) return { kind: 'none', short: '—', text: 'No hay suficientes resultados numéricos para leer la forma.' };
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const span = Math.max(...ys) - Math.min(...ys);
  const scale = Math.max(...ys.map(Math.abs)) || 1;
  if (span <= scale * 1e-9) return { kind: 'constant', short: 'no depende', text: 'Constante: este dato no cambia el resultado.' };
  const line = fit(xs, ys);
  if (line.r2 > 0.99999) {
    return { kind: 'linear', short: line.slope >= 0 ? 'lineal ↗' : 'lineal ↘', slope: line.slope, text: `Lineal: cada unidad más del dato ${line.slope >= 0 ? 'suma' : 'resta'} ${fmt(Math.abs(line.slope))} al resultado.` };
  }
  // A power law looks like a straight line in log–log: try it where both sides are positive.
  const pos = pts.filter((p) => p.x > 0 && p.y !== 0 && Math.sign(p.y) === Math.sign(pts[pts.length - 1].y));
  if (pos.length >= pts.length * 0.8) {
    const ll = fit(pos.map((p) => Math.log(p.x)), pos.map((p) => Math.log(Math.abs(p.y))));
    if (ll.r2 > 0.9999) {
      const p = Math.round(ll.slope * 100) / 100;
      const near = [2, 3, 4, 0.5, -1, -2].find((k) => Math.abs(k - ll.slope) < 0.02);
      return {
        kind: 'power', exponent: ll.slope,
        short: near !== undefined ? POWER_SHORT[String(near)] : `∝ x^${show(p)}`,
        text: near !== undefined ? `Potencia ${POWER_NAMES[String(near)]}.` : `Potencia: crece como el dato elevado a ${show(p)}.`,
      };
    }
  }
  const rising = ys[ys.length - 1] > ys[0];
  const monotone = ys.every((y, i) => i === 0 || (rising ? y >= ys[i - 1] : y <= ys[i - 1]));
  return { kind: 'other', short: monotone ? (rising ? 'no lineal ↗' : 'no lineal ↘') : 'sube y baja', text: monotone ? `No lineal: ${rising ? 'crece' : 'baja'} todo el tramo, pero no a ritmo parejo.` : 'No lineal: sube y baja en este tramo.' };
}
