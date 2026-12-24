// Muestreo de funciones: puntos para dibujar, cortes donde la función no existe o salta
// (por ejemplo tg x en ±π/2), y un rango vertical que no se deja arrastrar por esos saltos.

export interface Punto2 {
  x: number;
  y: number;
}

/** Valores del eje horizontal: parejos (o parejos en logaritmo), o enteros para una variable entera. */
export function valoresX(desde: number, hasta: number, n: number, log = false, entera = false): number[] {
  if (entera) {
    const a = Math.ceil(desde);
    const b = Math.floor(hasta);
    const paso = Math.max(1, Math.ceil((b - a + 1) / 400));
    const out: number[] = [];
    for (let k = a; k <= b; k += paso) out.push(k);
    return out;
  }
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return log ? 10 ** (Math.log10(desde) + t * (Math.log10(hasta) - Math.log10(desde))) : desde + t * (hasta - desde);
  });
}

/** Percentil (0–1) de una lista de números. */
export function percentil(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo);
}

/**
 * Rango vertical: el de todos los valores, salvo que unos pocos se disparen (asíntotas);
 * entonces se toma del 2 % al 98 % y se deja un margen.
 */
export function rangoY(ys: number[]): [number, number] {
  const v = ys.filter(Number.isFinite);
  if (!v.length) return [0, 1];
  const min = Math.min(...v);
  const max = Math.max(...v);
  const p2 = percentil(v, 0.02);
  const p98 = percentil(v, 0.98);
  const nucleo = p98 - p2;
  if (nucleo > 0 && max - min > nucleo * 6) {
    const m = nucleo * 0.25;
    return [p2 - m, p98 + m];
  }
  return [min, max];
}

/**
 * Parte la curva en tramos: corta donde el valor no es finito, cae fuera del rango con margen,
 * o salta más que el alto visible entero (una asíntota, no una pendiente empinada).
 */
export function tramos(puntos: Punto2[], rango: [number, number]): Punto2[][] {
  const alto = rango[1] - rango[0];
  const lejos = (y: number) => y < rango[0] - alto * 2 || y > rango[1] + alto * 2;
  const out: Punto2[][] = [];
  let actual: Punto2[] = [];
  puntos.forEach((p, i) => {
    const prev = puntos[i - 1];
    const corta = !Number.isFinite(p.y) || lejos(p.y) || (prev && Number.isFinite(prev.y) && Math.abs(p.y - prev.y) > alto && Math.sign(p.y - rango[0] - alto / 2) !== Math.sign(prev.y - rango[0] - alto / 2));
    if (corta) {
      if (actual.length > 1) out.push(actual);
      actual = Number.isFinite(p.y) && !lejos(p.y) ? [p] : [];
    } else actual.push(p);
  });
  if (actual.length > 1) out.push(actual);
  return out;
}
