// Cables de las pieles redondeadas: curvas de Bézier que salen y entran perpendiculares al borde.

export interface Puerto {
  x: number;
  y: number;
  /** dirección de salida (o de llegada): (1,0) a la derecha, (0,1) hacia abajo */
  dx: number;
  dy: number;
}

/** Recorrido SVG de un cable entre un punto de salida y un aro de llegada. */
export function curva(o: Puerto, l: Puerto, separacion = 6, separacionLlegada = separacion): string {
  const a = { x: o.x + o.dx * separacion, y: o.y + o.dy * separacion };
  const b = { x: l.x - l.dx * separacionLlegada, y: l.y - l.dy * separacionLlegada };
  // los puntos de control no pueden pasar del otro extremo en la dirección de avance: si no, con capas
  // muy juntas y mucho desnivel, la curva se pasa de largo y roza la tarjeta de al lado
  const avance = (b.x - a.x) * o.dx + (b.y - a.y) * o.dy;
  const k0 = Math.max(36, Math.hypot(b.x - a.x, b.y - a.y) * 0.42);
  const k = avance > 0 ? Math.min(k0, Math.max(10, avance * 0.6)) : k0;
  const r = (v: number) => Math.round(v * 10) / 10;
  return `M${r(a.x)} ${r(a.y)} C${r(a.x + o.dx * k)} ${r(a.y + o.dy * k)} ${r(b.x - l.dx * k)} ${r(b.y - l.dy * k)} ${r(b.x)} ${r(b.y)}`;
}

/** Un paso: el cable entra por `ent` y sale derecho por `sal` (cruza una capa intermedia). */
export interface Paso {
  ent: Puerto;
  sal: Puerto;
}

/** Cable que atraviesa capas intermedias: curvas entre capas y tramos rectos dentro de cada paso. */
export function recorrido(o: Puerto, pasos: Paso[], l: Puerto, separacion = 6): string {
  if (!pasos.length) return curva(o, l, separacion);
  const r = (v: number) => Math.round(v * 10) / 10;
  let d = curva(o, pasos[0].ent, separacion, 0);
  pasos.forEach((p, i) => {
    d += ` L${r(p.sal.x)} ${r(p.sal.y)}`;
    const sig = pasos[i + 1]?.ent ?? l;
    d += ' ' + curva(p.sal, sig, 0, i + 1 < pasos.length ? 0 : separacion).replace(/^M[^C]*/, '');
  });
  return d;
}

// ---------------------------------------------------------------- R2: cables rectos con quiebres a 45°

export interface Punto {
  x: number;
  y: number;
}

/**
 * Algoritmo del borde izquierdo (diseño de circuitos): reparte intervalos en la menor cantidad de vías
 * sin que dos intervalos de la misma vía se toquen. Devuelve la vía de cada intervalo y cuántas hay.
 */
export function asignarVias(intervalos: { ini: number; fin: number }[], holgura = 6): { via: number[]; cantidad: number } {
  const orden = intervalos.map((_, i) => i).sort((a, b) => Math.min(intervalos[a].ini, intervalos[a].fin) - Math.min(intervalos[b].ini, intervalos[b].fin));
  const finDeVia: number[] = [];
  const via: number[] = new Array(intervalos.length).fill(0);
  for (const i of orden) {
    const ini = Math.min(intervalos[i].ini, intervalos[i].fin);
    const fin = Math.max(intervalos[i].ini, intervalos[i].fin);
    let k = finDeVia.findIndex((f) => f + holgura < ini);
    if (k < 0) {
      k = finDeVia.length;
      finDeVia.push(fin);
    } else finDeVia[k] = fin;
    via[i] = k;
  }
  return { via, cantidad: finDeVia.length };
}

/**
 * Como `asignarVias`, con la regla de R2 de no encimar paralelas: si un cable llega por la misma
 * columna por donde sale otro (de otra señal), el que llega cambia de carril más adelante que el que
 * sale. Si no, el tramo final de uno correría sobre el inicial del otro. El que no cumple pasa a un
 * carril nuevo, más adelante que todos.
 */
