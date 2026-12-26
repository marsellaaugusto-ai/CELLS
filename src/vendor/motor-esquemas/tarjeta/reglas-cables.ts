// Reglas de legibilidad de los cables, para revisar un esquema ya dibujado (o uno que se está armando
// en el editor de nodos). Trabajan sobre los cables muestreados como poligonales, así sirven igual
// para los rectos de R2 y los curvos de R3 y R4.
//
// · Encimados (regla de R2): dos cables de señales distintas nunca corren uno arriba del otro. En un
//   plano técnico, dos rectas paralelas encimadas se leen como una sola y no se sabe cuál sigue a dónde.
//   Los cables de una misma señal (una salida que va a varias entradas) sí pueden compartir tramo:
//   son el mismo valor, como un bus.
// · Zonas cargadas (R3 y R4, y también R2): un lugar con muchos encuentros confunde al que lee.
//   Se marcan los cruces amontonados (varios en poco lugar), los cruces casi rasantes (las dos líneas
//   se confunden en vez de cruzarse) y los cruces pegados a un puerto (no se ve a quién llega cada una).

import type { Punto } from './cables';

export interface CableMuestreado {
  /** la señal que lleva: los cables de una misma salida comparten señal */
  senal: string;
  /** puntos del recorrido, cada pocos píxeles */
  pts: Punto[];
  /** señales con las que se une a propósito (la vuelta de un marco se suma al tramo del valor inicial) */
  une?: string[];
}

/** Dos cables que pueden tocarse: la misma señal, o una unión hecha a propósito. */
const juntos = (A: CableMuestreado, B: CableMuestreado) => A.senal === B.senal || !!A.une?.includes(B.senal) || !!B.une?.includes(A.senal);

export interface Encimado {
  a: number;
  b: number;
  largo: number;
  donde: Punto;
}

/** Distancia de un punto a un segmento. */
function distSeg(p: Punto, a: Punto, b: Punto): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Los tramos de una poligonal repartidos en una grilla, para buscar solo los que están cerca. */
const CELDA = 16;
function grilla(pts: Punto[]): Map<string, number[]> {
  const g = new Map<string, number[]>();
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    for (let x = Math.floor(Math.min(a.x, b.x) / CELDA); x <= Math.floor(Math.max(a.x, b.x) / CELDA); x++)
      for (let y = Math.floor(Math.min(a.y, b.y) / CELDA); y <= Math.floor(Math.max(a.y, b.y) / CELDA); y++) {
        const k = `${x},${y}`;
        const l = g.get(k);
        if (l) l.push(i);
        else g.set(k, [i]);
      }
  }
  return g;
}
function cercanos(g: Map<string, number[]>, p: Punto): Set<number> {
  const r = new Set<number>();
  const cx = Math.floor(p.x / CELDA);
  const cy = Math.floor(p.y / CELDA);
  for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) g.get(`${x},${y}`)?.forEach((i) => r.add(i));
  return r;
}
function distPoligonal(p: Punto, pts: Punto[], g: Map<string, number[]>): number {
  let m = Infinity;
  for (const i of cercanos(g, p)) m = Math.min(m, distSeg(p, pts[i - 1], pts[i]));
  return m;
}

/**
 * Tramos donde dos cables de señales distintas van encimados: a menos de `tol` px uno del otro durante
 * al menos `largoMin` px seguidos. Un cruce (se tocan en un punto) no cuenta: es corto.
 */
export function encimados(cables: CableMuestreado[], tol = 2, largoMin = 8): Encimado[] {
  const res: Encimado[] = [];
  for (let i = 0; i < cables.length; i++) {
    for (let j = i + 1; j < cables.length; j++) {
      const A = cables[i];
      const B = cables[j];
      if (juntos(A, B) || A.pts.length < 2 || B.pts.length < 2) continue;
      const g = grilla(B.pts);
      let corrida = 0;
      let mejor = 0;
      let donde: Punto = A.pts[0];
      for (let k = 1; k < A.pts.length; k++) {
        const paso = Math.hypot(A.pts[k].x - A.pts[k - 1].x, A.pts[k].y - A.pts[k - 1].y);
        if (distPoligonal(A.pts[k], B.pts, g) <= tol) {
          corrida += paso;
          if (corrida > mejor) {
            mejor = corrida;
            donde = A.pts[k];
          }
        } else corrida = 0;
      }
      if (mejor >= largoMin) res.push({ a: i, b: j, largo: Math.round(mejor), donde });
    }
  }
  return res;
}

