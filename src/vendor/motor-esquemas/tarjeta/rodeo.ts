// Cables con posiciones dadas: el camino que esquiva los nodos. Con las posiciones de la app (o movidas a
// mano) no hay capas ni huecos por donde pasar, así que cada cable busca su lugar:
// 1. si el camino directo (un quiebre al medio, o la curva de R3) no pasa por encima de ningún nodo, va así;
// 2. si no, el camino más corto en ángulo recto que rodea los nodos, a 10 px de sus bordes: sale derecho de
//    su puerto, llega derecho al otro (por el lado del puerto, nunca por otro borde) y prefiere pocos
//    quiebres. No se encima con los cables de otras señales: paga por correr pegado a uno, y por cruzarlo.
// El núcleo hace la misma cuenta (python/motor_esquemas/disposicion/rodeo.py), con casos compartidos.

import type { Puerto, Punto } from './cables';

export interface CajaDeRodeo {
  l: number;
  t: number;
  r: number;
  b: number;
}
/** Un cable ya puesto: los otros lo tienen en cuenta. */
export interface Tendido {
  senal: string;
  pts: Punto[];
}

/** a cuánto pasa de los nodos, y cuánto sale derecho del puerto; si no entra, se prueba más ajustado */
const HOLGURAS: [number, number][] = [[10, 14], [5, 8], [2, 5]];
/** carriles junto a cada nodo, para los que pasan por el mismo lado */
const CARRILES = 3;
const ENTRE = 8;
const QUIEBRE = 30;
const CRUCE = 15;
const ENCIMADO = 8;

const redondo = (v: number) => Math.floor(v * 100 + 0.5) / 100;

/** Si un tramo pasa por adentro de una caja agrandada `m` (tocar el borde no cuenta). */
export function pisa(a: Punto, b: Punto, c: CajaDeRodeo, m: number): boolean {
  const [l, t, r, bb] = [c.l - m, c.t - m, c.r + m, c.b + m];
  if (l >= r || t >= bb) return false;
  // el recorte del segmento contra la caja, un lado por vez
  let [u0, u1] = [0, 1];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  for (const [p, q] of [[-dx, a.x - l], [dx, r - a.x], [-dy, a.y - t], [dy, bb - a.y]]) {
    if (p === 0) {
      if (q <= 0) return false;
    } else if (p < 0) u0 = Math.max(u0, q / p);
    else u1 = Math.min(u1, q / p);
  }
  return u0 < u1;
}

/** Los nodos que pisa un camino: los de sus puntas (`propias`), solo si entra más de 4 px en ellos. */
export function pisados(pts: Punto[], cajas: CajaDeRodeo[], propias: number[], margen: number): number[] {
  const res: number[] = [];
  cajas.forEach((c, i) => {
    const m = propias.includes(i) ? -4 : margen;
    for (let k = 1; k < pts.length; k++) {
      if (pisa(pts[k - 1], pts[k], c, m)) {
        res.push(i);
        return;
      }
    }
  });
  return res;
}

/** Un montículo de (costo, orden de llegada, estado): sale siempre el mismo, con los mismos datos. */
class Monticulo {
  private h: [number, number, number][] = [];
  private menor(a: [number, number, number], b: [number, number, number]) {
    return a[0] !== b[0] ? a[0] < b[0] : a[1] < b[1];
  }
  poner(x: [number, number, number]) {
    const h = this.h;
    h.push(x);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.menor(h[i], h[p])) break;
      [h[i], h[p]] = [h[p], h[i]];
      i = p;
    }
  }
  sacar(): [number, number, number] | undefined {
    const h = this.h;
    if (!h.length) return undefined;
    const x = h[0];
    const u = h.pop()!;
    if (h.length) {
      h[0] = u;
      let i = 0;
      for (;;) {
        let m = i;
        for (const j of [2 * i + 1, 2 * i + 2]) if (j < h.length && this.menor(h[j], h[m])) m = j;
        if (m === i) break;
        [h[i], h[m]] = [h[m], h[i]];
        i = m;
      }
    }
    return x;
  }
}

