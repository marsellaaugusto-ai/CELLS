// Modelo del editor de nodos: lo que la persona escribe (datos y ecuaciones como texto, y marcos
// Iterar) y cómo se convierte en una escena del motor, con los valores calculados en vivo.
// - Un dato es «x = 3» (con unidad opcional).
// - Una ecuación es «y = 2·x + 1»: sus entradas son las variables que usa; cada una se conecta sola
//   con el nodo que se llama igual, o con el que se le haya vinculado a mano.
// - Un marco Iterar contiene ecuaciones. Una ecuación de adentro que vuelve a calcular una variable que
//   viene de afuera es un estado: «x = (x + a/x)/2» adentro, con «x = 1» afuera como valor inicial.
//   Los nodos de afuera que usan «x» toman su valor final. El marco se detiene con su condición
//   («n = 1», mirada antes de cada vuelta), cuando los estados dejan de cambiar (tolerancia) o al máximo.

import type { Color, Nodo } from '../notacion/arbol';
import { fila, rel } from '../notacion/arbol';
import { aExpr, clave, proceso, valor, type Expr } from '../calculo/pasos';
import { expandir, type Elecciones } from '../notacion/convenciones';
import { FORMATO_AR, type FormatoNumero } from '../notacion/numeros';
import { asignarCapas } from '../tarjeta/capas';
import type { DatosEscena } from '../tarjeta/escena';
import { conVuelta, estadoActual, estadoFinal, type DatosMarco } from '../tarjeta/marco';
import { leerFormula, nombreEnTitulo, nombreLegible, simbolo, ErrorFormula, type LecturaFormula } from './formula';

export interface NodoEditor {
  id: string;
  /** «x = 3» (un dato) o «y = 2·x + 1» (una ecuación) */
  texto: string;
  titulo?: string;
  unidad?: string;
  /** vínculos a mano: variable → id del nodo que la da (si no, se busca por nombre) */
  vinculos?: Record<string, string>;
}

export interface MarcoEditor {
  id: string;
  titulo?: string;
  /** las ecuaciones de adentro (por id) */
  nodos: string[];
  /** se detiene cuando esto se cumple, mirado antes de cada vuelta: «n = 1», «abs(x − 2) < 0,001» */
  condicion?: string;
  /** se detiene cuando ningún estado cambia más que esto */
  tolerancia?: number | null;
  maximo?: number;
}

export interface Programa {
  nodos: NodoEditor[];
  marcos?: MarcoEditor[];
}

export interface Problema {
  nodo: string;
  texto: string;
}

const PALETA: Color[] = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'];
const MAXIMO = 1000;

/** Color de cada variable: por orden de aparición, sin repetir mientras alcance la paleta. */
export function coloresDe(p: Programa): Record<string, Color> {
  const out: Record<string, Color> = {};
  let k = 0;
  for (const nd of p.nodos) {
    let nombres: string[] = [];
    try {
      const l = leerFormula(nd.texto);
      nombres = [...(l.nombre ? [l.nombre] : []), ...l.variables];
    } catch {
      /* una fórmula mal escrita no recibe colores */
    }
    for (const x of nombres) if (!(x in out)) out[x] = PALETA[k++ % PALETA.length];
  }
  return out;
}

export interface Resultado {
  escena: DatosEscena;
  valores: Record<string, number>;
  problemas: Problema[];
}

/** Una condición escrita: dos expresiones y una relación. */
interface Condicion {
  izq: LecturaFormula;
  der: LecturaFormula;
  rel: string;
  nodo: Nodo;
}
const RELACIONES = ['<=', '>=', '≤', '≥', '≠', '<>', '<', '>', '='];
export function leerCondicion(texto: string, colores: Record<string, string> = {}): Condicion {
  for (const r of RELACIONES) {
    const i = texto.indexOf(r);
    if (i > 0) {
      const izq = leerFormula(texto.slice(0, i), colores);
      const der = leerFormula(texto.slice(i + r.length), colores);
      const s = r === '<=' ? '≤' : r === '>=' ? '≥' : r === '<>' ? '≠' : r;
      return { izq, der, rel: s, nodo: fila(izq.derecha, rel(s), der.derecha) };
    }
  }
  throw new ErrorFormula('la condición necesita una relación: =, <, >, ≤, ≥ o ≠');
}

/**
 * Convierte el programa en una escena: datos, tarjetas, marcos y conexiones, con los valores calculados.
 * Si dos nodos se necesitan entre sí fuera de un marco (un ciclo), lanza ErrorFormula: para repetir un
 * cálculo está el marco Iterar.
 */