export interface Cruce {
  a: number;
  b: number;
  donde: Punto;
  /** ángulo entre las dos líneas en el cruce, en grados (0 a 90) */
  angulo: number;
}

function corte(p1: Punto, p2: Punto, p3: Punto, p4: Punto): Punto | null {
  const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
  const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
}

/** Los cruces entre cables de señales distintas (los de una misma señal se abren, no se cruzan). */
export function cruces(cables: CableMuestreado[]): Cruce[] {
  // un cable que empieza donde termina otro lo continúa (el tramo de un registro y el cable que sale del
  // borde del marco, en el mismo puerto): ahí no se cruzan, aunque no estén del todo alineados
  const sigue = (A: Punto[], B: Punto[], c: Punto) => cerca(A[A.length - 1], B[0], 1.5) && cerca(c, B[0], 1.5);
  const res: Cruce[] = [];
  for (let i = 0; i < cables.length; i++) {
    for (let j = i + 1; j < cables.length; j++) {
      const A = cables[i].pts;
      const B = cables[j].pts;
      if (juntos(cables[i], cables[j])) continue;
      const g = grilla(B);
      let ultimo: Punto | null = null;
      for (let k = 1; k < A.length; k++) {
        const cand = new Set([...cercanos(g, A[k - 1]), ...cercanos(g, A[k])]);
        for (const l of [...cand].sort((x, y) => x - y)) {
          const c = corte(A[k - 1], A[k], B[l - 1], B[l]);
          // un mismo cruce puede caer justo entre dos muestras: se cuenta una vez
          if (!c || (ultimo && Math.hypot(c.x - ultimo.x, c.y - ultimo.y) < 6) || sigue(A, B, c) || sigue(B, A, c)) continue;
          ultimo = c;
          const a1 = Math.atan2(A[k].y - A[k - 1].y, A[k].x - A[k - 1].x);
          const a2 = Math.atan2(B[l].y - B[l - 1].y, B[l].x - B[l - 1].x);
          let ang = Math.abs(((a1 - a2) * 180) / Math.PI) % 180;
          if (ang > 90) ang = 180 - ang;
          res.push({ a: i, b: j, donde: c, angulo: ang });
        }
      }
    }
  }
  return res;
}

/** Ángulo entre dos segmentos, en grados (0 a 90): la misma cuenta que los cruces. */
function anguloEntre(a1: Punto, a2: Punto, b1: Punto, b2: Punto): number {
  const r = Math.abs(((Math.atan2(a2.y - a1.y, a2.x - a1.x) - Math.atan2(b2.y - b1.y, b2.x - b1.x)) * 180) / Math.PI) % 180;
  return r > 90 ? 180 - r : r;
}

/** El ángulo mínimo de un cruce: entre 45° y 135° las dos líneas se leen como dos (medio grado de tolerancia). */
export const ANGULO_MINIMO = 45;
/** Por debajo de 15°, con el grosor de los cables, se leen como una: eso ya es un problema. */
export const ANGULO_ILEGIBLE = 15;
const TOLERANCIA_DE_ANGULO = 0.5;

/**
 * Los puntos donde un cable dobla: la dirección de los `ventana` px de antes y la de los de después
 * difieren en `giro` grados o más. De cada giro queda un punto, el que más dobla (la esquina).
 */