const DIRECCIONES: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** Lo que paga un tramo por los cables de otras señales que ya están. */
function molestia(a: Punto, b: Punto, otros: [Punto, Punto][]): number {
  let suma = 0;
  const enX = a.y === b.y;
  for (const [p, q] of otros) {
    if (Math.abs(p.x - q.x) < 0.5 === Math.abs(p.y - q.y) < 0.5) continue; // un punto, o un tramo inclinado
    const otroEnX = Math.abs(p.y - q.y) < 0.5;
    if (enX === otroEnX) {
      const lejos = enX ? Math.abs(p.y - a.y) : Math.abs(p.x - a.x);
      const [a0, a1, p0, p1] = enX ? [a.x, b.x, p.x, q.x] : [a.y, b.y, p.y, q.y];
      const juntos = Math.min(Math.max(a0, a1), Math.max(p0, p1)) - Math.max(Math.min(a0, a1), Math.min(p0, p1));
      if (lejos < ENTRE - 1 && juntos > 1) suma += juntos * ENCIMADO;
    } else {
      const [u, w0, w1, v, z0, z1] = enX ? [p.x, a.x, b.x, a.y, p.y, q.y] : [p.y, a.y, b.y, a.x, p.x, q.x];
      if (u >= Math.min(w0, w1) && u < Math.max(w0, w1) && v > Math.min(z0, z1) && v < Math.max(z0, z1)) suma += CRUCE;
    }
  }
  return suma;
}

/** El camino más corto en ángulo recto entre dos puntos, sin pisar las cajas (null: no hay). */
function camino(s: Punto, ds: [number, number], f: Punto, df: [number, number], cajas: CajaDeRodeo[], m: number, otros: [Punto, Punto][]): Punto[] | null {
  const xs = new Set([redondo(s.x), redondo(f.x), redondo((s.x + f.x) / 2)]);
  const ys = new Set([redondo(s.y), redondo(f.y), redondo((s.y + f.y) / 2)]);
  for (const c of cajas) {
    for (let k = 0; k < CARRILES; k++) {
      xs.add(redondo(c.l - m - k * ENTRE)).add(redondo(c.r + m + k * ENTRE));
      ys.add(redondo(c.t - m - k * ENTRE)).add(redondo(c.b + m + k * ENTRE));
    }
  }
  const X = [...xs].sort((a, b) => a - b);
  const Y = [...ys].sort((a, b) => a - b);
  const [nx, ny] = [X.length, Y.length];
  const clave = (i: number, j: number, d: number) => (j * nx + i) * 4 + d;
  const dir = (d: [number, number]) => DIRECCIONES.findIndex(([x, y]) => x === Math.sign(d[0]) && y === Math.sign(d[1]));
  const inicio = clave(X.indexOf(redondo(s.x)), Y.indexOf(redondo(s.y)), dir(ds));
  const [fi, fj, fd] = [X.indexOf(redondo(f.x)), Y.indexOf(redondo(f.y)), dir(df)];
  const costo = new Map<number, number>([[inicio, 0]]);
  const previo = new Map<number, number>();
  const cerrado = new Set<number>();
  const tramos = new Map<number, number>(); // lo que cuesta cada tramo de la grilla (Infinity: pisa un nodo)
  const cola = new Monticulo();
  let orden = 0;
  cola.poner([0, orden++, inicio]);
  for (let x = cola.sacar(); x; x = cola.sacar()) {
    const [c, , e] = x;
    if (cerrado.has(e)) continue;
    cerrado.add(e);
    const d = e % 4;
    const i = ((e - d) / 4) % nx;
    const j = ((e - d) / 4 - i) / nx;
    if (i === fi && j === fj && d === fd) {
      const pts: Punto[] = [];
      for (let y: number | undefined = e; y !== undefined; y = previo.get(y)) {
        const dy = y % 4;
        const iy = ((y - dy) / 4) % nx;
        pts.unshift({ x: X[iy], y: Y[((y - dy) / 4 - iy) / nx] });
      }
      return pts;
    }
    const pasar = (e2: number, c2: number) => {
      if (cerrado.has(e2) || c2 >= (costo.get(e2) ?? Infinity)) return;
      costo.set(e2, c2);
      previo.set(e2, e);
      cola.poner([c2, orden++, e2]);
    };
    // doblar (nunca volver sobre sus pasos)
    for (const g of [1, 3]) pasar(clave(i, j, (d + g) % 4), c + QUIEBRE);
    // avanzar
    const [i2, j2] = [i + DIRECCIONES[d][0], j + DIRECCIONES[d][1]];
    if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny) continue;
    const kt = Math.min(clave(i, j, 0), clave(i2, j2, 0)) + (d % 2);
    let largo = tramos.get(kt);
    if (largo === undefined) {
      const [a, b] = [{ x: X[Math.min(i, i2)], y: Y[Math.min(j, j2)] }, { x: X[Math.max(i, i2)], y: Y[Math.max(j, j2)] }];
      largo = cajas.some((q) => pisa(a, b, q, m - 0.5)) ? Infinity : b.x - a.x + (b.y - a.y) + molestia(a, b, otros);
      tramos.set(kt, largo);
    }
    if (largo < Infinity) pasar(clave(i2, j2, d), c + largo);
  }
  return null;
}

