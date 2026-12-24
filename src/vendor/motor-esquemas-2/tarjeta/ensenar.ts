// Para enseñar con el esquema: lo que hace falta para mostrar cómo se mueve un cálculo.
// · Un dato con `ajuste` se arrastra de costado (6 px por paso) o se cambia con las flechas del teclado;
//   el esquema recalcula lo que depende de él (lo que se puede resolver con números) y avisa a la app.
// · Mientras se arrastra, en lo que depende del dato se ven los números en lugar de los símbolos.
// · Al pasar el mouse por un símbolo se iluminan todos sus usos: su dato o tarjeta, sus cables y cada
//   lugar de las ecuaciones donde aparece.
// Las ideas vienen del motor que se hizo en paralelo (rama motor-paralelo); el código es de este motor.

import type { Nodo } from '../notacion/arbol';
import { expandir, type Elecciones } from '../notacion/convenciones';
import { dibujarNodo } from '../notacion/render';

/** Píxeles de arrastre por cada paso del dato. */
export const PIXELES_POR_PASO = 6;

export interface Ajuste {
  min: number;
  max: number;
  paso: number;
}

/** Un valor dentro del rango y redondeado al paso (sin errores de coma flotante: 0,1 + 0,2 = 0,3). */
export function acotar(x: number, a: Ajuste): number {
  const k = Math.round((x - a.min) / a.paso);
  const decimales = Math.max(0, -Math.floor(Math.log10(a.paso) + 1e-9)) + 2;
  const v = Number((a.min + k * a.paso).toFixed(decimales));
  return Math.min(a.max, Math.max(a.min, v));
}

/** Lo que depende (directa o indirectamente) de un nodo, según las entradas de cada tarjeta. */
export function dependientes(tarjetas: { id: string; entradas: { de: string }[] }[], id: string): Set<string> {
  const res = new Set<string>();
  const pendientes = [id];
  while (pendientes.length) {
    const x = pendientes.pop()!;
    for (const t of tarjetas) if (!res.has(t.id) && t.entradas.some((e) => e.de === x)) {
      res.add(t.id);
      pendientes.push(t.id);
    }
  }
  return res;
}

/** Lo que un nodo usa y lo que lo usa directamente. */
export function vecinos(tarjetas: { id: string; entradas: { de: string }[] }[], id: string): { usa: string[]; loUsan: string[] } {
  const t = tarjetas.find((x) => x.id === id);
  return { usa: t ? [...new Set(t.entradas.map((e) => e.de))] : [], loUsan: tarjetas.filter((x) => x.entradas.some((e) => e.de === id)).map((x) => x.id) };
}

/**
 * Marca con `data-uso` cada lugar de una ecuación dibujada donde aparece el símbolo de una entrada: se
 * dibuja el símbolo solo y se busca el mismo dibujo dentro de la ecuación (así coincide con lo que se ve,
 * con las notaciones elegidas). Un símbolo ya marcado no se vuelve a mirar por dentro.
 */
export function marcarUsos(ecuacion: HTMLElement, entradas: { de: string; simbolo: Nodo }[], elecciones: Elecciones): void {
  // cada símbolo dibujado solo; si es una fila (ΣJ), también la secuencia de sus piezas, que dentro de la
  // ecuación pueden ir sueltas entre otras. Los más grandes primero: q_tot antes que q
  const buscados = entradas
    .map((e) => {
      const solo = dibujarNodo(expandir(e.simbolo, elecciones));
      const piezas = solo.classList.contains('m-fila') && solo.children.length > 1 ? [...solo.children].map((h) => h.outerHTML) : null;
      return { de: e.de, html: solo.outerHTML, piezas };
    })
    .sort((a, b) => b.html.length - a.html.length);
  const recorrer = (x: Element) => {
    const hijos = [...x.children];
    for (let i = 0; i < hijos.length; i++) {
      const h = hijos[i];
      if (!(h instanceof HTMLElement)) continue;
      const b = buscados.find((s) => s.html === h.outerHTML);
      if (b) {
        h.dataset.uso = b.de;
        continue;
      }
      // una secuencia de hermanos igual a las piezas del símbolo: se envuelven en un span marcado
      const sec = buscados.find((s) => s.piezas && s.piezas.every((ph, k) => hijos[i + k]?.outerHTML === ph));
      if (sec) {
        const env = document.createElement('span');
        env.className = 'm-uso';
        env.dataset.uso = sec.de;
        h.before(env);
        env.append(...hijos.slice(i, i + sec.piezas!.length));
        i += sec.piezas!.length - 1;
        continue;
      }
      recorrer(h);
    }
  };
  recorrer(ecuacion);
}