export function quiebresDe(pts: Punto[], ventana = 6, giro = 30): Punto[] {
  const largos = [0];
  for (let k = 1; k < pts.length; k++) largos.push(largos[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y));
  const res: Punto[] = [];
  let atras = 0;
  let adelante = 0;
  let mejor: [number, Punto] | null = null;
  for (let k = 0; k < pts.length; k++) {
    while (atras < k && largos[k] - largos[atras + 1] >= ventana) atras++;
    adelante = Math.max(adelante, k);
    while (adelante < pts.length - 1 && largos[adelante] - largos[k] < ventana) adelante++;
    let d = 0;
    if (largos[k] - largos[atras] >= ventana && largos[adelante] - largos[k] >= ventana) {
      const [a, p, b] = [pts[atras], pts[k], pts[adelante]];
      d = ((Math.abs(Math.atan2(b.y - p.y, b.x - p.x) - Math.atan2(p.y - a.y, p.x - a.x)) * 180) / Math.PI) % 360;
      d = Math.min(d, 360 - d);
    }
    if (d >= giro) {
      if (!mejor || d > mejor[0]) mejor = [d, pts[k]];
    } else if (mejor) {
      res.push(mejor[1]);
      mejor = null;
    }
  }
  if (mejor) res.push(mejor[1]);
  return res;
}

function segmentoCercano(p: Punto, pts: Punto[], g: Map<string, number[]>): [number, number] {
  let mejor: [number, number] = [Infinity, 0];
  for (const i of cercanos(g, p)) {
    const d = distSeg(p, pts[i - 1], pts[i]);
    if (d < mejor[0] || (d === mejor[0] && i < mejor[1])) mejor = [d, i];
  }
  return mejor;
}

export interface Paralelas {
  a: number;
  b: number;
  largo: number;
  donde: Punto;
}

/**
 * Tramos donde dos cables de señales distintas corren casi paralelos (menos de `angulo` grados) a menos
 * de `minimo` px, sin tocarse, durante `largoMin` px o más: se confunden aunque no se encimen. Lo que
 * pasa a menos de `tol` px es un cruce o un encimado, y una corrida que llega a un cruce no cuenta.
 */
export function paralelasCercanas(cables: CableMuestreado[], minimo = 8, largoMin = 20, tol = 2, angulo = 20): Paralelas[] {
  const res: Paralelas[] = [];
  for (let i = 0; i < cables.length; i++) {
    for (let j = i + 1; j < cables.length; j++) {
      const A = cables[i];
      const B = cables[j];
      if (juntos(A, B) || A.pts.length < 2 || B.pts.length < 2) continue;
      const g = grilla(B.pts);
      let corrida = 0;
      let mejor = 0;
      let donde: Punto = A.pts[0];
      let desdeCruce = false;
      for (let k = 1; k < A.pts.length; k++) {
        const [p, q] = [A.pts[k - 1], A.pts[k]];
        const paso = Math.hypot(q.x - p.x, q.y - p.y);
        const [d, m] = segmentoCercano(q, B.pts, g);
        let paralelo = false;
        if (tol <= d && d < minimo && paso > 0) paralelo = Math.abs(anguloEntre(p, q, B.pts[m - 1], B.pts[m])) < angulo;
        if (paralelo) {
          corrida += paso;
          if (corrida > mejor && !desdeCruce) {
            mejor = corrida;
            donde = q;
          }
        } else {
          if (d < tol && corrida >= largoMin && mejor === corrida) mejor = 0;
          desdeCruce = d < tol;
          corrida = 0;
        }
      }
      if (mejor >= largoMin) res.push({ a: i, b: j, largo: Math.round(mejor), donde });
    }
  }
  return res;
}

/** Cables que no salen (o no llegan) derechos: en los `largo` px junto a la punta se apartan más de `desvio` px de la horizontal y de la vertical. */
export function puntasTorcidas(cables: CableMuestreado[], largo = 12, desvio = 1.5): [number, Punto][] {
  const res: [number, Punto][] = [];
  cables.forEach((c, i) => {
    for (const pts of [c.pts, [...c.pts].reverse()]) {
      if (pts.length < 2) continue;
      const o = pts[0];
      let recorrido = 0;
      let dx = 0;
      let dy = 0;
      for (let k = 1; k < pts.length; k++) {
        recorrido += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
        dx = Math.max(dx, Math.abs(pts[k].x - o.x));
        dy = Math.max(dy, Math.abs(pts[k].y - o.y));
        if (recorrido >= largo) break;
      }
      if (recorrido >= largo && Math.min(dx, dy) > desvio) res.push([i, o]);
    }
  });
  return res;
}