/** Saca los puntos repetidos y los que están en línea recta. */
function sinSobras(pts: Punto[]): Punto[] {
  const res: Punto[] = [];
  for (const p of pts) {
    const a = res[res.length - 1];
    if (a && Math.abs(a.x - p.x) < 0.02 && Math.abs(a.y - p.y) < 0.02) continue;
    const z = res[res.length - 2];
    if (z && ((Math.abs(z.x - a.x) < 0.02 && Math.abs(a.x - p.x) < 0.02) || (Math.abs(z.y - a.y) < 0.02 && Math.abs(a.y - p.y) < 0.02))) res.pop();
    res.push(p);
  }
  return res;
}

/**
 * El camino de un cable que rodea los nodos, de su puerto de salida a su puerto de llegada. `propias` son
 * los nodos de sus puntas; `hechos`, los cables que ya están. null si no hay por dónde pasar (dos nodos
 * encimados, por ejemplo): el cable va directo.
 */
export function rodear(o: Puerto, l: Puerto, cajas: CajaDeRodeo[], propias: number[], senal: string, hechos: Tendido[] = []): Punto[] | null {
  const otros = hechos.filter((h) => h.senal !== senal).flatMap((h) => h.pts.slice(1).map((p, i): [Punto, Punto] => [h.pts[i], p]));
  for (const [m, sale] of HOLGURAS) {
    const s = { x: o.x + o.dx * sale, y: o.y + o.dy * sale };
    const f = { x: l.x - l.dx * sale, y: l.y - l.dy * sale };
    // se empieza con los nodos de las puntas y se suman los que el camino pisa, hasta que no pisa ninguno
    const activas = new Set(propias);
    for (let vuelta = 0; vuelta <= cajas.length; vuelta++) {
      const pts = camino(s, [o.dx, o.dy], f, [l.dx, l.dy], [...activas].sort((a, b) => a - b).map((i) => cajas[i]), m, otros);
      if (!pts) break;
      const nuevas = cajas.map((_, i) => i).filter((i) => !activas.has(i) && pts.some((p, k) => k > 0 && pisa(pts[k - 1], p, cajas[i], m - 0.5)));
      if (!nuevas.length) return sinSobras([{ x: o.x, y: o.y }, ...pts, { x: l.x, y: l.y }]);
      nuevas.forEach((i) => activas.add(i));
    }
  }
  return null;
}

export interface CableDirecto {
  o: Puerto;
  l: Puerto;
  senal: string;
  /** el camino directo, como poligonal (una curva, muestreada) */
  directo: Punto[];
}

/** el nodo de cada punta: el que tiene el puerto en su borde (con el retiro de R2) */
const enSuBorde = (p: Puerto, c: CajaDeRodeo) => p.x >= c.l - 4 && p.x <= c.r + 4 && p.y >= c.t - 4 && p.y <= c.b + 4;

/**
 * Los cables con posiciones dadas: para cada uno, null si va directo, o el camino que rodea los nodos.
 * Primero quedan los que van directo; después se tienden los otros, de arriba hacia abajo y de izquierda a
 * derecha por donde llegan, cada uno contando con los que ya están.
 */
export function tender(cables: CableDirecto[], cajas: CajaDeRodeo[]): (Punto[] | null)[] {
  const propias = cables.map((c) => cajas.map((_, i) => i).filter((i) => enSuBorde(c.o, cajas[i]) || enSuBorde(c.l, cajas[i])));
  const mal = cables.map((c, i) => pisados(c.directo, cajas, propias[i], 2).length > 0);
  const hechos: Tendido[] = cables.filter((_, i) => !mal[i]).map((c) => ({ senal: c.senal, pts: c.directo }));
  const res: (Punto[] | null)[] = cables.map(() => null);
  const clave = (i: number) => [cables[i].l.y, cables[i].l.x, cables[i].o.y, cables[i].o.x].map(Math.round);
  const orden = cables.map((_, i) => i).filter((i) => mal[i]).sort((a, b) => {
    const [p, q] = [clave(a), clave(b)];
    const k = p.findIndex((v, j) => v !== q[j]);
    return k < 0 ? a - b : p[k] - q[k];
  });
  for (const i of orden) {
    const c = cables[i];
    res[i] = rodear(c.o, c.l, cajas, propias[i], c.senal, hechos);
    hechos.push({ senal: c.senal, pts: res[i] ?? c.directo });
  }
  return res;
}

/** Los puntos de una curva de Bézier, para ver por dónde pasa. */
export function muestraDeCurva(a: Punto, c1: Punto, c2: Punto, b: Punto, n = 24): Punto[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const s = 1 - t;
    const f = (p: number, q: number, r: number, z: number) => s * s * s * p + 3 * s * s * t * q + 3 * s * t * t * r + t * t * t * z;
    return { x: f(a.x, c1.x, c2.x, b.x), y: f(a.y, c1.y, c2.y, b.y) };
  });
}