export function asignarViasSinEncimar(intervalos: { ini: number; fin: number; senal?: string }[], holgura = 6, tol = 3): { via: number[]; cantidad: number } {
  const { via, cantidad } = asignarVias(intervalos, holgura);
  let n = cantidad;
  for (let vuelta = 0; vuelta < intervalos.length; vuelta++) {
    let cambio = false;
    intervalos.forEach((a, i) =>
      intervalos.forEach((b, j) => {
        if (i === j || (a.senal !== undefined && a.senal === b.senal)) return;
        // a llega por la columna donde sale b: a tiene que cambiar de carril después que b
        if (Math.abs(a.fin - b.ini) < tol && via[i] <= via[j]) {
          via[i] = n++;
          cambio = true;
        }
      }),
    );
    if (!cambio) break;
  }
  return { via, cantidad: n };
}

/**
 * Como `asignarViasSinEncimar`, pero eligiendo el orden de los carriles que deja menos cruces (en prueba,
 * con el trazo «recto»). Cada tramo baja (o avanza) por la columna donde sale (`ini`), corre por su carril
 * y sigue por la columna donde llega (`fin`). Si el carril de i va antes que el de j, la columna de
 * salida de j cruza el carril de i cuando cae dentro de su recorrido, y la de llegada de i cruza el de j
 * cuando cae dentro del de j. Para cada par se cuenta lo que cuesta cada orden; los tramos se insertan uno
 * por uno donde suman menos cruces, y después se apilan: un tramo va en el primer carril después de los
 * que van antes que él y se le enciman. La regla de no encimar paralelas manda sobre todo lo demás.
 */
export function asignarViasSinCruces(intervalos: { ini: number; fin: number; senal?: string }[], holgura = 6, tol = 3): { via: number[]; cantidad: number } {
  const n = intervalos.length;
  const lo = intervalos.map((x) => Math.min(x.ini, x.fin));
  const hi = intervalos.map((x) => Math.max(x.ini, x.fin));
  const dentro = (v: number, k: number) => v > lo[k] + 0.5 && v < hi[k] - 0.5;
  const misma = (i: number, j: number) => intervalos[i].senal !== undefined && intervalos[i].senal === intervalos[j].senal;
  /** lo que cuesta que el carril de i vaya antes que el de j */
  const costo = (i: number, j: number) => {
    if (misma(i, j)) return 0;
    // i llega por la columna donde sale j: si i fuera antes, sus columnas correrían encimadas
    if (Math.abs(intervalos[i].fin - intervalos[j].ini) < tol) return 1000;
    return (dentro(intervalos[j].ini, i) ? 1 : 0) + (dentro(intervalos[i].fin, j) ? 1 : 0);
  };
  const orden: number[] = [];
  const porInicio = Array.from({ length: n }, (_, i) => i).sort((a, b) => lo[a] - lo[b] || a - b);
  for (const i of porInicio) {
    let mejor = 0;
    let menor = Infinity;
    for (let pos = 0; pos <= orden.length; pos++) {
      let c = 0;
      for (let k = 0; k < orden.length; k++) c += k < pos ? costo(orden[k], i) : costo(i, orden[k]);
      if (c < menor) {
        menor = c;
        mejor = pos;
      }
    }
    orden.splice(mejor, 0, i);
  }
  const via = new Array<number>(n).fill(0);
  // un tramo que casi no cambia de altura (menos de 6 px) va derecho: no ocupa carril
  const derecho = (k: number) => hi[k] - lo[k] < 6;
  const seEnciman = (i: number, j: number) =>
    !derecho(i) && !derecho(j) && (!(hi[i] + holgura < lo[j] || hi[j] + holgura < lo[i]) || Math.abs(intervalos[i].fin - intervalos[j].ini) < tol || Math.abs(intervalos[j].fin - intervalos[i].ini) < tol);
  orden.forEach((i, k) => {
    for (const j of orden.slice(0, k)) if (seEnciman(i, j) && !misma(i, j)) via[i] = Math.max(via[i], via[j] + 1);
  });
  const usados = via.filter((_, k) => !derecho(k));
  return { via, cantidad: usados.length ? Math.max(...usados) + 1 : 0 };
}

/**
 * Quiebres de un tramo recto entre `a` y `b`: avanza por el eje principal hasta la vía, cambia de
 * carril con dos chaflanes a 45° y sigue hasta `b`. Devuelve los puntos intermedios y `b`.
 * `horizontal`: el eje principal es x (modo horizontal); si no, es y.
 */