export type MotivoDeZona = 'cruces-juntos' | 'cruce-rasante' | 'cruce-en-puerto' | 'cruce-en-quiebre' | 'cruces-pegados' | 'paralelas-cercanas' | 'punta-torcida' | 'encimados' | 'cable-bajo-nodo' | 'quiebres-juntos';

/** Lo que ocupa un nodo en el lienzo. */
export interface CajaDeNodo {
  id: string;
  izq: number;
  arr: number;
  der: number;
  aba: number;
}

/**
 * Cables que pasan por debajo (o por encima) de un nodo: algún punto cae adentro de su caja, achicada
 * `margen` px de cada lado (los puertos van sobre el borde, o apenas adentro en R2). Una vez por nodo.
 */
export function cablesBajoNodos(cables: CableMuestreado[], nodos: CajaDeNodo[], margen = 3): [number, string, Punto][] {
  const res: [number, string, Punto][] = [];
  cables.forEach((c, i) => {
    for (const n of nodos) {
      const p = c.pts.find((p) => n.izq + margen < p.x && p.x < n.der - margen && n.arr + margen < p.y && p.y < n.aba - margen);
      if (p) res.push([i, n.id, p]);
    }
  });
  return res;
}

/**
 * Un lugar donde los cables se leen mal. Un **problema** es ilegible (muchos cruces juntos, un cruce de
 * menos de 15° o pegado a un puerto, dos cables encimados); un **aviso** se lee, pero peor (un cruce de
 * 15° a 45°, en un quiebre o pegado a otro cruce, dos paralelas muy cerca, una punta torcida).
 */
export interface ZonaCargada {
  motivo: MotivoDeZona;
  severidad: 'problema' | 'aviso';
  /** la clave del texto en la tabla del núcleo (python/motor_esquemas/textos/es_AR.json) */
  clave: string;
  donde: Punto;
  detalle: string;
}

export interface OpcionesZonas {
  /** radio en el que se cuentan los cruces amontonados */
  radio?: number;
  /** cuántos cruces se aceptan dentro de ese radio */
  maximo?: number;
  /** ángulo mínimo de un cruce, en grados */
  anguloMin?: number;
  /** distancia mínima de un cruce a un puerto */
  lejosDePuerto?: number;
  /** distancia mínima de un cruce a la esquina de un quiebre */
  lejosDeQuiebre?: number;
  /** distancia mínima entre dos cruces */
  entreCruces?: number;
  /** distancia mínima entre dos quiebres de señales distintas */
  entreQuiebres?: number;
}

const cerca = (p: Punto, q: Punto, d: number) => Math.hypot(p.x - q.x, p.y - q.y) < d;