// ---------------------------------------------------------------- oscilador
// Un dato que se mueve solo entre dos valores, para ver cómo cambia todo lo que depende de él (como los
// deslizadores animados de los graficadores o el LFO de un sintetizador).

export type ModoOscilador = 'ida-y-vuelta' | 'repetir' | 'una-vez' | 'onda';
export const MODOS_OSCILADOR: [ModoOscilador, string][] = [
  ['ida-y-vuelta', 'Ida y vuelta'],
  ['repetir', 'Repetir'],
  ['una-vez', 'Una vez'],
  ['onda', 'Onda'],
];

export interface OpcionesOscilador {
  min: number;
  max: number;
  /** segundos de una vuelta completa */
  periodo: number;
  modo: ModoOscilador;
  /** de 0 a 1: dónde arranca dentro de la vuelta */
  fase?: number;
  paso?: number;
}

/** El valor a los `t` segundos: triangular, diente de sierra, una pasada o seno. */
export function valorOscilante(t: number, o: OpcionesOscilador): number {
  const u = t / Math.max(1e-6, o.periodo) + (o.fase ?? 0);
  const f = u - Math.floor(u);
  const k = o.modo === 'repetir' ? f : o.modo === 'una-vez' ? Math.min(1, Math.max(0, u)) : o.modo === 'onda' ? (1 - Math.cos(2 * Math.PI * u)) / 2 : f < 0.5 ? 2 * f : 2 - 2 * f;
  const x = o.min + k * (o.max - o.min);
  return o.paso ? acotar(x, { min: o.min, max: o.max, paso: o.paso }) : x;
}

/** La fase en la que el oscilador pasa por `x` subiendo: arranca desde el valor de ahora, sin saltos. */
export function faseDe(x: number, o: Omit<OpcionesOscilador, 'fase'>): number {
  const k = o.max > o.min ? Math.min(1, Math.max(0, (x - o.min) / (o.max - o.min))) : 0;
  if (o.modo === 'repetir' || o.modo === 'una-vez') return k;
  if (o.modo === 'onda') return Math.acos(1 - 2 * k) / (2 * Math.PI);
  return k / 2;
}

export interface Oscilador {
  readonly activo: boolean;
  parar(): void;
  /** otra velocidad, sin saltar */
  ponerPeriodo(segundos: number): void;
}

/**
 * Mueve un valor: llama a `mover(x, false)` en cada cuadro y a `mover(x, true)` al parar (o al terminar,
 * en «una vez»). `desde` es el valor de ahora.
 */
export function crearOscilador(desde: number, o: Omit<OpcionesOscilador, 'fase'>, mover: (x: number, fin: boolean) => void, alTerminar?: () => void): Oscilador {
  const op: OpcionesOscilador = { ...o, fase: faseDe(desde, o) };
  let t0 = performance.now();
  let activo = true;
  let ultimo = desde;
  let cuadro = 0;
  const parar = () => {
    if (!activo) return;
    activo = false;
    cancelAnimationFrame(cuadro);
    mover(ultimo, true);
    alTerminar?.();
  };
  const paso = (ahora: number) => {
    if (!activo) return;
    const t = (ahora - t0) / 1000;
    ultimo = valorOscilante(t, op);
    mover(ultimo, false);
    if (op.modo === 'una-vez' && t / op.periodo + (op.fase ?? 0) >= 1) return parar();
    cuadro = requestAnimationFrame(paso);
  };
  cuadro = requestAnimationFrame(paso);
  return {
    get activo() {
      return activo;
    },
    parar,
    ponerPeriodo(s) {
      const ahora = performance.now();
      const u = (ahora - t0) / 1000 / op.periodo + (op.fase ?? 0);
      op.periodo = Math.max(0.2, s);
      op.fase = op.modo === 'una-vez' ? Math.min(1, u) : u - Math.floor(u);
      t0 = ahora;
    },
  };
}
