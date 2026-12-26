// El gráfico del recorrido de un marco: cómo cambia un estado vuelta a vuelta. No calcula nada: dibuja lo
// que la app ya guardó en el marco (su traza, o los resultados de un Para cada).
//
//   marco ─► seriesDeMarco ─► graficoDeRecorrido ─► DatosGrafico con `recorrido` ─► crearGrafico
//
// Dos modos:
// - según la vuelta: k en el eje, xₖ en el otro (Herón acercándose a √2, Collatz subiendo y bajando);
// - trayectoria: un valor contra otro, unidos en el orden de las vueltas (Re z contra Im z, o dos estados).
// En un Para cada, un punto por elemento, sin unir: las vueltas no siguen una de otra.
// Es lo mismo que `python/motor_esquemas/disposicion/recorrido.py` (casos compartidos: recorridos.json).

import { textoDe } from '../calculo/pasos';
import { fila, fn, par, v as letra, type Nodo } from '../notacion/arbol';
import type { DatosGrafico, Ejes, VariableGrafico } from '../grafico/grafico';
import { conVuelta, historial, resultadosDe, type DatosMarco } from './marco';
import { esComplejo, numeroDe, type Valor } from './valores';

/** Qué muestra el gráfico del recorrido de un marco (lo guarda la app con el marco). */
export interface RecorridoMarco {
  /** lo que se grafica: el id de un estado, o su parte real o imaginaria (`z:re`, `z:im`). Sin esto, lo primero que se pueda */
  estado?: string;
  /** contra qué: `VUELTA`, `ELEMENTO` (Para cada) u otro valor (trayectoria). Un complejo va por defecto contra su parte real */
  contra?: string;
  /** la misma escala en los dos ejes (por defecto, solo en el plano de un complejo) */
  parejos?: boolean;
  /** ejes intercambiados o logarítmicos */
  ejes?: Partial<Pick<Ejes, 'traspuesto' | 'logVariable' | 'logSalida'>>;
}

/** el número de vuelta (o la posición, en un Para cada), como eje */
export const VUELTA = '·vuelta';
/** el elemento de cada vuelta de un Para cada, como eje */
export const ELEMENTO = '·elemento';

export interface SerieMarco {
  id: string;
  /** la salida del marco de la que sale (su cable) */
  de: string;
  simbolo: Nodo;
  nombre: string;
  unidad?: string;
  valores: (number | null)[];
}

const finito = (x: number): number | null => (Number.isFinite(x) ? x : null);
const algunos = (xs: (number | null)[]) => xs.filter((x) => x !== null).length >= 2;

/** Lo que se puede graficar de un marco: cada estado con números (de un complejo, sus dos partes) o los resultados. */
export function seriesDeMarco(m: DatosMarco): SerieMarco[] {
  if (m.tipo === 'paraCada') {
    const r = m.resultados;
    if (!r || !Array.isArray(r.valores)) return [];
    // (una matriz recorrida por elementos: los de todas sus filas, en el orden en que se recorrieron)
    const sueltos = (r.valores as Valor[]).flat() as Valor[];
    const valores = (sueltos.length === m.lista?.valores?.length ? sueltos : (r.valores as Valor[])).map((x) => finito(numeroDe(x)));
    return algunos(valores) ? [{ id: r.de, de: resultadosDe(m.id), simbolo: r.simbolo, nombre: textoDe(r.simbolo) || r.de, unidad: r.unidad, valores }] : [];
  }
  const vueltas = m.traza?.estados ?? [];
  const out: SerieMarco[] = [];
  for (const e of m.estados) {
    const xs: (Valor | undefined)[] = vueltas.map((t) => t[e.id]);
    // la traza trae el valor al empezar cada vuelta: si no viene el del final, va el valor final del estado
    if (m.resultado && xs.length === m.resultado.vueltas && e.valorFinal !== undefined) xs.push(e.valorFinal);
    const base = { de: historial(m.id, e.id), unidad: e.unidad };
    const simbolo = conVuelta(e.simbolo, false);
    const nombre = textoDe(e.simbolo) || e.id;
    if (xs.some(esComplejo)) {
      const parte = (cual: 're' | 'im') => xs.map((x) => (esComplejo(x) ? finito(x[cual]) : typeof x === 'number' ? (cual === 're' ? finito(x) : 0) : null));
      const [re, im] = [parte('re'), parte('im')];
      if (algunos(re)) {
        out.push({ ...base, id: `${e.id}:re`, simbolo: fila(fn('Re'), par(simbolo)), nombre: `parte real de ${nombre}`, valores: re });
        out.push({ ...base, id: `${e.id}:im`, simbolo: fila(fn('Im'), par(simbolo)), nombre: `parte imaginaria de ${nombre}`, valores: im });
      }
      continue;
    }
    const valores = xs.map((x) => finito(numeroDe(x)));
    if (algunos(valores)) out.push({ ...base, id: e.id, simbolo, nombre, valores });
  }
  return out;
}