/** Lugares con encuentros confusos: cruces amontonados, rasantes, pegados a un puerto, a un quiebre o a otro cruce. */
export function zonasCargadas(cables: CableMuestreado[], puertos: Punto[] = [], o: OpcionesZonas = {}): ZonaCargada[] {
  // tres cables que se cruzan entre sí dan tres cruces juntos, y a veces es lo mínimo posible: se marca
  // desde el cuarto
  const { radio = 24, maximo = 3, anguloMin = ANGULO_MINIMO, lejosDePuerto = 10, lejosDeQuiebre = 12, entreCruces = 8, entreQuiebres = 14 } = o;
  const cs = cruces(cables);
  const res: ZonaCargada[] = [];
  const usados = new Set<number>();
  cs.forEach((c, i) => {
    if (usados.has(i)) return;
    const juntosAca = cs.map((d, j) => ({ d, j })).filter(({ d }) => Math.hypot(d.donde.x - c.donde.x, d.donde.y - c.donde.y) <= radio);
    if (juntosAca.length > maximo) {
      juntosAca.forEach(({ j }) => usados.add(j));
      res.push({ motivo: 'cruces-juntos', severidad: 'problema', clave: 'zona.cruces_juntos', donde: c.donde, detalle: `${juntosAca.length} cruces en ${radio * 2} px` });
    }
  });
  const quiebres = cables.map((c) => quiebresDe(c.pts));
  for (const c of cs) {
    if (c.angulo < anguloMin - TOLERANCIA_DE_ANGULO) {
      const severidad = c.angulo < ANGULO_ILEGIBLE ? 'problema' : 'aviso';
      res.push({ motivo: 'cruce-rasante', severidad, clave: 'zona.cruce_rasante', donde: c.donde, detalle: `dos cables se cruzan a ${Math.round(c.angulo)}°` });
    }
    if (puertos.some((p) => Math.hypot(p.x - c.donde.x, p.y - c.donde.y) < lejosDePuerto)) res.push({ motivo: 'cruce-en-puerto', severidad: 'problema', clave: 'zona.cruce_en_puerto', donde: c.donde, detalle: 'dos cables se cruzan pegados a un puerto' });
    if ([...quiebres[c.a], ...quiebres[c.b]].some((q) => cerca(q, c.donde, lejosDeQuiebre))) res.push({ motivo: 'cruce-en-quiebre', severidad: 'aviso', clave: 'zona.cruce_en_quiebre', donde: c.donde, detalle: 'dos cables se cruzan en un quiebre: no se ve si dobla o sigue' });
  }
  // dos quiebres de señales distintas pegados: las dos diagonales (o curvas) se leen como una
  const vistos = new Set<string>();
  cables.forEach((a, i) =>
    cables.forEach((b, j) => {
      if (j <= i || juntos(a, b)) return;
      for (const p of quiebres[i]) for (const q of quiebres[j]) {
        const k = `${Math.round(p.x)},${Math.round(p.y)}`;
        if (cerca(p, q, entreQuiebres) && !vistos.has(k)) {
          vistos.add(k);
          res.push({ motivo: 'quiebres-juntos', severidad: 'aviso', clave: 'zona.quiebres_juntos', donde: p, detalle: `dos cables doblan a menos de ${entreQuiebres} px uno del otro` });
        }
      }
    }),
  );
  const pegados = new Set<number>();
  cs.forEach((c, i) => {
    if (pegados.has(i)) return;
    // los cables de una misma señal comparten tramo: dos cruces entre las mismas señales son uno
    const grupo = cs.map((d, j) => ({ d, j })).filter(({ d, j }) => j === i || cerca(d.donde, c.donde, entreCruces));
    const distintos = new Set(grupo.map(({ d }) => [cables[d.a].senal, cables[d.b].senal].sort().join('\u0000')));
    if (distintos.size > 1) {
      grupo.forEach(({ j }) => pegados.add(j));
      res.push({ motivo: 'cruces-pegados', severidad: 'aviso', clave: 'zona.cruces_pegados', donde: c.donde, detalle: `${distintos.size} cruces a menos de ${entreCruces} px: se leen como uno` });
    }
  });
  return res;
}

/**
 * Todas las reglas de legibilidad sobre los cables de un esquema. `rectos`: los cables son rectos con
 * quiebres (R2); ahí además dos cables de señales distintas nunca van encimados y cada cable sale y
 * llega derecho a su puerto. `nodos`: ningún cable pasa por debajo de uno.
 */
export function revisarCables(cables: CableMuestreado[], puertos: Punto[], rectos: boolean, nodos: CajaDeNodo[] = []): ZonaCargada[] {
  const res = zonasCargadas(cables, puertos);
  for (const [, nodo, p] of cablesBajoNodos(cables, nodos)) res.push({ motivo: 'cable-bajo-nodo', severidad: 'problema', clave: 'zona.cable_bajo_nodo', donde: p, detalle: `un cable pasa por debajo de «${nodo}»` });
  if (rectos) {
    for (const e of encimados(cables)) res.push({ motivo: 'encimados', severidad: 'problema', clave: 'zona.encimados', donde: e.donde, detalle: `dos cables corren encimados ${e.largo} px` });
    for (const [, punta] of puntasTorcidas(cables)) res.push({ motivo: 'punta-torcida', severidad: 'aviso', clave: 'zona.punta_torcida', donde: punta, detalle: 'un cable dobla a menos de 12 px de su puerto' });
  }
  for (const x of paralelasCercanas(cables)) res.push({ motivo: 'paralelas-cercanas', severidad: 'aviso', clave: 'zona.paralelas_cercanas', donde: x.donde, detalle: `dos cables corren casi paralelos a menos de 8 px durante ${x.largo} px` });
  return res;
}