export function aEscena(p: Programa, elecciones: Elecciones = {}, formato: FormatoNumero = FORMATO_AR): Resultado {
  const colores = coloresDe(p);
  const problemas: Problema[] = [];
  const leidos = new Map<string, LecturaFormula>();
  for (const nd of p.nodos) {
    try {
      leidos.set(nd.id, leerFormula(nd.texto, colores));
    } catch (e) {
      problemas.push({ nodo: nd.id, texto: e instanceof Error ? e.message : 'no se pudo leer' });
    }
  }
  const marcos = (p.marcos ?? []).map((m) => ({ ...m, nodos: m.nodos.filter((id) => leidos.has(id)) }));
  const marcoDe = new Map<string, (typeof marcos)[number]>();
  marcos.forEach((m) => m.nodos.forEach((id) => marcoDe.set(id, m)));
  const nombreDe = (id: string) => leidos.get(id)?.nombre ?? null;

  // quién da cada nombre afuera de los marcos
  const daNombre = new Map<string, string>();
  for (const nd of p.nodos) {
    const nombre = nombreDe(nd.id);
    if (!nombre || marcoDe.has(nd.id)) continue;
    if (daNombre.has(nombre)) problemas.push({ nodo: nd.id, texto: `«${nombre}» ya está definido en otro nodo: si querés que se vuelva a calcular vuelta tras vuelta, metelo en un marco Iterar (clic derecho)` });
    else daNombre.set(nombre, nd.id);
  }
  // estados de cada marco: lo que se vuelve a calcular adentro y viene de afuera
  const estados = new Map<string, string[]>();
  const estadoFinalDe = new Map<string, string>(); // nombre → marco que da su valor final
  for (const m of marcos) {
    const nombres = m.nodos.map(nombreDe).filter((x): x is string => !!x && daNombre.has(x));
    estados.set(m.id, nombres);
    if (!nombres.length) problemas.push({ nodo: m.id, texto: `el marco «${m.titulo ?? 'Iterar'}» no tiene estados: adentro tiene que haber una ecuación que vuelva a calcular una variable de afuera (como x = (x + a/x)/2, con x = 1 afuera)` });
    for (const x of nombres) estadoFinalDe.set(x, m.id);
  }
  const adentro = (m: (typeof marcos)[number]) => new Map(m.nodos.map((id) => [nombreDe(id), id]).filter((e): e is [string, string] => !!e[0]));

  /** De dónde sale una variable, vista desde un nodo (afuera o adentro de un marco). */
  function fuente(nd: NodoEditor, variable: string): { de: string; tipo: 'nodo' | 'estado' | 'final' } | null {
    const manual = nd.vinculos?.[variable];
    if (manual) return { de: manual, tipo: 'nodo' };
    const m = marcoDe.get(nd.id);
    if (m) {
      if (estados.get(m.id)!.includes(variable)) return { de: estadoActual(m.id, variable), tipo: 'estado' };
      const interno = adentro(m).get(variable);
      if (interno && interno !== nd.id) return { de: interno, tipo: 'nodo' };
    }
    const fin = estadoFinalDe.get(variable);
    if (fin && fin !== m?.id) return { de: estadoFinal(fin, variable), tipo: 'final' };
    const afuera = daNombre.get(variable);
    return afuera ? { de: afuera, tipo: 'nodo' } : null;
  }

  // unidades del orden de cálculo: los nodos de afuera y cada marco entero
  const unidadDe = (id: string) => marcoDe.get(id)?.id ?? id;
  const unidades = [...p.nodos.filter((nd) => leidos.has(nd.id) && !marcoDe.has(nd.id)).map((nd) => nd.id), ...marcos.map((m) => m.id)];
  const aristas: { de: string; a: string }[] = [];
  const agregar = (de: string, a: string) => {
    if (de !== a && unidades.includes(de)) aristas.push({ de, a });
  };
  const deFuente = (f: { de: string; tipo: string }) => (f.tipo === 'final' ? f.de.split(':')[0] : f.tipo === 'estado' ? null : unidadDe(f.de));
  for (const nd of p.nodos) {
    const l = leidos.get(nd.id);
    if (!l || l.constante !== null) continue;
    for (const x of l.variables) {
      const f = fuente(nd, x);
      const de = f && deFuente(f);
      if (de) agregar(de, unidadDe(nd.id));
    }
  }
  for (const m of marcos) for (const x of estados.get(m.id)!) agregar(daNombre.get(x)!, m.id);
  let capa: Map<string, number>;
  try {
    capa = asignarCapas(unidades, aristas);
  } catch {
    throw new ErrorFormula('eso forma un ciclo (un nodo termina dependiendo de sí mismo): para repetir un cálculo usá un marco Iterar');
  }
  const orden = [...unidades].sort((a, b) => capa.get(a)! - capa.get(b)!);

  // cálculo: una expresión compilada por ecuación, con las variables por su clave
  const claveDe = (nombre: string) => clave(expandir(simbolo(nombre), elecciones));
  const compiladas = new Map<string, { expr: Expr; claves: Record<string, string> } | null>();
  const compilar = (id: string) => {
    if (compiladas.has(id)) return compiladas.get(id)!;
    const l = leidos.get(id)!;
    let r: { expr: Expr; claves: Record<string, string> } | null = null;
    try {
      const claves = Object.fromEntries(l.variables.map((x) => [x, claveDe(x)]));
      const secuencias = l.variables.map((x) => expandir(simbolo(x), elecciones)).filter((s): s is Extract<Nodo, { t: 'fila' }> => s.t === 'fila' && s.h.length > 1).map((s) => s.h);
      r = { expr: aExpr(expandir(l.derecha, elecciones), new Set(Object.values(claves)), secuencias), claves };
    } catch {
      r = null;
    }
    compiladas.set(id, r);
    return r;
  };
  const evaluar = (id: string, valorDe: (x: string) => number) => {
    const c = compilar(id);
    if (!c) return NaN;
    const vals: Record<string, number> = {};
    for (const [x, k] of Object.entries(c.claves)) vals[k] = valorDe(x);
    try {
      return valor(c.expr, vals);
    } catch {
      return NaN;
    }
  };

  const valores: Record<string, number> = {};
  const finales: Record<string, number> = {}; // estadoFinal(m, x) → valor
  const escena: DatosEscena = { datos: [], tarjetas: [], marcos: [] };
  const valorFuente = (f: { de: string; tipo: string } | null, estadosActuales?: Record<string, number>) => {
    if (!f) return NaN;
    if (f.tipo === 'estado') return estadosActuales?.[f.de.split(':')[1]] ?? NaN;
    if (f.tipo === 'final') return finales[f.de] ?? NaN;
    return valores[f.de] ?? NaN;
  };

  const tarjetaDe = (nd: NodoEditor, entradasValores: { de: string; variable: string; valor: number }[], resultado: number | null, estadosDelMarco: string[] = []) => {
    // adentro de un marco, los estados llevan su vuelta: xₖ₊₁ = (xₖ + a/xₖ)/2
    const mapa = (x: string, s: Nodo, lado: 'izq' | 'der') => (estadosDelMarco.includes(x) ? conVuelta(s, lado === 'izq') : s);
    const l = estadosDelMarco.length ? leerFormula(nd.texto, colores, mapa) : leidos.get(nd.id)!;
    const nombre = l.nombre ?? nd.id;
    const color = colores[nombre] ?? 'k';
    escena.tarjetas.push({
      id: nd.id, titulo: nd.titulo ?? (l.nombre ? `Cálculo de ${nombreEnTitulo(l.nombre)}` : 'Ecuación'), color,
      entradas: entradasValores.map((e) => ({ de: e.de, simbolo: mapa(e.variable, simbolo(e.variable, colores[e.variable]), 'der') })),
      ecuacion: l.nodo,
      resultado: { simbolo: l.nombre ? mapa(l.nombre, simbolo(l.nombre, color), 'izq') : fila(), valor: resultado !== null && Number.isFinite(resultado) ? Number(resultado.toPrecision(6)) : undefined, unidad: nd.unidad },
    });
  };

  for (const u of orden) {
    const m = marcos.find((x) => x.id === u);
    if (!m) {
      const nd = p.nodos.find((x) => x.id === u)!;
      const l = leidos.get(u)!;
      const nombre = l.nombre ?? u;
      if (l.constante !== null) {
        valores[u] = l.constante;
        escena.datos.push({ id: u, simbolo: simbolo(nombre, colores[nombre] ?? 'k'), valor: l.constante, unidad: nd.unidad });
        continue;
      }
      const fs = l.variables.map((x) => ({ variable: x, f: fuente(nd, x) }));
      for (const { variable, f } of fs) if (!f) problemas.push({ nodo: u, texto: `«${variable}» no está conectada: escribí un dato «${variable} = …» o vinculala a mano` });
      const ev = fs.map(({ variable, f }) => ({ de: f?.de ?? `libre:${variable}`, variable, valor: valorFuente(f) }));
      // el resultado se calcula con el proceso paso a paso (el mismo que se muestra)
      const pr = proceso(l.nodo, ev.map((e) => ({ simbolo: simbolo(e.variable), valor: e.valor })), elecciones, formato);
      if (pr.resultado !== null) valores[u] = pr.resultado;
      else if (pr.motivo && fs.every((x) => x.f)) problemas.push({ nodo: u, texto: `la fórmula ${pr.motivo}` });
      tarjetaDe(nd, ev, pr.resultado);
      continue;
    }
    // un marco: vueltas hasta la condición, la tolerancia o el máximo
    const nombresEstado = estados.get(m.id)!;
    const internos = [...m.nodos].sort((a, b) => {
      // adentro, en el orden en que se necesitan (los estados se leen de la vuelta anterior)
      const usa = (x: string, y: string) => leidos.get(x)!.variables.includes(nombreDe(y) ?? '') && !nombresEstado.includes(nombreDe(y) ?? '');
      return usa(a, b) ? 1 : usa(b, a) ? -1 : 0;
    });
    let actual: Record<string, number> = Object.fromEntries(nombresEstado.map((x) => [x, valores[daNombre.get(x)!] ?? NaN]));
    let cond: Condicion | null = null;
    if (m.condicion?.trim()) {
      try {
        cond = leerCondicion(m.condicion, colores);
      } catch (e) {
        problemas.push({ nodo: m.id, texto: `condición del marco: ${e instanceof Error ? e.message : 'no se entiende'}` });
      }
    }
    const evalCond = (estadoVals: Record<string, number>) => {
      if (!cond) return false;
      const lado = (l: LecturaFormula) => {
        const id = `cond:${m.id}:${l === cond!.izq ? 'i' : 'd'}`;
        leidos.set(id, l);
        return evaluar(id, (x) => estadoVals[x] ?? valores[daNombre.get(x) ?? ''] ?? NaN);
      };
      const [a, b] = [lado(cond.izq), lado(cond.der)];
      const r = cond.rel;
      return r === '=' ? Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)) : r === '<' ? a < b : r === '>' ? a > b : r === '≤' ? a <= b : r === '≥' ? a >= b : a !== b;
    };
    const maximo = Math.min(MAXIMO, Math.max(1, m.maximo ?? 100));
    const trazaEstados: Record<string, number>[] = [{ ...actual }];
    const trazaTarjetas: Record<string, number>[] = [];
    let motivo = 'máximo de vueltas';
    let vueltas = 0;
    const ultimos: Record<string, number> = {};
    while (vueltas < maximo) {
      if (evalCond(actual)) {
        motivo = 'condición cumplida';
        break;
      }
      const deVuelta: Record<string, number> = {};
      for (const id of internos) {
        const nd = p.nodos.find((x) => x.id === id)!;
        deVuelta[id] = evaluar(id, (x) => {
          const f = fuente(nd, x);
          if (f?.tipo === 'nodo' && m.nodos.includes(f.de)) return deVuelta[f.de] ?? NaN;
          return valorFuente(f, actual);
        });
        ultimos[id] = deVuelta[id];
      }
      trazaTarjetas.push({ ...deVuelta });
      const nuevo: Record<string, number> = { ...actual };
      for (const x of nombresEstado) nuevo[x] = deVuelta[adentro(m).get(x)!];
      vueltas++;
      const cambio = Math.max(0, ...nombresEstado.map((x) => Math.abs(nuevo[x] - actual[x])));
      actual = nuevo;
      trazaEstados.push({ ...actual });
      if (nombresEstado.some((x) => !Number.isFinite(actual[x]))) {
        motivo = 'error (un valor no es un número)';
        break;
      }
      if (m.tolerancia !== undefined && m.tolerancia !== null && cambio <= m.tolerancia) {
        motivo = 'convergió';
        break;
      }
    }
    for (const x of nombresEstado) finales[estadoFinal(m.id, x)] = actual[x];
    Object.assign(valores, ultimos);
    // la escena: el marco y sus tarjetas (con el valor de la última vuelta)
    for (const id of internos) {
      const nd = p.nodos.find((x) => x.id === id)!;
      const l = leidos.get(id)!;
      tarjetaDe(nd, l.variables.map((x) => {
        const f = fuente(nd, x);
        return { de: f?.de ?? `libre:${x}`, variable: x, valor: NaN };
      }), Number.isFinite(ultimos[id]) ? ultimos[id] : null, nombresEstado);
    }
    const marco: DatosMarco = {
      id: m.id, titulo: m.titulo ?? nombresEstado.map(nombreEnTitulo).join(', '), tarjetas: internos,
      estados: nombresEstado.map((x) => ({ id: x, simbolo: simbolo(x, colores[x]), inicial: daNombre.get(x)!, nuevo: adentro(m).get(x)!, valorFinal: Number(actual[x].toPrecision(8)) })),
      condicion: cond?.nodo,
      tolerancia: m.tolerancia ?? undefined,
      maximo,
      resultado: { vueltas, motivo },
      traza: { estados: trazaEstados, tarjetas: trazaTarjetas.map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Number(v.toPrecision(8))]))) },
    };
    escena.marcos!.push(marco);
  }
  return { escena, valores: { ...valores, ...finales }, problemas };
}

let contador = 0;
export const nuevoId = () => `n${Date.now().toString(36)}${(contador++).toString(36)}`;

/** Mostrar el valor final de un estado como «x = …» (para el título del marco). */
export const nombreDelEstado = (x: string) => nombreLegible(x);