/** los elementos de un Para cada, si son números */
function elementos(m: DatosMarco): (number | null)[] | null {
  const xs = m.lista?.valores?.map((x) => finito(numeroDe(x)));
  return xs && xs.length >= 2 && xs.every((x) => x !== null) ? xs : null;
}

/** Contra qué se puede poner una serie: la vuelta, el elemento (Para cada) y las otras series. */
export function ejesDeRecorrido(m: DatosMarco, estado: string): { id: string; nombre: string }[] {
  return [
    { id: VUELTA, nombre: m.tipo === 'paraCada' ? 'la posición en la lista' : 'la vuelta' },
    ...(m.tipo === 'paraCada' && elementos(m) ? [{ id: ELEMENTO, nombre: textoDe(m.lista!.elemento) || 'el elemento' }] : []),
    ...seriesDeMarco(m).filter((s) => s.id !== estado).map((s) => ({ id: s.id, nombre: s.nombre })),
  ];
}

/** El gráfico del recorrido de un marco, o null si no hay al menos dos vueltas con números. */
export function graficoDeRecorrido(m: DatosMarco, r: RecorridoMarco = m.recorrido ?? {}): (DatosGrafico & { recorrido: NonNullable<DatosGrafico['recorrido']> }) | null {
  const series = seriesDeMarco(m);
  if (!series.length) return null;
  const paraCada = m.tipo === 'paraCada';
  // un complejo, si no se pide otra cosa: su parte imaginaria contra la real (el plano complejo)
  const sinPedir = series[0].id.endsWith(':re') ? series[1] : series[0];
  const s = series.find((x) => x.id === r.estado) ?? sinPedir;
  const otra = series.find((x) => x.id === r.contra && x.id !== s.id)
    ?? (r.contra === undefined && s.id.endsWith(':im') ? series.find((x) => x.id === s.id.replace(/im$/, 're')) : undefined);
  const deLista = paraCada && r.contra !== VUELTA ? elementos(m) : null;
  const primera = paraCada ? 1 : m.vuelta?.desde ?? 0;
  const vueltas = s.valores.map((_, k) => primera + k);
  const xs = otra?.valores ?? deLista ?? vueltas;
  const numeros = xs.filter((x): x is number => x !== null);
  let [desde, hasta] = [numeros[0], numeros[0]];
  for (const x of numeros) {
    if (x < desde) desde = x;
    if (x > hasta) hasta = x;
  }
  const enVuelta = xs === vueltas;
  const variable: VariableGrafico = {
    ...(otra
      ? { id: otra.id, simbolo: otra.simbolo, nombre: otra.nombre, ...(otra.unidad ? { unidad: otra.unidad } : {}) }
      : deLista
        ? { id: ELEMENTO, simbolo: m.lista!.elemento, nombre: textoDe(m.lista!.elemento) || 'el elemento' }
        : { id: VUELTA, simbolo: paraCada ? m.lista?.posicion ?? letra('i') : m.vuelta?.simbolo ?? letra('k'), nombre: paraCada ? 'la posición' : 'la vuelta', entera: true }),
    valor: xs[0] ?? desde, desde, hasta,
  };
  const visibles = series.filter((x) => x.id !== otra?.id);
  const plano = !!otra && otra.id.replace(/:re$/, ':im') === s.id;
  return {
    titulo: `Recorrido: ${m.titulo}`,
    variables: [variable],
    salidas: visibles.map((x) => ({ id: x.id, simbolo: x.simbolo, nombre: x.nombre, ...(x.unidad ? { unidad: x.unidad } : {}), f: () => NaN })),
    ejes: { ...r.ejes, variable: variable.id, salida: s.id, curvas: null },
    recorrido: {
      vueltas,
      xs,
      ys: Object.fromEntries(visibles.map((x) => [x.id, x.valores])),
      de: Object.fromEntries(visibles.map((x) => [x.id, x.de])),
      unir: !paraCada,
      parejos: !!otra && (r.parejos ?? plano),
      porVuelta: enVuelta,
      simbolo: paraCada ? m.lista?.posicion ?? letra('i') : m.vuelta?.simbolo ?? letra('k'),
    },
  };
}