export function quiebres(a: Punto, b: Punto, via: number, horizontal: boolean, chaflan = 8): Punto[] {
  const P = (u: number, w: number): Punto => (horizontal ? { x: u, y: w } : { x: w, y: u });
  const [ua, wa, ub, wb] = horizontal ? [a.x, a.y, b.x, b.y] : [a.y, a.x, b.y, b.x];
  const dw = wb - wa;
  if (Math.abs(dw) < 1) return [b];
  const c = Math.min(chaflan, Math.abs(dw) / 2, Math.abs(via - ua), Math.abs(ub - via));
  const s = Math.sign(dw);
  return [P(via - c, wa), P(via, wa + s * c), P(via, wb - s * c), P(via + c, wb), b];
}

/**
 * Recorrido SVG de una poligonal con las esquinas a tono con la piel: redondas (arcos de radio `r`),
 * cortadas a 45° (chaflán de `r`, la piel técnica) o rectas. El radio se achica donde el tramo es corto:
 * en los tramos de las puntas se puede usar entero, en los del medio hasta la mitad.
 */
export function esquinas(puntos: Punto[], r: number, forma: 'redondas' | 'suaves' | 'chaflan' | 'rectas'): string {
  const p = puntos.filter((x, i) => i === 0 || Math.hypot(x.x - puntos[i - 1].x, x.y - puntos[i - 1].y) > 0.01);
  if (forma === 'rectas' || p.length < 3) return poligonal(p);
  const f = (v: number) => Math.round(v * 10) / 10;
  const P = (x: Punto) => `${f(x.x)} ${f(x.y)}`;
  let d = `M${P(p[0])}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, v, b] = [p[i - 1], p[i], p[i + 1]];
    const d1 = Math.hypot(v.x - a.x, v.y - a.y);
    const d2 = Math.hypot(b.x - v.x, b.y - v.y);
    const u1 = { x: (v.x - a.x) / d1, y: (v.y - a.y) / d1 };
    const u2 = { x: (b.x - v.x) / d2, y: (b.y - v.y) / d2 };
    // «suaves»: el radio crece con el tramo recto más largo que llega a la esquina (un 20 %, hasta 1,5 veces
    // el pedido), así después de una recta larga no se ve un codo
    const radio = forma === 'suaves' ? Math.min(1.5 * r, Math.max(r, 0.2 * Math.max(d1, d2))) : r;
    const rr = Math.min(radio, i === 1 ? d1 : d1 / 2, i === p.length - 2 ? d2 : d2 / 2);
    const p1 = { x: v.x - u1.x * rr, y: v.y - u1.y * rr };
    const p2 = { x: v.x + u2.x * rr, y: v.y + u2.y * rr };
    d += ` L${P(p1)}`;
    // 0,552: la cúbica que mejor copia un cuarto de circunferencia
    // «suaves»: los puntos de control van más cerca de la esquina (0,8 del radio): la curvatura arranca casi
    // en cero y crece de a poco, sin el codo de pasar de una recta a un arco de golpe
    const h = forma === 'suaves' ? 0.8 : 0.552;
    if (forma === 'redondas' || forma === 'suaves') d += ` C${P({ x: p1.x + u1.x * rr * h, y: p1.y + u1.y * rr * h })} ${P({ x: p2.x - u2.x * rr * h, y: p2.y - u2.y * rr * h })} ${P(p2)}`;
    else d += ` L${P(p2)}`;
  }
  return `${d} L${P(p[p.length - 1])}`;
}

/**
 * Flechas a lo largo de una poligonal, para que se lea hacia dónde va: puntas en cada tramo del medio
 * (los de las puntas se saltean), repartidas cada `cada` píxeles y lejos de las esquinas (`margen`).
 * `desfase` (0 a 1) corre las flechas medio paso: dos vueltas paralelas no las ponen a la par.
 */
export function flechasEn(puntos: Punto[], cada = 70, margen = 14, desfase = 0): string {
  const f = (v: number) => Math.round(v * 10) / 10;
  const partes: string[] = [];
  for (let i = 1; i < puntos.length - 2; i++) {
    const [a, b] = [puntos[i], puntos[i + 1]];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    const util = L - 2 * margen;
    if (util < 12) continue;
    const n = Math.max(1, Math.round(util / cada));
    const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    for (let j = 0; j < n; j++) {
      const t = margen + (util * (j + 0.5 + desfase)) / n;
      if (t > margen + util) continue;
      const p = { x: a.x + u.x * t + u.x * 2.25, y: a.y + u.y * t + u.y * 2.25 };
      const w1 = { x: p.x - u.x * 4.5 - u.y * 4, y: p.y - u.y * 4.5 + u.x * 4 };
      const w2 = { x: p.x - u.x * 4.5 + u.y * 4, y: p.y - u.y * 4.5 - u.x * 4 };
      partes.push(`M${f(w1.x)} ${f(w1.y)} L${f(p.x)} ${f(p.y)} L${f(w2.x)} ${f(w2.y)}`);
    }
  }
  return partes.join(' ');
}

/** Recorrido SVG de una poligonal. */
export function poligonal(puntos: Punto[]): string {
  const r = (v: number) => Math.round(v * 10) / 10;
  return puntos.map((p, i) => `${i ? 'L' : 'M'}${r(p.x)} ${r(p.y)}`).join(' ');
}

// ---------------------------------------------------------------- curva de transición (R3)

/** Cuántos tramos rectos tiene una curva de transición dibujada. */
export const TRAMOS_DE_TRANSICION = 24;
/** El radio de curvatura más chico que se acepta en una curva de transición, en píxeles. */
export const RADIO_MINIMO = 36;

/**
 * Una curva de transición de (u0, w0) a (u1, w1), con el avance en u: la altura sigue
 * w = w0 + Δw·(6s⁵ − 15s⁴ + 10s³), con s de 0 a 1. Sale y llega derecha (pendiente cero) y además con
 * curvatura cero: pasa de la recta a la curva de a poco, como las curvas de transición de las rutas,
 * sin codos. Devuelve los puntos después del primero.
 */
export function transicion(u0: number, w0: number, u1: number, w1: number, horizontal: boolean, n = TRAMOS_DE_TRANSICION): Punto[] {
  const res: Punto[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = u0 + (u1 - u0) * t;
    const w = w0 + (w1 - w0) * (t * t * t * (10 + t * (6 * t - 15)));
    res.push(horizontal ? { x: u, y: w } : { x: w, y: u });
  }
  return res;
}

/** El radio mínimo de una curva después de (o antes de) un tramo recto: crece con su largo (un 25 %). */
export const radioMinimoTras = (recto: number): number => Math.max(RADIO_MINIMO, 0.25 * recto);

/** El radio de curvatura más chico de una curva de transición que avanza `largo` y sube `alto`. */
export function radioDeTransicion(largo: number, alto: number): number {
  if (alto < 1e-9) return Infinity;
  let maximo = 0;
  for (let i = 0; i <= 64; i++) {
    const s = i / 64;
    const d1 = (alto / largo) * (30 * s ** 4 - 60 * s ** 3 + 30 * s ** 2);
    const d2 = (alto / (largo * largo)) * (120 * s ** 3 - 180 * s ** 2 + 60 * s);
    maximo = Math.max(maximo, Math.abs(d2) / (1 + d1 * d1) ** 1.5);
  }
  return maximo > 0 ? 1 / maximo : Infinity;
}

/** El largo que necesita una curva de transición que sube `alto` para no bajar de `radio`. */
export function largoParaRadio(alto: number, radio = RADIO_MINIMO): number {
  if (alto < 1) return 0;
  let [lo, hi] = [1, 1];
  while (radioDeTransicion(hi, alto) < radio) hi *= 2;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (radioDeTransicion(m, alto) < radio) lo = m;
    else hi = m;
  }
  return hi;
}

// ---------------------------------------------------------------- carriles con aire (trazo «recto»)

/** Separación de base entre carriles y distancia mínima entre dos quiebres de señales distintas. */
export const ENTRE_CARRILES = 16;
export const ENTRE_QUIEBRES = 14;
/** Aire entre un cruce y el quiebre más cercano, además de lo que ocupa el quiebre. */
export const AIRE_DE_CRUCE = 12;

/**
 * Las separaciones entre los carriles de un hueco (en el orden de los carriles: del borde al primero,
 * entre cada par y del último al otro borde). De base son 16 px; se agrandan donde hace falta:
 * · si el carril de un cable cruza la columna por donde otro baja (o sube) hasta su propio carril, el
 *   cruce queda a la distancia entre los dos carriles del quiebre del otro: tiene que ser al menos lo que
 *   ocupa el quiebre (`esquina`: el chaflán o el radio) más 12 px, así no se confunde si dobla o sigue;
 * · dos quiebres de señales distintas quedan a 14 px o más (escalonados, no en diagonales pegadas).
 * Los tramos casi derechos (menos de 6 px) no doblan y no cuentan.
 */
export function separaciones(intervalos: { ini: number; fin: number; senal?: string }[], via: number[], cantidad: number, esquina: number): number[] {
  if (cantidad <= 0) return [ENTRE_CARRILES];
  const lejos = esquina + AIRE_DE_CRUCE;
  const pide: number[][] = Array.from({ length: cantidad }, () => new Array<number>(cantidad).fill(0));
  const derecho = (k: number) => Math.abs(intervalos[k].fin - intervalos[k].ini) < 6;
  const dentro = (v: number, k: number) => Math.min(intervalos[k].ini, intervalos[k].fin) + 0.5 < v && v < Math.max(intervalos[k].ini, intervalos[k].fin) - 0.5;
  intervalos.forEach((_, i) =>
    intervalos.forEach((__, j) => {
      if (via[i] >= via[j] || derecho(i) || derecho(j)) return;
      if (intervalos[i].senal !== undefined && intervalos[i].senal === intervalos[j].senal) return;
      // i va en el carril de antes (más cerca de donde salen), j en uno de después
      let necesita = 0;
      if (dentro(intervalos[j].ini, i)) necesita = lejos; // j baja por su columna y cruza el carril de i
      if (dentro(intervalos[i].fin, j)) necesita = lejos; // i sigue por su columna y cruza el carril de j
      for (const a of [intervalos[i].ini, intervalos[i].fin])
        for (const b of [intervalos[j].ini, intervalos[j].fin]) {
          const d = Math.abs(a - b);
          if (d < ENTRE_QUIEBRES) necesita = Math.max(necesita, Math.sqrt(ENTRE_QUIEBRES ** 2 - d * d));
        }
      pide[via[i]][via[j]] = Math.max(pide[via[i]][via[j]], necesita);
    }),
  );
  const gaps = [ENTRE_CARRILES];
  const posicion = [ENTRE_CARRILES];
  for (let k = 1; k < cantidad; k++) {
    let g = ENTRE_CARRILES;
    for (let a = 0; a < k; a++) g = Math.max(g, pide[a][k] - (posicion[k - 1] - posicion[a]));
    gaps.push(g);
    posicion.push(posicion[k - 1] + g);
  }
  gaps.push(ENTRE_CARRILES);
  return gaps;
}

// ---------------------------------------------------------------- curvas escalonadas (R3)

/** Una curva de un hueco: va derecha de `desde` a `u0` a la altura w0, hace la S hasta `u1` y sigue derecha
 * hasta `hasta` a la altura w1 (u avanza con el flujo; w es la otra coordenada). */
export interface CurvaDeHueco {
  senal: string;
  desde: number;
  u0: number;
  u1: number;
  hasta: number;
  w0: number;
  w1: number;
}

/** El ángulo con que se busca que se crucen dos curvas de un hueco. */
export const ANGULO_DE_CRUCE_BUSCADO = 45;

function lineaDeCurva(c: CurvaDeHueco): Punto[] {
  const pts: Punto[] = [{ x: c.desde, y: c.w0 }];
  if (c.u0 > c.desde + 0.5) pts.push({ x: c.u0, y: c.w0 });
  if (Math.abs(c.w1 - c.w0) >= 1 && c.u1 > c.u0) pts.push(...transicion(c.u0, c.w0, c.u1, c.w1, true));
  else pts.push({ x: c.u1, y: c.w1 });
  if (c.hasta > c.u1 + 0.5) pts.push({ x: c.hasta, y: c.w1 });
  return pts;
}

/** Los ángulos (0 a 90°) con que se cruzan dos poligonales. */
function angulosDeCruce(A: Punto[], B: Punto[]): number[] {
  const res: number[] = [];
  let ultimo: Punto | null = null;
  for (let k = 1; k < A.length; k++) {
    for (let l = 1; l < B.length; l++) {
      const [p1, p2, p3, p4] = [A[k - 1], A[k], B[l - 1], B[l]];
      const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
      if (Math.abs(d) < 1e-9) continue;
      const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
      const s = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
      if (t < 0 || t > 1 || s < 0 || s > 1) continue;
      const c = { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
      // un mismo cruce puede caer justo entre dos tramos: se cuenta una vez
      if (ultimo && Math.hypot(c.x - ultimo.x, c.y - ultimo.y) < 6) continue;
      ultimo = c;
      let a = Math.abs(((Math.atan2(p2.y - p1.y, p2.x - p1.x) - Math.atan2(p4.y - p3.y, p4.x - p3.x)) * 180) / Math.PI) % 180;
      if (a > 90) a = 180 - a;
      res.push(a);
    }
  }
  return res;
}

/** Cuántos cruces hay entre las curvas (de señales distintas) y cuánto les falta, sumado, para llegar al
 * ángulo buscado. */
function medirCruces(curvas: CurvaDeHueco[]): { cruces: number; falta: number; peor: [number, number, number] | null } {
  const lineas = curvas.map(lineaDeCurva);
  let cruces = 0;
  let falta = 0;
  let peor: [number, number, number] | null = null;
  for (let i = 0; i < curvas.length; i++) {
    for (let j = i + 1; j < curvas.length; j++) {
      if (curvas[i].senal === curvas[j].senal) continue;
      for (const a of angulosDeCruce(lineas[i], lineas[j])) {
        cruces++;
        falta += Math.max(0, ANGULO_DE_CRUCE_BUSCADO - a);
        if (a < ANGULO_DE_CRUCE_BUSCADO && (!peor || a < peor[2])) peor = [i, j, a];
      }
    }
  }
  return { cruces, falta, peor };
}

/**
 * Escalona las curvas de un hueco que se cruzan casi paralelas. Dos S con desniveles parecidos que cambian
 * de orden se cruzan rasantes (a pocos grados) en medio del hueco y no se lee cuál es cuál. Una de las dos
 * termina su curva antes y la otra la empieza después: así se cruzan donde una está empinada y la otra casi
 * derecha. Se prueba de a un décimo de la curva más corta (hasta la mitad), con cada una de las dos
 * adelante, y se queda el corrimiento más chico que llega al ángulo buscado sin sumar cruces; si ninguno
 * llega, el que más se le acerca. Devuelve las curvas con su nuevo u0 y u1.
 */
export function escalonarCurvas(curvas: CurvaDeHueco[]): CurvaDeHueco[] {
  let res = curvas.map((c) => ({ ...c }));
  let medida = medirCruces(res);
  for (let vuelta = 0; medida.peor && vuelta < 2 * curvas.length; vuelta++) {
    const [i, j] = medida.peor;
    const largo = Math.min(res[i].u1 - res[i].u0, res[j].u1 - res[j].u0);
    let mejor: { curvas: CurvaDeHueco[]; medida: ReturnType<typeof medirCruces> } | null = null;
    let resuelto: { curvas: CurvaDeHueco[]; medida: ReturnType<typeof medirCruces> } | null = null;
    for (let k = 1; k <= 5 && !resuelto; k++) {
      const corre = (largo * k) / 10;
      for (const [antes, despues] of [[i, j], [j, i]]) {
        const cand = res.map((c) => ({ ...c }));
        cand[antes].u1 -= corre;
        cand[despues].u0 += corre;
        const m = medirCruces(cand);
        if (m.cruces > medida.cruces || m.falta >= medida.falta - 1e-9) continue;
        if (!mejor || m.falta < mejor.medida.falta - 1e-9) mejor = { curvas: cand, medida: m };
        if (parResuelto(cand, i, j) && (!resuelto || m.falta < resuelto.medida.falta - 1e-9)) resuelto = { curvas: cand, medida: m };
      }
    }
    const elegido = resuelto ?? mejor;
    if (!elegido) break;
    res = elegido.curvas;
    medida = elegido.medida;
  }
  return res;
}

/** Si dos curvas ya no se cruzan, o se cruzan con el ángulo buscado. */
function parResuelto(curvas: CurvaDeHueco[], i: number, j: number): boolean {
  return angulosDeCruce(lineaDeCurva(curvas[i]), lineaDeCurva(curvas[j])).every((a) => a >= ANGULO_DE_CRUCE_BUSCADO);
}
