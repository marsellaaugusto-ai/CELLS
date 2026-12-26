// Una escena: datos (píldoras), tarjetas y cables. Arma las capas, dibuja y conecta.
// Toda la apariencia sale de una `Configuracion` (ver src/config): la app que usa el motor la pasa al
// crear la escena, la cambia con `configurar` y, si quiere, deja que el usuario la ajuste con el
// botón «Personalizar» de la propia escena.

import type { Color, Nodo } from '../notacion/arbol';
import { fila, rel, sub, txt, v } from '../notacion/arbol';
import type { Elecciones } from '../notacion/convenciones';
import { cargarFuente, FUENTES } from '../notacion/fuentes';
import { escribirNumero } from '../notacion/numeros';
import { dibujar } from '../notacion/render';
import { aplicarConfig, cablesDe, normalizarConfig, trazoDe, type Configuracion } from '../config/configuracion';
import { crearPanel } from '../config/panel';
import { evaluarCasos, proceso, textoDe } from '../calculo/pasos';
import { crearNodoProceso } from '../calculo/nodo';
import { abrirMenu, conMenu, TEMBLOR_DEL_DEDO, type SeccionMenu } from '../menu/menu';
import { armarHoja, imprimir, type Hoja } from '../exportar/pdf';
import { icono } from '../grafico/grafico';
import { crearGrafico, type DatosGrafico, type Grafico, type PropiedadesGrafico } from '../grafico/grafico';
import { acotar, crearOscilador, dependientes, marcarUsos, MODOS_OSCILADOR, PIXELES_POR_PASO, vecinos as vecinosDe, type Ajuste, type ModoOscilador, type Oscilador } from './ensenar';
import { formaDePuerto, tipoDeValor, type PielDePuerto, type TipoValor } from './puertos';
import { asignarViasSinCruces, asignarViasSinEncimar, esquinas, largoParaRadio, radioMinimoTras, separaciones, transicion, escalonarCurvas, type CurvaDeHueco, flechasEn, poligonal, quiebres, recorrido, type Paso, type Punto, type Puerto } from './cables';
import { muestraDeCurva, tender } from './rodeo';
import { disponer, PASO } from './capas';
import { conCero, conVuelta, elementoDe, estadoActual, estadoFinal, historial, posicionDe, resultadosDe, salidaMarco, tunel, usosDelMarco, vueltaActual, type DatosMarco } from './marco';
import { ejesDeRecorrido, ELEMENTO, graficoDeRecorrido, seriesDeMarco, VUELTA, type RecorridoMarco } from './recorrido';
import { acomodarTitulo, crearTarjeta, dibujarJuntas, formatoDe, spanDeValor, spanValor, type DatosTarjeta, type Estado, type Modo } from './tarjeta';
import { arbolDeValor, conCifras, esArreglo, esComplejo, esFraccion, fraccionCorta, numeroDe, numeroDeFraccion, partesDeComplejo, textoDeDimension, vistaCompacta, type Valor } from './valores';

/** Para usar un id dentro de [atributo="…"] (CSS.escape, o lo mínimo donde no existe, como en las pruebas). */
const escaparSel = (x: string) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(x) : x.replace(/["\\]/g, '\\$&'));

export interface Dato {
  id: string;
  simbolo: Nodo;
  /** un número, un texto, o un vector (lista) o una matriz (lista de filas): ver valores.ts */
  valor: Valor;
  decimales?: number;
  unidad?: string;
  color?: Color;
  /** un dato que se cambia arrastrándolo de costado (6 px por paso) o con las flechas del teclado */
  ajuste?: Ajuste;
  /** viene de otro lado (otra hoja, otro capítulo): se ve punteado y no se arrastra */
  externo?: boolean;
  /** qué es y de dónde sale (globo al pasar el mouse) */
  ayuda?: string;
  /**
   * Cómo se ve un vector o una matriz: entre corchetes (por defecto, recortado si es grande) o «compacta»:
   * el símbolo, la dimensión y barras chicas (vector) o un mapa de calor (matriz), para rangos grandes.
   */
  vista?: 'corchetes' | 'compacta';
}

/** Un nodo de salida: una píldora al final de los cables, con el valor de lo que le llega (los resultados de un programa). */
export interface NodoSalida {
  id: string;
  /** de dónde viene su valor (una tarjeta, un dato o una salida de un marco) */
  de: string;
  simbolo: Nodo;
  /** su valor, si la app lo da; si no, el de `de` */
  valor?: Valor;
  decimales?: number;
  unidad?: string;
  color?: Color;
}

/** Dónde va un nodo cuando la app da las posiciones (en píxeles del lienzo, sin zoom). */
/**
 * Lo que acomodó el núcleo en Python (`python -m motor_esquemas acomodar`, su campo `disposicion`): dónde
 * va cada nodo y el recorrido de cada cable, en las medidas del lienzo. La escena los usa tal cual, sin
 * reacomodar ni volver a trazar; si se mueve un nodo a mano, se deja de usar y la web traza como siempre.
 */
export interface DisposicionDelNucleo {
  piel?: string;
  modo?: Modo;
  lienzo?: { ancho: number; alto: number };
  nodos: Record<string, { x: number; y: number; ancho?: number; alto?: number }>;
  cables: { senal: string; a?: string; d: string; clase?: string }[];
  uniones?: { x: number; y: number }[];
  /** con gráficos: el ancho de su ventana con que se acomodó (28vw entre 260 y 380 px: depende de la pantalla) */
  ventana_grafico?: number;
  /** el rótulo de cada cable de vuelta de un ciclo («↻ iterativo») */
  rotulos?: { senal: string; x: number; y: number; ancla: 'middle' | 'start' }[];
  /** adentro de cada marco (por id), lo que se ensanchó cada hueco antes de cada capa: el interior de un marco se acomoda con CSS */
  huecos_de_marco?: Record<string, number[]>;
}

export interface PosicionNodo {
  x: number;
  y: number;
  /** ancho y alto (mínimos), para un marco */
  ancho?: number;
  alto?: number;
}

export interface DatosEscena {
  datos: Dato[];
  /** una tarjeta con `grafico` muestra el botón «Graficar», que abre el gráfico debajo del esquema */
  tarjetas: (DatosTarjeta & { grafico?: DatosGrafico; grupo?: FacetaGrupo })[];
  /** marcos Iterar / Para cada: contienen tarjetas y pasan estados de una vuelta a la siguiente */
  marcos?: DatosMarco[];
  /** nodos de salida: píldoras al final de los cables (los resultados de un programa) */
  salidas?: NodoSalida[];
  /**
   * Posiciones dadas por la app (por id de dato, tarjeta, marco o salida): la escena no se reacomoda y
   * los cables van directo de puerto a puerto. Así la vista de un programa coincide con el lienzo de la app.
   */
  posiciones?: Record<string, PosicionNodo>;
  /** lo que acomodó el núcleo: los nodos van donde dice y los cables son los suyos (ver DisposicionDelNucleo) */
  disposicion?: DisposicionDelNucleo;
}

/**
 * Faceta «grupo»: la tarjeta llama a un programa (=COLLATZ(A1)). Desde su clic derecho se abre el
 * programa por dentro, como un nodo más conectado a su salida.
 */
export interface FacetaGrupo {
  nombre: string;
  escena: DatosEscena;
}

/** Modo edición (lo usa el editor de nodos): sus menús se suman a los de cada nodo y del fondo. */
export interface EdicionEscena {
  menuNodo(id: string): SeccionMenu[];
  menuMarco?(id: string): SeccionMenu[];
  menuFondo(x: number, y: number): SeccionMenu[];
}

export interface OpcionesEscena extends Partial<Configuracion> {
  edicion?: EdicionEscena;
  /** faceta «celda»: la app lleva a esa celda de la hoja (clic derecho → «Ir a la celda») */
  alIrACelda?: (ref: string) => void;
  /** nombre anterior de `notaciones` */
  elecciones?: Elecciones;
  /** botón «Personalizar» en la esquina de la escena (por defecto, sí) */
  conPanel?: boolean;
  /** se llama cuando el usuario cambia la configuración desde la escena (para guardarla) */
  alCambiarConfig?: (c: Configuracion) => void;
  /** cambió el valor de un dato (arrastrándolo o con el teclado); `fin`: se soltó o fue un paso con el teclado */
  alCambiarDato?: (id: string, valor: number, fin: boolean) => void;
  /** se tocó un nodo (una tarjeta, o un dato sin arrastrarlo) */
  alTocar?: (id: string) => void;
  /** al cambiar un dato, el esquema recalcula lo que depende de él y se puede resolver con números (por defecto, sí) */
  recalcular?: boolean;
  /** qué pieles ofrece el panel «Personalizar» (por defecto, todas) */
  pieles?: Configuracion['piel'][];
  /**
   * Si la escena se desplaza sola cuando no entra (por defecto, sí). Con `false` toma su tamaño natural y
   * deja el desplazamiento a quien la contiene (un panel que ya se desplaza no muestra dos barras).
   */
  desplazar?: boolean;
  /**
   * Un lugar chico (44 × 16 px) junto al valor de cada dato y cada resultado, para que la app dibuje un
   * gráfico chico (cómo cambia el resultado con ese dato). Se llama cada vez que la escena se arma.
   */
  chispa?: (id: string, lugar: HTMLElement) => void;
  /** mover los nodos a mano, arrastrándolos por su título (o los datos, por su píldora) */
  mover?: boolean;
  /** se movió un nodo a mano: dónde quedaron todos */
  alMover?: (posiciones: Record<string, PosicionNodo>) => void;
  /**
   * Con posiciones dadas: cada vez que la escena se dibuja, dónde quedó cada nodo y cuánto mide (un
   * marco crece con sus tarjetas y corre lo que tapaba). La app puede guardar los tamaños finales.
   */
  alAcomodar?: (acomodo: Record<string, PosicionNodo>) => void;
  /** las tarjetas con faceta grupo que arrancan abiertas (su programa por dentro, conectado a la tarjeta) */
  abiertos?: string[];
  /** desde el menú se mostró, se cambió o se sacó (null) el gráfico del recorrido de un marco */
  alCambiarRecorrido?: (marco: string, r: RecorridoMarco | null) => void;
  /**
   * se eligió una vuelta de un marco (en su menú, con las flechas o en el gráfico de su recorrido): cuál, desde
   * 0, o null si se volvió al resultado final. En un Para cada, la posición del elemento, también desde 0
   */
  alElegirVuelta?: (marco: string, k: number | null) => void;
  /** tarjetas plegadas al empezar: solo el título, las entradas y la salida */
  plegadas?: string[];
  /** cambió lo plegado (desde el menú o con doble clic en el título) */
  alPlegar?: (ids: string[]) => void;
  /** se abrió o se cerró un programa por dentro (desde el menú o con `abrir`): los que quedaron abiertos */
  alAbrir?: (ids: string[]) => void;
}

export interface Escena {
  raiz: HTMLElement;
  /** vuelve a medir títulos y a dibujar cables (después de un cambio de tamaño o de fuente) */
  redibujar(): void;
  cambiarModo(m: Modo): void;
  /** cambia la configuración (lo que no se pasa queda como estaba) y vuelve a dibujar */
  configurar(parcial: Partial<Configuracion>): Promise<void>;
  config(): Configuracion;
  /** el proceso de cálculo paso a paso de todas las tarjetas, en el orden del esquema */
  procesos(): HTMLElement;
  /** abre el diálogo de impresión con el esquema y su proceso de cálculo (para guardarlo en PDF) */
  exportarPDF(titulo?: string): void;
  /** la hoja que se imprime (esquema y proceso), sin abrir el diálogo */
  hoja(titulo?: string): HTMLElement;
  /** los valores de ahora de los datos y de los resultados */
  valores(): Record<string, Valor | undefined>;
  /** pone valores a datos o resultados (los que calcula la app) y vuelve a dibujar; con `recalcular`, también lo que depende */
  ponerValores(v: Record<string, Valor>, o?: { recalcular?: boolean }): void;
  /** marca una tarjeta que verifica, no verifica o hay que revisar (null: sin estado) */
  ponerEstado(id: string, e: Estado | null): void;
  /** lo que depende (directa o indirectamente) de un nodo */
  dependientes(id: string): Set<string>;
  /** lo que un nodo usa y lo que lo usa directamente */
  vecinos(id: string): { usa: string[]; loUsan: string[] };
  /** muestra los números en lugar de los símbolos de esos ids en las ecuaciones; vacío: vuelven los símbolos */
  revelar(ids: Iterable<string>): void;
  /** cambia un dato como si se lo arrastrara (recalcula y avisa); `fin`: terminó el cambio */
  cambiarDato(id: string, valor: number, fin?: boolean): void;
  /** mueve solo un dato con ajuste (o lo para, con `si` falso) */
  animar(id: string, si?: boolean, o?: { modo?: ModoOscilador; periodo?: number; min?: number; max?: number }): void;
  /** pliega (true), despliega (false) o da vuelta (sin `si`) una tarjeta */
  plegar(id: string, si?: boolean): void;
  /** abre (true), cierra (false) o da vuelta (sin `si`) el programa por dentro de una tarjeta con faceta grupo */
  abrir(id: string, si?: boolean): void;
  /**
   * Muestra (con lo que se quiera ver) o saca (null) el gráfico del recorrido de un marco de afuera. Con
   * posiciones dadas, `posicion` dice dónde va, como en `alMover`; null lo devuelve al lado de su marco, y sin
   * decirla queda donde está. Cambiar solo el lugar no avisa por `alCambiarRecorrido` ni por `alMover`.
   */
  ponerRecorrido(marco: string, r: RecorridoMarco | null, posicion?: PosicionNodo | null): void;
  /** se cumple cuando la escena terminó de dibujarse (fuentes, tarjetas, cables, juntas): para exportar imágenes y para las pruebas */
  readonly listo: Promise<void>;
  /** acerca o aleja la escena entera (de 0,3 a 2) y vuelve a trazar los cables */
  ponerZoom(z: number): void;
  /** elige el zoom con el que todo entra a la vista */
  ajustarVista(): void;
  /** dónde está cada nodo de afuera (en píxeles del lienzo, sin zoom) */
  posiciones(): Record<string, PosicionNodo>;
  /** vuelve al acomodo automático (olvida las posiciones dadas o movidas a mano) */
  volverAlAcomodo(): void;
  readonly plegadas: string[];
  /** las tarjetas con su programa abierto por dentro */
  readonly abiertos: string[];
}

const SVG = 'http://www.w3.org/2000/svg';
/** Radio de las esquinas de los cables en carril (R4), con entrada gradual («suaves»). */
const RADIO_EN_CARRIL = 16;
/** Lo que se aparta de un cable la vuelta de un ciclo (además de sus 16 px): entra su rótulo en el medio. */
const AIRE_DE_VUELTA = 8;

/**
 * Un tramo en carril con un trecho a 60° (trazo «diagonal», en prueba): avanza hasta cerca del carril,
 * cambia de altura en diagonal centrada en el carril y sigue hasta `b`.
 */
function enDiagonal(a: Punto, b: Punto, via: number, horizontal: boolean): Punto[] {
  const P = (u: number, w: number): Punto => (horizontal ? { x: u, y: w } : { x: w, y: u });
  const [ua, wa, ub, wb] = horizontal ? [a.x, a.y, b.x, b.y] : [a.y, a.x, b.y, b.x];
  const dw = wb - wa;
  if (Math.abs(dw) < 1) return [b];
  const h = Math.min(Math.abs(dw) * Math.tan(Math.PI / 6) / 2, via - ua, ub - via);
  return [P(via - h, wa), P(via + h, wb), b];
}

/** Cuántas veces dobla una poligonal (sin contar puntos repetidos ni puntos en línea recta). */
function contarQuiebres(pts: Punto[]): number {
  const p = pts.filter((x, i) => i === 0 || Math.hypot(x.x - pts[i - 1].x, x.y - pts[i - 1].y) > 0.01);
  // un chaflán son dos vértices pegados: cuenta como una esquina
  let n = 0;
  let ultimo: Punto | null = null;
  for (let i = 1; i + 1 < p.length; i++) {
    const a = Math.atan2(p[i].y - p[i - 1].y, p[i].x - p[i - 1].x);
    const b = Math.atan2(p[i + 1].y - p[i].y, p[i + 1].x - p[i].x);
    const d = Math.abs(a - b) % (2 * Math.PI);
    if (Math.min(d, 2 * Math.PI - d) <= 0.02) continue;
    if (!ultimo || Math.hypot(p[i].x - ultimo.x, p[i].y - ultimo.y) > 12) n++;
    ultimo = p[i];
  }
  return n;
}

/**
 * Dónde se separan los cables de una misma salida: el último punto que comparten, contado desde la
 * salida. Si se separan en el puerto mismo, no hace falta marcarlo.
 */
function uniones(recorridos: { senal: string; c: string; pts: Punto[] }[]): (Punto & { c: string })[] {
  const muestras = (pts: Punto[]) => {
    const res: Punto[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
      for (let k = 1; k <= n; k++) res.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
    }
    return res;
  };
  const cerca = (p: Punto, pts: Punto[]) => pts.some((q) => Math.abs(q.x - p.x) < 0.6 && Math.abs(q.y - p.y) < 0.6);
  const res: (Punto & { c: string })[] = [];
  const porSenal = new Map<string, { c: string; pts: Punto[] }[]>();
  for (const r of recorridos) porSenal.set(r.senal, [...(porSenal.get(r.senal) ?? []), { c: r.c, pts: muestras(r.pts) }]);
  porSenal.forEach((rs) => {
    for (let i = 1; i < rs.length; i++) {
      const [A, B] = [rs[0].pts, rs[i].pts];
      let k = 0;
      while (k + 1 < A.length && cerca(A[k + 1], B)) k++;
      const p = A[k];
      if (Math.hypot(p.x - A[0].x, p.y - A[0].y) > 8 && !res.some((u) => Math.hypot(u.x - p.x, u.y - p.y) < 2)) res.push({ ...p, c: rs[0].c });
    }
  });
  return res;
}

function el(tag: string, clase: string, ...hijos: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  e.className = clase;
  e.append(...hijos);
  return e;
}

const textoDato = (x: Dato) => {
  const val = x.valor;
  if (esArreglo(val)) return textoDeDimension(val);
  if (esComplejo(val)) {
    const { texto, conI } = partesDeComplejo(val, (y) => String(y).replace('.', ','));
    return `${texto}${conI ? 'i' : ''}`;
  }
  if (esFraccion(val)) return fraccionCorta(val);
  return typeof val === 'number' ? String(val).replace('.', ',') : val;
};
/** lo que muestra el nodo del proceso de cálculo: un número o un texto (una fracción, como número) */
const valorEscribible = (v: Valor | undefined): number | string | undefined => (esFraccion(v) ? numeroDeFraccion(v) : typeof v === 'number' || typeof v === 'string' ? v : undefined);

/** el símbolo de un dato, como texto (para los lectores de pantalla y los menús) */
const nombreDato = (x: Dato) => dibujar(x.simbolo).textContent?.trim() || x.id;

const codigo = (i: number) => `EC‑${String(i + 1).padStart(2, '0')}`;

export function crearEscena(d0: DatosEscena, opciones: OpcionesEscena = {}): Escena {
  const { conPanel = true, alCambiarConfig, alIrACelda, edicion, alCambiarDato, alTocar, recalcular: recalcularPorDefecto = true, pieles, desplazar = true, plegadas: plegadasIniciales, alPlegar, chispa, mover, alMover, alAcomodar, abiertos: abiertosIniciales, alAbrir, alCambiarRecorrido, alElegirVuelta, ...resto } = opciones;
  // una copia propia: los valores cambian al arrastrar un dato o al recalcular, sin tocar lo de la app
  const d: DatosEscena = { ...d0, datos: d0.datos.map((x) => ({ ...x })), tarjetas: d0.tarjetas.map((t) => ({ ...t, resultado: t.resultado && { ...t.resultado } })) };
  let config = normalizarConfig(resto).config;
  /** modo de cada tarjeta cambiado a mano (clic derecho) */
  const modoPropio = new Map<string, Modo>();
  /** cálculo desplegado («con los números») elegido para cada tarjeta (clic derecho) */
  const desplegadoPropio = new Map<string, boolean>();
  /** decimales del resultado elegidos para cada tarjeta (clic derecho) */
  const decimalesPropios = new Map<string, number>();
  /** posiciones dadas por la app o movidas a mano (null: acomodo automático) */
  let posicionesLibres: Record<string, PosicionNodo> | null = d.posiciones ? { ...d.posiciones } : null;
  /** con posiciones dadas: el gráfico del recorrido sin lugar propio, con su marco. Va a su lado y lo sigue */
  const alLado = new Map<string, string>();
  /** la disposición del núcleo, mientras valga (se deja de usar al mover un nodo a mano) */
  let delNucleo: DisposicionDelNucleo | null = d.disposicion ?? null;
  // (con lo del núcleo mandan sus posiciones, también sobre las que dio la app: él ya corrió lo que tapaba)
  if (delNucleo) posicionesLibres = Object.fromEntries(Object.entries(delNucleo.nodos).map(([k, u]) => [k, { x: u.x, y: u.y }]));
  /**
   * Lo que acomodó el núcleo deja de valer cuando cambia algo que cambia tamaños o modos (un valor, un
   * estado, plegar, el modo de una tarjeta, la configuración): desde ahí la web acomoda y traza como
   * siempre (con las posiciones de la app, si las dio).
   */
  function soltarNucleo() {
    if (!delNucleo) return;
    delNucleo = null;
    posicionesLibres = d.posiciones ? { ...d.posiciones } : null;
  }
  /** el esquema horizontal no entraba ni achicado: se muestra en vertical hasta que vuelva a entrar */
  let enVerticalPorAncho = false;
  // con posiciones dadas por la app (pensadas a lo ancho, como su lienzo), la escena va en horizontal
  // (con la disposición del núcleo, el modo con que la acomodó)
  const modoGeneral = (): Modo => (delNucleo ? delNucleo.modo ?? 'h' : posicionesLibres ? 'h' : enVerticalPorAncho ? 'v' : config.modo);
  const raiz = el('div', 'esc');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'esc-cables');
  const capaPuertos = el('div', 'esc-puertos');
  const lienzo = el('div', 'esc-lienzo');
  raiz.append(svg, lienzo, capaPuertos);
  if (!desplazar) raiz.classList.add('sin-desplazar');
  if (mover) raiz.classList.add('con-mover');
  /** nodos de gráfico: uno por tarjeta con `grafico`, conectado por cable desde su salida */
  const graficos = new Map<string, Grafico>();
  const idGrafico = (t: string) => `${t}·gráfico`;

  const marcos = d.marcos ?? [];
  // marcos dentro de marcos: cada tarjeta o marco de adentro tiene su marco padre
  const padreDe = new Map<string, DatosMarco>();
  marcos.forEach((m) => m.tarjetas.forEach((x) => padreDe.set(x, m)));
  const internas = new Set(padreDe.keys());
  const exteriores = d.tarjetas.filter((t) => !internas.has(t.id));
  const marcosAfuera = marcos.filter((m) => !internas.has(m.id));
  /** el marco de cada tarjeta de adentro */
  const marcoDe = new Map<string, DatosMarco>();
  d.tarjetas.forEach((t) => padreDe.has(t.id) && marcoDe.set(t.id, padreDe.get(t.id)!));
  /** de afuera hacia adentro: un marco y los que lo contienen */
  const cadena = (m: DatosMarco | undefined): DatosMarco[] => (m ? [m, ...cadena(padreDe.get(m.id))] : []);
  /** los marcos ordenados de adentro hacia afuera (los de adentro se arman primero) */
  const profundidad = (m: DatosMarco) => cadena(m).length;
  const marcosAdentroPrimero = [...marcos].sort((a, b) => profundidad(b) - profundidad(a));
  /**
   * Dónde vive cada id que no es un dato: los valores de adentro de un marco (estado actual, vuelta,
   * elemento, posición, túneles) viven en ese marco; sus salidas (estado final, historial, vueltas,
   * motivo, resultados) viven donde vive el marco; una tarjeta, en su marco.
   */
  const ambito = new Map<string, DatosMarco | undefined>();
  // (un Para cada puede juntar lo que sale de un marco de adentro: sus vueltas, su motivo)
  const usados = new Set([...d.tarjetas.flatMap((t) => t.entradas.map((e) => e.de)), ...marcos.flatMap((m) => (m.resultados ? [m.resultados.de] : []))]);
  for (const m of marcos) {
    const padre = padreDe.get(m.id);
    for (const e of m.estados) {
      ambito.set(estadoActual(m.id, e.id), m);
      ambito.set(estadoFinal(m.id, e.id), padre);
      ambito.set(historial(m.id, e.id), padre);
    }
    for (const x of [vueltaActual(m.id), elementoDe(m.id), posicionDe(m.id)]) ambito.set(x, m);
    for (const x of [salidaMarco(m.id, 'vueltas'), salidaMarco(m.id, 'motivo'), resultadosDe(m.id)]) ambito.set(x, padre);
  }
  d.tarjetas.forEach((t) => ambito.set(t.id, padreDe.get(t.id)));
  /** si `id` vive en `m` o en un marco de adentro de `m` (afuera de todo, `m` indefinido, contiene todo) */
  const contenido = (m: DatosMarco | undefined, id: string) => !m || cadena(ambito.get(id)).includes(m);
  /** cómo se llega desde adentro de `m` a un valor: directo si vive adentro, o por el túnel de `m` */
  const resolver = (m: DatosMarco | undefined, origen: string): string => (contenido(m, origen) ? origen : tunel(m!.id, origen));
  /** lo que usan adentro de un marco (sus tarjetas, sus marcos de adentro) y viene de afuera: entra por túneles */
  const deAfuera = (m: DatosMarco): string[] => {
    const usos: string[] = [];
    const recorrer = (x: DatosMarco) => {
      for (const id of x.tarjetas) {
        const t = d.tarjetas.find((y) => y.id === id);
        if (t) usos.push(...t.entradas.map((e) => e.de));
        const sub = marcos.find((y) => y.id === id);
        if (sub) {
          usos.push(...sub.estados.flatMap((e) => (e.inicial ? [e.inicial] : [])));
          if (sub.lista?.de) usos.push(sub.lista.de);
          usos.push(...usosDelMarco(sub).map((e) => e.de));
          recorrer(sub);
        }
      }
    };
    recorrer(m);
    // lo que usan los valores iniciales y la lista escritos en el marco: entra igual, aunque no siga adentro
    usos.push(...usosDelMarco(m).map((e) => e.de));
    return [...new Set(usos.filter((x) => !contenido(m, x)))];
  };
  /** el símbolo de algo que da un marco (su valor final, sus vueltas, su lista), para el túnel de otro */
  const simboloDeMarco = (id: string): Nodo | undefined => {
    for (const m of marcos) {
      for (const e of m.estados) if (id === estadoFinal(m.id, e.id) || id === historial(m.id, e.id) || id === estadoActual(m.id, e.id)) return e.simbolo;
      if (id === salidaMarco(m.id, 'vueltas')) return txt('vueltas');
      if (id === salidaMarco(m.id, 'motivo')) return txt('motivo');
      if (id === resultadosDe(m.id)) return m.resultados?.simbolo;
      if (id === elementoDe(m.id)) return m.lista?.elemento;
      if (id === posicionDe(m.id)) return m.lista?.posicion ?? v('i');
    }
    return d.datos.find((x) => x.id === id)?.simbolo ?? d.tarjetas.find((x) => x.id === id)?.resultado?.simbolo;
  };
  /** las entradas de una tarjeta de adentro: lo de afuera llega por el túnel de su marco */
  const entradasDe = (t: DatosTarjeta) => {
    const m = padreDe.get(t.id);
    return m ? t.entradas.map((e) => ({ ...e, de: resolver(m, e.de) })) : t.entradas;
  };
  /** las salidas de un marco que se muestran: las pedidas y las que usa alguna tarjeta */
  const salidasDe = (m: DatosMarco) => ({
    vueltas: !!m.salidas?.vueltas || usados.has(salidaMarco(m.id, 'vueltas')),
    motivo: !!m.salidas?.motivo || usados.has(salidaMarco(m.id, 'motivo')),
    historial: m.estados.filter((e) => m.salidas?.historial?.includes(e.id) || usados.has(historial(m.id, e.id)) || cableDeRecorrido(m) === historial(m.id, e.id)),
  });
  /** si el marco muestra el registro de la vuelta k */
  const conVueltaK = (m: DatosMarco) => !!m.vuelta?.mostrar || usados.has(vueltaActual(m.id));
  /** salidas de las tarjetas de bloque (Zona, Hoja, Libro): cada una sale de su tarjeta */
  const salidasBloque = new Map<string, { t: DatosTarjeta; valor?: Valor }>();
  d.tarjetas.forEach((t) => t.bloque?.salidas?.forEach((x) => salidasBloque.set(x.id, { t, valor: x.valor })));
  const nodosSalida = d.salidas ?? [];
  /** los ids de afuera, en el último acomodo */
  let idsAfuera: string[] = [];
  /** el elemento de cada id de afuera, en el último armado (para mover a mano) */
  let elementos = new Map<string, HTMLElement>();
  /** las condiciones de alto de un marco: sus tarjetas con la faceta alto */
  const altosDe = (m: DatosMarco) => d.tarjetas.filter((t) => m.tarjetas.includes(t.id) && t.alto);
  const conGrafico = exteriores.filter((t) => t.grafico);
  /** el gráfico del recorrido de cada marco de afuera que lo pide, si su traza da para uno */
  const recorridos = new Map<string, RecorridoMarco>(marcosAfuera.flatMap((m) => (m.recorrido ? [[m.id, m.recorrido] as const] : [])));
  const datosDeRecorrido = new Map<string, ReturnType<typeof graficoDeRecorrido>>();
  const recorridoDe = (m: DatosMarco) => {
    if (!recorridos.has(m.id)) return null;
    let g = datosDeRecorrido.get(m.id);
    if (g === undefined) datosDeRecorrido.set(m.id, (g = graficoDeRecorrido(m, recorridos.get(m.id))));
    return g;
  };
  /** la salida del marco de la que sale el cable de su gráfico */
  const cableDeRecorrido = (m: DatosMarco): string | null => {
    const g = recorridoDe(m);
    return g ? g.recorrido.de[g.ejes!.salida!] : null;
  };
  const conRecorrido = () => marcosAfuera.filter((m) => recorridoDe(m));
  /** programas abiertos por dentro (faceta grupo) y vuelta elegida de cada marco (faceta ejecución) */
  const gruposAbiertos = new Set<string>(abiertosIniciales ?? []);
  const idGrupo = (t: string) => `${t}·grupo`;
  const vueltaDe = new Map<string, number>();
  const configDeRecorrido = new Map<string, Configuracion>();
  const propiedadesDeRecorrido = new Map<string, PropiedadesGrafico>();
  const codigoDeRecorrido = (i: number) => `RE‑${String(i + 1).padStart(2, '0')}`;
  const anidadas = new Map<string, Escena>();
  /** los programas abiertos que traen posiciones y se acomodaron solos (porque el esquema va en vertical) */
  const sinPosiciones = new Set<string>();
  /** nodo «Proceso de cálculo» de cada tarjeta (con la opción «pasos»), conectado desde su salida */
  const idProceso = (t: string) => `${t}·proceso`;
  let capas: string[][] = [];
  let pasos = new Map<string, string[]>();
  const capasMarco = new Map<string, string[][]>();
  /** ids de puertos que, para la disposición, son otro nodo (un estado final es su marco; un registro, su columna) */
  const alias = new Map<string, string>();
  const nodoDe = (id: string) => alias.get(id) ?? id;
  /** capas y pasos de los cables: afuera y dentro de cada marco */
  function disposicion() {
    alias.clear();
    const conProceso = config.pasos ? exteriores : [];
    for (const m of marcos) {
      for (const e of m.estados) {
        alias.set(estadoFinal(m.id, e.id), m.id);
        alias.set(historial(m.id, e.id), m.id);
        alias.set(estadoActual(m.id, e.id), `${m.id}·izq`);
        alias.set(`${m.id}:${e.id}:der`, `${m.id}·der`);
      }
      for (const x of [salidaMarco(m.id, 'vueltas'), salidaMarco(m.id, 'motivo'), resultadosDe(m.id)]) alias.set(x, m.id);
      for (const x of [vueltaActual(m.id), elementoDe(m.id), posicionDe(m.id)]) alias.set(x, `${m.id}·izq`);
      alias.set(`${m.id}:resultados:der`, `${m.id}·der`);
    }
    for (const [id, { t }] of salidasBloque) alias.set(id, t.id);
    for (const m of marcos) {
      for (const o of deAfuera(m)) alias.set(tunel(m.id, o), `${m.id}·izq`);
    }
    /** lo que entra a un marco desde donde está (su padre): estados iniciales, la lista y los túneles */
    const entraAlMarco = (m: DatosMarco) => [...m.estados.flatMap((e) => (e.inicial ? [e.inicial] : [])), ...(m.lista?.de ? [m.lista.de] : []), ...deAfuera(m)].map((o) => resolver(padreDe.get(m.id), o));
    const abiertos = exteriores.filter((t) => t.grupo && gruposAbiertos.has(t.id));
    const ids = [...d.datos.map((x) => x.id), ...exteriores.map((t) => t.id), ...marcosAfuera.map((m) => m.id), ...conGrafico.map((t) => idGrafico(t.id)), ...conRecorrido().map((m) => idGrafico(m.id)), ...conProceso.map((t) => idProceso(t.id)), ...abiertos.map((t) => idGrupo(t.id)), ...nodosSalida.map((x) => x.id)];
    idsAfuera = ids;
    const aristas = [
      ...exteriores.flatMap((t) => t.entradas.map((e, i) => ({ de: nodoDe(e.de), a: t.id, puerto: i / Math.max(1, t.entradas.length) }))),
      ...marcosAfuera.flatMap((m) => entraAlMarco(m).map((o) => ({ de: nodoDe(o), a: m.id }))),
      ...conGrafico.map((t) => ({ de: t.id, a: idGrafico(t.id) })),
      ...conRecorrido().map((m) => ({ de: m.id, a: idGrafico(m.id) })),
      ...conProceso.map((t) => ({ de: t.id, a: idProceso(t.id) })),
      ...abiertos.map((t) => ({ de: t.id, a: idGrupo(t.id) })),
      ...nodosSalida.map((x) => ({ de: nodoDe(x.de), a: x.id })),
    ];
    const afuera = disponer(ids, aristas);
    capas = afuera.capas;
    deVuelta = new Set(afuera.vuelta.map((e) => `${e.de}→${e.a}`));
    crucesHueco = afuera.cruces;
    // con posiciones dadas, los cables van directo: sin pasos por las capas
    pasos = posicionesLibres ? new Map() : new Map(afuera.pasos);
    // adentro de cada marco: registros a la izquierda, tarjetas (y marcos de adentro), registros a la derecha
    capasMarco.clear();
    for (const m of marcos) {
      const izq = `${m.id}·izq`;
      const der = `${m.id}·der`;
      const nuevos = new Set([...m.estados.map((e) => e.nuevo), ...(m.resultados ? [m.resultados.de] : [])]);
      const aristasM = [
        ...d.tarjetas.filter((t) => m.tarjetas.includes(t.id)).flatMap((t) => entradasDe(t).map((e) => ({ de: nodoDe(e.de), a: t.id }))),
        ...marcos.filter((x) => m.tarjetas.includes(x.id)).flatMap((x) => entraAlMarco(x).map((o) => ({ de: nodoDe(o), a: x.id }))),
        // lo que sale por la derecha: un estado nuevo o la lista de resultados (que puede venir de un
        // marco de adentro, como las vueltas de un Iterar: entonces el cable sale de ese marco)
        ...[...nuevos].map(nodoDe).filter((n, j, xs) => m.tarjetas.includes(n) && xs.indexOf(n) === j).map((n) => ({ de: n, a: der })),
      ];
      const adentro = disponer([izq, ...m.tarjetas, der], aristasM);
      // la columna de la derecha va siempre en la última capa (aunque no le llegue ningún cable)
      const ult = adentro.capas.length - 1;
      const kDer = adentro.capas.findIndex((c) => c.includes(der));
      if (kDer >= 0 && kDer < ult && !aristasM.some((x) => x.a === der)) {
        adentro.capas[kDer] = adentro.capas[kDer].filter((x) => x !== der);
        adentro.capas[ult].push(der);
      }
      capasMarco.set(m.id, adentro.capas);
      adentro.vuelta.forEach((e) => deVuelta.add(`${e.de}→${e.a}`));
      adentro.pasos.forEach((v, k) => pasos.set(k, v));
    }
    raiz.dataset.ciclo = deVuelta.size ? 'si' : 'no';
  }
  let pasoDe = new Map<string, HTMLElement>();
  let crucesHueco: number[] = [];
  /** las referencias que cierran un ciclo (cálculo iterativo): van con un cable de vuelta punteado */
  let deVuelta = new Set<string>();

  /** con el trazo «recto», los datos ya se corrieron hacia los puertos que alimentan (se rehace en armar) */
  let datosAlineados = false;
  function armar() {
    datosAlineados = false;
    aplicarConfig(raiz, config);
    raiz.classList.toggle('editando', !!edicion);
    disposicion();
    const e = config.notaciones;
    const elemento = new Map<string, HTMLElement>();
    for (const x of d.datos) {
      // un vector o una matriz: entre corchetes, con su dimensión al lado (la caja deja de ser píldora)
      const p = esArreglo(x.valor) && x.vista === 'compacta'
        ? el('span', 'dato arreglo compacta', dibujar(fila(x.simbolo, rel('=')), e), vistaCompacta(x.valor), el('span', 'dim', textoDeDimension(x.valor)))
        : esArreglo(x.valor)
        ? el('span', 'dato arreglo', dibujar(fila(x.simbolo, rel('='), arbolDeValor(x.valor, x.decimales)), e), el('span', 'dim', textoDeDimension(x.valor)))
        : x.valor === undefined || x.valor === null
        ? el('span', 'dato sin-valor', dibujar(x.simbolo, e)) // todavía sin valor (la app no lo calculó): solo el símbolo, como lo mide el núcleo
        : el('span', 'dato', dibujar(fila(x.simbolo, rel('=')), e), spanDeValor(x.valor, formatoDe(e), x.decimales));
      if (x.unidad) p.append(el('span', 'u', x.unidad));
      p.dataset.out = x.id;
      // como las tarjetas, el dato lleva su id en data-n (para los menús de la app y las pruebas)
      p.dataset.n = x.id;
      p.dataset.tipo = tipoDeValor(x.valor);
      if (x.ayuda) p.title = x.ayuda;
      if (x.externo) p.classList.add('externo');
      // un dato que se arrastra: es un deslizador para el teclado y los lectores de pantalla
      if (x.ajuste && !x.externo && typeof x.valor === 'number') {
        p.classList.add('arrastrable');
        p.tabIndex = 0;
        p.setAttribute('role', 'slider');
        p.setAttribute('aria-valuemin', String(x.ajuste.min));
        p.setAttribute('aria-valuemax', String(x.ajuste.max));
        p.setAttribute('aria-valuenow', String(x.valor));
        p.setAttribute('aria-label', nombreDato(x));
        p.setAttribute('aria-valuetext', textoDato(x) + (x.unidad ? ` ${x.unidad}` : ''));
      }
      if (arrastrando === x.id) p.classList.add('arrastrando');
      // clic derecho: animar el dato (si se arrastra) y lo del editor
      const animable = !!x.ajuste && !x.externo && typeof x.valor === 'number';
      if (edicion || animable) {
        p.tabIndex = 0;
        conMenu(p, (cx, cy) => abrirMenu(cx, cy, `Dato ${textoDato(x)}`, [...(animable ? menuAnimar(x) : []), ...(edicion ? edicion.menuNodo(x.id) : [])], raiz));
      }
      if (osciladores.get(x.id)?.activo) p.classList.add('animado');
      if (chispa && !esArreglo(x.valor)) lugarDeChispa(p.querySelector('.v') ?? p.lastChild, x.id);
      elemento.set(x.id, p);
    }
    // nodos de salida: una píldora al final de los cables, con el valor de lo que le llega
    for (const x of nodosSalida) {
      const val = x.valor ?? valorDe(x.de);
      const conValor = val !== undefined && !(typeof val === 'number' && !Number.isFinite(val));
      const p = el('span', 'dato salida-nodo', dibujar(conValor ? fila(x.simbolo, rel('=')) : x.simbolo, e));
      if (conValor) p.append(esArreglo(val) ? el('span', 'dim', textoDeDimension(val)) : spanDeValor(val, formatoDe(e), x.decimales));
      if (x.unidad) p.append(el('span', 'u', x.unidad));
      p.dataset.in = x.de;
      p.dataset.borde = 'propio';
      p.dataset.n = x.id;
      if (x.color) p.style.setProperty('--c', `var(--${x.color})`);
      elemento.set(x.id, p);
    }
    d.tarjetas.forEach((t0, i) => {
      let t = t0;
      const dec = decimalesPropios.get(t.id);
      // faceta ejecución: si se recorre una vuelta, la tarjeta de adentro muestra su valor en esa vuelta
      const mt = marcoDe.get(t.id);
      // sin vuelta elegida, una tarjeta sin valor muestra el de la última vuelta (no «resultado simbólico»)
      const ultima = mt?.traza?.tarjetas?.length ? mt.traza.tarjetas.length - 1 : undefined;
      const k = mt ? vueltaDe.get(mt.id) ?? (t.resultado?.valor === undefined ? ultima : undefined) : undefined;
      const enVuelta = k !== undefined ? mt!.traza?.tarjetas?.[k]?.[t.id] : undefined;
      if (enVuelta !== undefined && t.resultado) t = { ...t, resultado: { ...t.resultado, valor: conCifras(enVuelta, 8) } };
      // el cálculo desplegado: la fórmula con los números puestos (si se puede resolver con números)
      let desarrollo: Nodo | undefined;
      if ((desplegadoPropio.get(t.id) ?? config.calculo === 'numeros') && typeof t.resultado?.valor === 'number' && !mt) {
        const pr = proceso(t.ecuacion, t.entradas.map((x) => ({ simbolo: x.simbolo, valor: valorDe(x.de) })), e, formatoDe(e));
        if (pr.resultado !== null && pr.lineas.length > 1) desarrollo = pr.lineas[1];
      }
      const tj = crearTarjeta({ ...t, desarrollo, entradas: entradasDe(t), codigo: t.codigo ?? codigo(i), modo: modoPropio.get(t.id) ?? t.modo ?? modoGeneral(), resultado: t.resultado && dec !== undefined ? { ...t.resultado, decimales: dec } : t.resultado }, e);
      // casos (SI): la rama que vale, resaltada; las otras, tenues (sin cambiar el tamaño de la tarjeta)
      const grillaCasos = tj.querySelector<HTMLElement>('.ec .m-casos');
      // la rama la elige la app (rama: −1 es «si no», la última) o la calcula el esquema
      const filasCasos = grillaCasos ? grillaCasos.children.length / 2 : 0;
      const ramas = t.rama !== undefined && filasCasos
        ? { activa: t.rama < 0 ? filasCasos - 1 : Math.min(t.rama, filasCasos - 1), cumple: new Array<boolean | null>(filasCasos).fill(null), valores: [] }
        : mt ? null : evaluarCasos(t.ecuacion, t.entradas.map((x) => ({ simbolo: x.simbolo, valor: valorDe(x.de) })), e);
      if (ramas && grillaCasos && ramas.activa >= 0) {
        const celdas = [...grillaCasos.children] as HTMLElement[];
        ramas.cumple.forEach((c, k) => {
          const [a, b] = [celdas[2 * k], celdas[2 * k + 1]];
          a?.classList.add(k === ramas.activa ? 'm-activa' : 'm-inactiva');
          b?.classList.add(k === ramas.activa ? 'm-activa' : 'm-inactiva');
          if (b && c !== null) b.setAttribute('aria-label', `${b.textContent?.trim() ?? ''}: ${c ? 'se cumple' : 'no se cumple'}`);
        });
      }
      if (chispa && !mt) {
        const valorRes = tj.querySelector('.res > .v');
        if (valorRes) lugarDeChispa(valorRes, t.id);
      }
      // cada lugar de la ecuación donde aparece una entrada: para iluminar sus usos y revelar su número
      const ecEl = tj.querySelector<HTMLElement>('.ec');
      if (ecEl) {
        marcarUsos(ecEl, t.entradas, e);
        ecEl.querySelectorAll<HTMLElement>('[data-uso]').forEach((u) => {
          if (!revelados.has(u.dataset.uso!)) return;
          const tx = textoDeValor(u.dataset.uso!);
          if (tx === null) return;
          u.replaceChildren(spanValor(tx, 'm-revelado'));
          u.classList.add('revelado');
        });
      }
      conMenu(tj, (x, y) => menuTarjeta(t0, tj, x, y));
      // plegada: solo el título, las entradas y la salida (doble clic en el título la pliega o despliega)
      if (plegadas.has(t.id)) tj.classList.add('plegada');
      tj.querySelector('.tit')?.addEventListener('dblclick', (ev) => {
        ev.preventDefault();
        plegar(t.id);
      });
      tj.setAttribute('aria-label', `${t.titulo}. Mayús+F10: propiedades`);
      elemento.set(t.id, tj);
    });
    // gráficos: se crean una vez (conservan los roles elegidos) y siguen la configuración del esquema
    for (const t of conGrafico) {
      const id = idGrafico(t.id);
      let g = graficos.get(id);
      if (!g) {
        g = crearGrafico({ ...t.grafico!, codigo: t.grafico!.codigo ?? `GR‑${String(d.tarjetas.indexOf(t) + 1).padStart(2, '0')}` }, { ...config, conPanel: false, entradaDe: t.id });
        graficos.set(id, g);
      } else void g.configurar(config);
      const m = g.raiz.querySelector<HTMLElement>('.grf-marco')!;
      m.dataset.n = id;
      m.dataset.modo = modoGeneral();
      elemento.set(id, g.raiz);
    }
    for (const m of conRecorrido()) {
      const id = idGrafico(m.id);
      let g = graficos.get(id);
      if (!g) {
        g = crearGrafico({ ...recorridoDe(m)!, codigo: codigoDeRecorrido(marcos.indexOf(m)) }, {
          ...config, conPanel: false, entradaDe: m.id, propiedades: propiedadesDeRecorrido.get(m.id),
          alCambiarPropiedades: (p) => propiedadesDeRecorrido.set(m.id, p),
          alElegir: (k) => elegirVuelta(m, k, false),
          menuPropio: () => [seccionRecorrido(m)],
          alCambiarEjes: (e) => {
            const { traspuesto, logVariable, logSalida, salida } = e;
            const antes = recorridos.get(m.id) ?? {};
            const nuevo: RecorridoMarco = { ...antes, estado: salida, ejes: { traspuesto, logVariable, logSalida } };
            // otro estado: cambia el cable que le llega; los ejes los cambia el gráfico solo
            if (salida !== recorridoDe(m)?.ejes?.salida) return ponerRecorrido(m.id, nuevo);
            recorridos.set(m.id, nuevo);
            alCambiarRecorrido?.(m.id, nuevo);
          },
        });
        graficos.set(id, g);
      } else if (configDeRecorrido.get(id) !== config) void g.configurar(config); // (si no cambió, no se arma de nuevo: perdería el foco)
      configDeRecorrido.set(id, config);
      const k = vueltaDe.get(m.id);
      g.elegir(k ?? null);
      const caja = g.raiz.querySelector<HTMLElement>('.grf-marco')!;
      caja.dataset.n = id;
      caja.dataset.modo = modoGeneral();
      elemento.set(id, g.raiz);
    }
    // procesos de cálculo: un nodo por tarjeta, a continuación de ella
    if (config.pasos) {
      const fmt = formatoDe(e);
      exteriores.forEach((t) => {
        const i = d.tarjetas.indexOf(t);
        const pr = proceso(t.ecuacion, t.entradas.map((x) => ({ simbolo: x.simbolo, valor: valorDe(x.de) })), e, fmt);
        const nodoP = crearNodoProceso({
          de: t.id, titulo: t.titulo, codigo: t.codigo ?? codigo(i), simbolo: t.resultado?.simbolo ?? pr.izquierda ?? fila(), color: t.color,
          unidad: t.resultado?.unidad, valorTarjeta: valorEscribible(t.resultado?.valor), proceso: pr,
        }, e, fmt);
        const m = nodoP.querySelector<HTMLElement>('.grf-marco')!;
        m.dataset.n = idProceso(t.id);
        m.dataset.modo = modoGeneral();
        elemento.set(idProceso(t.id), nodoP);
      });
    }
    const nodo = (id: string) => {
      if (!id.startsWith(PASO)) return elemento.get(id)!;
      const i = el('i', 'esc-paso');
      i.dataset.paso = id;
      return i;
    };
    // grupos abiertos: el programa por dentro, como un esquema anidado conectado a la tarjeta
    for (const t of exteriores) {
      if (!t.grupo || !gruposAbiertos.has(t.id)) continue;
      // las posiciones de un programa están pensadas a lo ancho: si este esquema va en vertical, no se usan
      // y el programa se acomoda solo. Al cambiar de modo se arma de nuevo
      const sinPos = modoGeneral() === 'v' && !!(t.grupo.escena.posiciones || t.grupo.escena.disposicion);
      let sub = anidadas.get(t.id);
      if (sub && sinPos !== sinPosiciones.has(t.id)) sub = undefined;
      if (sinPos) sinPosiciones.add(t.id);
      else sinPosiciones.delete(t.id);
      if (!sub) {
        // el programa por dentro va en el mismo modo que este esquema (si este pasó a vertical porque no
        // entraba, el de adentro también): con modos distintos, los estilos de uno se mezclan en el otro
        const adentro = sinPos ? { ...t.grupo.escena, posiciones: undefined, disposicion: undefined } : t.grupo.escena;
        sub = crearEscena(adentro, { ...config, modo: modoGeneral(), conPanel: false, pasos: false, ajustarAncho: false });
        anidadas.set(t.id, sub);
      } else void sub.configurar({ ...config, modo: modoGeneral(), pasos: false, ajustarAncho: false });
      const caja = el('div', 'grp');
      caja.dataset.n = idGrupo(t.id);
      caja.dataset.modo = modoGeneral();
      const entra = el('span', 'grp-entra', dibujar(t.resultado?.simbolo ?? fila(), e));
      entra.dataset.in = t.id;
      caja.append(el('div', 'grp-tit', entra, el('span', 'grp-nombre', `${t.grupo.nombre} por dentro`)), sub.raiz);
      elemento.set(idGrupo(t.id), caja);
    }
    // marcos: su lienzo interior, con los registros en el borde
    for (const m of marcosAdentroPrimero) elemento.set(m.id, armarMarco(m, elemento, nodo));
    elementos = elemento;
    lienzo.classList.toggle('libre', !!posicionesLibres);
    if (posicionesLibres) {
      // posiciones dadas: cada nodo donde dice la app; los que no tienen, debajo de todo, salvo el gráfico del
      // recorrido, que va al lado de su marco (ver correrLoTapado)
      const pos = posicionesLibres;
      for (const m of conRecorrido()) {
        const g = idGrafico(m.id);
        if (!pos[g] && pos[m.id]) alLado.set(g, m.id);
        if (alLado.has(g)) pos[g] = { x: 0, y: 0 };
      }
      let abajo = Math.max(0, ...Object.values(pos).map((x) => x.y + (x.alto ?? 120))) + 40;
      lienzo.replaceChildren(...idsAfuera.map((id) => {
        const n = nodo(id);
        let q = pos[id];
        if (!q) {
          q = pos[id] = { x: 0, y: abajo };
          abajo += 140;
        }
        n.style.left = `${q.x}px`;
        n.style.top = `${q.y}px`;
        if (q.ancho) n.style.minWidth = `${q.ancho}px`;
        if (q.alto) n.style.minHeight = `${q.alto}px`;
        return n;
      }));
    } else lienzo.replaceChildren(...capas.map((c) => el('div', 'esc-capa', ...c.map(nodo))));
    if (chispa) raiz.querySelectorAll<HTMLElement>('.esc-chispa').forEach((x) => x.closest('.esc') === raiz && chispa(x.dataset.de!, x));
    // regla de las zonas cargadas: un hueco con cruces que no se pudieron evitar se ensancha, así los
    // cruces se reparten y se cortan con más ángulo en vez de amontonarse junto a los puertos
    [...lienzo.children].forEach((c, k) => {
      const n = k > 0 ? crucesHueco[k - 1] ?? 0 : 0;
      if (n > 0) (c as HTMLElement).style.setProperty('--hueco', `${Math.min(96, 16 + n * 14)}px`);
    });
    // con la disposición del núcleo, adentro de cada marco los huecos van ensanchados como los dejó él
    if (delNucleo?.huecos_de_marco) {
      for (const [id, huecos] of Object.entries(delNucleo.huecos_de_marco)) {
        const caja = lienzo.querySelector<HTMLElement>(`.mrc[data-n="${escaparSel(id)}"]`);
        const capa = caja && [...caja.querySelectorAll<HTMLElement>('.esc-capa')].find((c) => c.closest('.mrc') === caja);
        const capas = capa?.parentElement ? ([...capa.parentElement.children].filter((c) => c.classList.contains('esc-capa')) as HTMLElement[]) : [];
        capas.forEach((c, i) => {
          if (huecos[i]) c.style.setProperty('--hueco', `${huecos[i]}px`);
        });
      }
    }
    pasoDe = new Map();
    lienzo.querySelectorAll<HTMLElement>('.esc-paso').forEach((p) => pasoDe.set(p.dataset.paso!, p));
    raiz.classList.toggle('mh', modoGeneral() === 'h');
    raiz.classList.toggle('mv', modoGeneral() === 'v');
  }
  /** Un marco: franja con el tipo, el nombre, la condición y cómo terminó; adentro, sus capas. */
  function armarMarco(m: DatosMarco, elemento: Map<string, HTMLElement>, nodo: (id: string) => HTMLElement): HTMLElement {
    const e = config.notaciones;
    const fmt = formatoDe(e);
    const caja = el('div', 'mrc');
    caja.dataset.n = m.id;
    caja.dataset.modo = modoGeneral();
    caja.style.setProperty('--lazos', String(m.estados.length));
    caja.setAttribute('role', 'group');
    caja.setAttribute('aria-label', `${m.tipo === 'paraCada' ? 'Para cada' : 'Iterar'}: ${m.titulo}`);
    const tit = el('div', 'mrc-tit', el('span', 'mrc-tipo', m.tipo === 'paraCada' ? 'Para cada' : 'Iterar'), el('span', 'mrc-nombre', m.titulo));
    // «hasta …»: la condición del marco y las de sus tarjetas de alto, unidas por «o», con su tolerancia
    const condiciones: Node[] = [];
    // (cada fórmula en su caja: en vertical va girada entera, ver `acomodarLomos`)
    const formula = (n: Nodo) => el('span', 'mrc-ec', dibujar(n, e));
    if (m.condicion) condiciones.push(formula(m.condicion));
    for (const t of altosDe(m)) {
      condiciones.push(formula(t.ecuacion));
      if (t.alto?.tolerancia !== undefined) condiciones.push(el('span', 'mrc-et', `(tol. ${typeof t.alto.tolerancia === 'number' ? escribirNumero(t.alto.tolerancia, fmt) : t.alto.tolerancia})`));
    }
    if (condiciones.length) {
      const c = el('span', 'mrc-cond', el('span', 'mrc-et', 'hasta'));
      condiciones.forEach((x, i) => {
        if (i > 0 && !(x as HTMLElement).classList?.contains('mrc-et')) c.append(el('span', 'mrc-et', 'o'));
        c.append(x);
      });
      tit.append(c);
    }
    if (m.maximo) tit.append(el('span', 'mrc-et', `máx. ${m.maximo} vueltas`));
    const k = vueltaDe.get(m.id);
    if (k !== undefined) tit.append(el('span', 'mrc-vuelta', `vuelta ${k + 1} de ${m.traza?.estados.length ?? '?'}`));
    else if (m.resultado) {
      // terminó bien (convergió, se cumplió la condición o recorrió la lista): tono neutro con ✓, sin usar el verde de la
      // paleta (se confundía con una variable). Si llegó al máximo o falló, en el color de aviso
      const bien = m.resultado.motivo === 'convergió' || m.resultado.motivo === 'condición cumplida' || m.resultado.motivo === 'lista recorrida';
      tit.append(el('span', bien ? 'mrc-fin' : 'mrc-fin aviso', `${bien ? '✓ ' : ''}${m.resultado.vueltas} ${m.resultado.vueltas === 1 ? 'vuelta' : 'vueltas'} · ${m.resultado.motivo}`));
    }
    caja.tabIndex = 0;
    if (m.traza) caja.title = 'Clic derecho: recorrer las vueltas (o las flechas ← → con el marco elegido)';
    conMenu(caja, (x, y) => menuMarco(m, x, y));
    caja.addEventListener('keydown', (ev) => {
      if (!m.traza || ev.target !== caja || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight')) return;
      ev.preventDefault();
      const n = m.traza.estados.length;
      const actual = vueltaDe.get(m.id) ?? n;
      elegirVuelta(m, Math.max(0, Math.min(n - 1, actual + (ev.key === 'ArrowRight' ? 1 : -1))));
    });
    // primero los valores de afuera y abajo los estados: así la vuelta, que pasa por abajo, no cruza ningún túnel
    const padre = padreDe.get(m.id);
    const izq = el('div', 'mrc-regs izq');
    /** un registro: su símbolo (y su valor, si lo tiene), qué entra (de afuera) y qué sale (adentro) */
    const registro = (simbolo: Nodo, entra: string | undefined, sale: string, titulo: string, clase = '', valor?: Valor, tipo?: TipoValor) => {
      const conValor = valor !== undefined && !(typeof valor === 'number' && !Number.isFinite(valor));
      const r = el('span', `mrc-reg${clase ? ` ${clase}` : ''}`, dibujar(conValor ? fila(simbolo, rel('=')) : simbolo, e));
      if (conValor) {
        if (esArreglo(valor)) r.append(el('span', 'dim', textoDeDimension(valor)));
        else r.append(spanDeValor(conCifras(valor, 6) as Exclude<Valor, unknown[]>, fmt));
      }
      if (entra) r.dataset.in = entra;
      r.dataset.out = sale;
      r.dataset.tipo = tipo ?? tipoDeValor(valor);
      r.title = titulo;
      return r;
    };
    for (const o of deAfuera(m)) {
      const escritos = usosDelMarco(m).find((x) => x.de === o);
      const sim = d.tarjetas.flatMap((t) => t.entradas).find((x) => x.de === o)?.simbolo ?? escritos?.simbolo ?? marcos.flatMap(usosDelMarco).find((x) => x.de === o)?.simbolo ?? simboloDeMarco(o) ?? m.lista?.simbolo;
      izq.append(registro(sim ?? fila(), resolver(padre, o), tunel(m.id, o), escritos ? 'Valor de afuera que usa lo escrito en el marco (un valor inicial o su lista)' : 'Valor de afuera que se usa en cada vuelta', 'tunel'));
    }
    // Para cada: la lista entra y adentro está el elemento de cada vuelta (x ∈ X) y su posición i
    if (m.lista) {
      const enVuelta = k !== undefined ? m.lista.valores?.[k] : undefined;
      izq.append(registro(fila(m.lista.elemento, rel('∈'), m.lista.simbolo), m.lista.de && resolver(padre, m.lista.de), elementoDe(m.id), 'Para cada: entra la lista; adentro, un elemento en cada vuelta', 'lista', enVuelta));
      izq.append(registro(m.lista.posicion ?? v('i'), undefined, posicionDe(m.id), 'Posición del elemento en la lista (desde 1)', 'propio', k !== undefined ? k + 1 : undefined));
    }
    // Iterar: el número de vuelta k, si alguna tarjeta lo usa
    if (conVueltaK(m)) izq.append(registro(m.vuelta?.simbolo ?? v('k'), undefined, vueltaActual(m.id), 'Número de vuelta', 'propio', k !== undefined ? k + (m.vuelta?.desde ?? 0) : undefined));
    for (const s of m.estados) {
      const vk = k !== undefined ? m.traza?.estados[k]?.[s.id] : undefined;
      // con valor, el registro se escribe como un dato: «xₖ = 1,5». Sin vuelta elegida, si el valor inicial
      // está escrito en el marco, lo dice: «x₀ = a/2»
      const escrito = vk === undefined && s.formulaInicial;
      izq.append(registro(
        escrito ? fila(conCero(s.simbolo), rel('='), s.formulaInicial!) : conVuelta(s.simbolo, false), s.inicial && resolver(padre, s.inicial), estadoActual(m.id, s.id),
        s.falta?.includes('inicial') ? 'Estado: le falta su valor inicial' : s.formulaInicial ? 'Estado: empieza con el valor escrito; adentro, el valor de cada vuelta' : 'Estado: entra el valor inicial; adentro, el valor de cada vuelta', s.falta?.includes('inicial') ? 'falta' : '', vk, tipoDeValor(vk ?? s.valorFinal),
      ));
    }
    // los registros de la izquierda, en el orden de los puertos que alimentan (la capa de la tarjeta y la
    // altura del puerto): así sus cables no se cruzan al salir
    {
      const capasM = capasMarco.get(m.id) ?? [];
      const capaDe = (id: string) => capasM.findIndex((c) => c.includes(id));
      const clave = (out: string) => {
        let mejor = Infinity;
        for (const t of d.tarjetas) {
          if (!m.tarjetas.includes(t.id)) continue;
          const es = entradasDe(t);
          es.forEach((e, i) => {
            if (resolver(m, e.de) === out) mejor = Math.min(mejor, capaDe(t.id) * 10 + i / Math.max(1, es.length));
          });
        }
        return mejor;
      };
      // primero, lo que entra de afuera en el orden de lo que lo da afuera (así no se cruzan al llegar a
      // los puertos del borde); después, en el orden de lo que alimentan adentro
      const padreM = padreDe.get(m.id);
      const capasAfuera = padreM ? capasMarco.get(padreM.id) ?? [] : capas;
      const rangoAfuera = (origen: string | undefined) => {
        if (!origen) return Infinity;
        const n = nodoDe(origen);
        const pos = posicionesLibres?.[n];
        if (pos && !padreM) return modoGeneral() === 'h' ? pos.y : pos.x;
        for (let c = 0; c < capasAfuera.length; c++) {
          const k = capasAfuera[c].indexOf(n);
          if (k >= 0) return c * 1000 + k;
        }
        return Infinity;
      };
      const regs = [...izq.children] as HTMLElement[];
      const claves = new Map(regs.map((r) => [r, rangoAfuera(r.dataset.in) * 100 + Math.min(clave(r.dataset.out ?? ''), 99)]));
      const ordenados = [...regs].sort((x, y) => (claves.get(x)! === claves.get(y)! ? 0 : claves.get(x)! < claves.get(y)! ? -1 : 1));
      if (ordenados.some((r, i) => r !== regs[i])) izq.replaceChildren(...ordenados);
    }
    const der = el('div', 'mrc-regs der');
    /** un registro de la derecha: sale del marco por su borde derecho (o de abajo) */
    const salida = (r: HTMLElement, n: string) => {
      r.dataset.borde = 'propio';
      r.dataset.n = n;
      r.dataset.salBorde = 'nodo';
      der.append(r);
    };
    for (const s of m.estados) {
      const vk1 = k !== undefined ? m.traza?.estados[k + 1]?.[s.id] : undefined;
      const valor = k !== undefined ? vk1 : s.valorFinal;
      const r = registro(conVuelta(s.simbolo, true), s.nuevo, estadoFinal(m.id, s.id), s.falta?.includes('siguiente') ? 'Estado: le falta el valor de la vuelta siguiente' : 'Estado: el valor nuevo de cada vuelta; el de la última sale del marco', s.falta?.includes('siguiente') ? 'falta' : '', valor);
      salida(r, `${m.id}:${s.id}:der`);
    }
    // Para cada: la lista de resultados que sale
    if (m.resultados) {
      const r = registro(m.resultados.simbolo, m.resultados.de, resultadosDe(m.id), 'Para cada: los resultados de todas las vueltas, en una lista', 'lista', m.resultados.valores, tipoDeValor(m.resultados.valores ?? []));
      salida(r, `${m.id}:resultados:der`);
    }
    // salidas del marco: el historial de un estado, las vueltas y el motivo
    const sal = salidasDe(m);
    for (const s of sal.historial) {
      const traza = (m.traza?.estados ?? []).map((x) => x[s.id]).filter((x) => x !== undefined && x !== null);
      // (la traza trae el valor al empezar cada vuelta: si no viene el del final, se suma, como en el recorrido)
      if (traza.length && traza.length === m.resultado?.vueltas && s.valorFinal !== undefined) traza.push(s.valorFinal);
      const valores = m.historiales?.[s.id] ?? (traza.length && traza.every((x) => typeof x === 'number') ? (traza as number[]) : undefined);
      salida(registro(sub(s.simbolo, v('k')), undefined, historial(m.id, s.id), `Historial de ${textoDe(s.simbolo) || s.id}: su valor en cada vuelta`, 'salida', valores, tipoDeValor(valores ?? [])), `${m.id}:${s.id}:historial:der`);
    }
    if (sal.vueltas) salida(registro(txt('vueltas'), undefined, salidaMarco(m.id, 'vueltas'), 'Cuántas vueltas dio', 'salida', m.resultado?.vueltas, 'numero'), `${m.id}:vueltas:der`);
    if (sal.motivo) salida(registro(txt('motivo'), undefined, salidaMarco(m.id, 'motivo'), 'Por qué paró', 'salida', m.resultado?.motivo, 'texto'), `${m.id}:motivo:der`);
    elemento.set(`${m.id}·izq`, izq);
    elemento.set(`${m.id}·der`, der);
    const interior = el('div', 'mrc-lienzo', ...(capasMarco.get(m.id) ?? []).map((c) => el('div', 'esc-capa', ...c.map(nodo))));
    caja.append(tit, interior);
    return caja;
  }

  // el aviso de que no entra a lo ancho, con la acción al lado: verlo en horizontal, desplazándose
  let horizontalForzado = false;
  const avisoTexto = el('span', '', 'No entra a lo ancho: se muestra en vertical.');
  const avisoBoton = el('button', 'esc-aviso-boton', 'Ver en horizontal (desplazando)') as HTMLButtonElement;
  avisoBoton.type = 'button';
  avisoBoton.addEventListener('click', () => {
    horizontalForzado = !horizontalForzado;
    enVerticalPorAncho = false;
    armar();
    redibujar();
  });
  const aviso = el('p', 'esc-aviso', avisoTexto, avisoBoton);
  aviso.setAttribute('role', 'status');
  aviso.hidden = true;
  raiz.append(aviso);

  /** la escala real de la escena en pantalla: un CSS zoom o un transform de algún contenedor (CELLS al 80 %) */
  const escalaRaiz = () => (raiz.offsetWidth ? raiz.getBoundingClientRect().width / raiz.offsetWidth : 1);
  const ZOOM_MINIMO = 0.72;
  /** el zoom elegido para ver la escena (acercar o alejar), de 0,3 a 2 */
  const vista = () => config.zoom;
  /** el achique para entrar a lo ancho (sin el zoom elegido): lo medido en la vista se divide por esto */
  const zoomAjuste = () => (parseFloat(lienzo.style.zoom) || 1) / vista();
  /**
   * Si el esquema no entra a lo ancho, se achica (hasta 72 %) en lugar de quedar recortado.
   * Devuelve si entra. Eso no depende del zoom elegido: con zoom, el esquema se dibuja a ese tamaño, pero
   * sigue en el modo que le toca por su ancho (acercar, alejar o ajustar no lo pasan de vertical a horizontal).
   */
  function encajar(): boolean {
    lienzo.style.zoom = '';
    acomodarLomos(); // (cada vez: si un hueco creció, el lomo es más largo y ocupa menos columnas)
    // con posiciones dadas, lo que crece corre a lo que tapa, y el lienzo mide lo que ocupan sus nodos
    if (posicionesLibres) {
      correrLoTapado();
      const hijos = [...lienzo.children] as HTMLElement[];
      lienzo.style.width = `${Math.max(0, ...hijos.map((h) => h.offsetLeft + h.offsetWidth)) + 8}px`;
      lienzo.style.height = `${Math.max(0, ...hijos.map((h) => h.offsetTop + h.offsetHeight)) + 8}px`;
    } else {
      lienzo.style.width = '';
      lienzo.style.height = '';
    }
    raiz.style.setProperty('--vista', String(vista()));
    /** con un zoom elegido (acercar o alejar), se respeta: no se achica para entrar a lo ancho */
    const poner = (z: number) => {
      lienzo.style.zoom = vista() !== 1 ? String(vista()) : z < 1 ? String(z) : '';
    };
    if (!config.ajustarAncho) {
      poner(1);
      return true;
    }
    const cs = getComputedStyle(raiz);
    const util = raiz.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    // el ancho del lienzo en píxeles propios (sin el zoom o el transform de los contenedores)
    const ancho = lienzo.getBoundingClientRect().width / escalaRaiz();
    if (!(util > 0 && ancho > util)) {
      poner(1);
      return true;
    }
    const z = Math.floor((util / ancho) * 1000) / 1000;
    poner(Math.max(ZOOM_MINIMO, z));
    return z >= ZOOM_MINIMO;
  }

  /**
   * Corre los datos (la primera capa) hacia los puertos que alimentan: cada uno quiere quedar enfrente de
   * la mediana de esos puertos; se respeta el orden y la separación de 12 px (regresión isotónica: los
   * que chocan se mueven juntos, al promedio de lo que quieren). Devuelve true si movió algo.
   */
  function alinearDatos(rutas: { o: { el: HTMLElement }; pasos: Paso[]; l: Puerto; ctx: HTMLElement }[]): boolean {
    const horizontal = modoGeneral() === 'h';
    const capa = [...lienzo.children].find((c) => c.classList.contains('esc-capa')) as HTMLElement | undefined;
    if (!capa) return false;
    const items = [...capa.children].filter((c) => !c.classList.contains('esc-paso')) as HTMLElement[];
    if (items.length < 1) return false;
    const R = raiz.getBoundingClientRect();
    const zR = raiz.offsetWidth ? R.width / raiz.offsetWidth : 1;
    const caja = (e: Element) => {
      const b = e.getBoundingClientRect();
      return horizontal ? { ini: (b.top - R.top) / zR, largo: b.height / zR } : { ini: (b.left - R.left) / zR, largo: b.width / zR };
    };
    // lo medido está achicado por el zoom del lienzo (ajuste al ancho): se pasa a medidas sin achicar
    const zl = parseFloat(lienzo.style.zoom) || 1;
    const L0 = caja(lienzo);
    const L = { ini: 0, largo: L0.largo / zl };
    const enLienzo = (v: number) => (v - L0.ini) / zl;
    const SEP = 12;
    const largos = items.map((e) => caja(e).largo / zl);
    const quiere = items.map((e) => {
      const destinos = rutas.filter((r) => r.o.el === e && r.ctx === lienzo).map((r) => {
        const p = r.pasos[0]?.ent ?? r.l;
        return enLienzo((horizontal ? p.y : p.x) * vista());
      }).sort((a, b) => a - b);
      const actual = caja(e);
      const centro = destinos.length ? destinos[Math.floor((destinos.length - 1) / 2)] : enLienzo(actual.ini) + actual.largo / zl / 2;
      return centro - actual.largo / zl / 2;
    });
    // corrido: cada uno, sin la suma de los anteriores, tiene que quedar en orden creciente
    const antes: number[] = [];
    let suma = 0;
    for (const l of largos) {
      antes.push(suma);
      suma += l + SEP;
    }
    const total = suma - SEP;
    if (total > L.largo + 0.5) return false;
    const bloques: { valor: number; peso: number; desde: number }[] = [];
    quiere.forEach((q, i) => {
      bloques.push({ valor: q - antes[i], peso: 1, desde: i });
      while (bloques.length > 1 && bloques[bloques.length - 2].valor > bloques[bloques.length - 1].valor) {
        const b = bloques.pop()!;
        const a = bloques[bloques.length - 1];
        a.valor = (a.valor * a.peso + b.valor * b.peso) / (a.peso + b.peso);
        a.peso += b.peso;
      }
    });
    const x = new Array<number>(items.length);
    bloques.forEach((b, k) => {
      const hasta = k + 1 < bloques.length ? bloques[k + 1].desde : items.length;
      for (let i = b.desde; i < hasta; i++) x[i] = Math.min(Math.max(b.valor, 0), L.largo - total) + antes[i];
    });
    const actuales = items.map((e) => enLienzo(caja(e).ini));
    if (x.every((v, i) => Math.abs(v - actuales[i]) < 1)) return false;
    // la capa ocupa todo el lienzo y cada dato se ubica con su margen
    capa.style.setProperty(horizontal ? 'height' : 'width', `${L.largo}px`);
    capa.style.justifyContent = 'flex-start';
    capa.style.flexWrap = 'nowrap';
    capa.style.maxWidth = 'none';
    items.forEach((e, i) => {
      const previo = i ? x[i - 1] + largos[i - 1] + SEP : 0;
      e.style.setProperty(horizontal ? 'margin-top' : 'margin-left', `${Math.round((x[i] - previo) * 10) / 10}px`);
    });
    return true;
  }

  /** Traza los cables. Devuelve true si tuvo que ensanchar un hueco (hay que ajustar y trazar de nuevo). */
  function cables(ensanchar = true): boolean {
    let rehacer = false;
    svg.replaceChildren();
    capaPuertos.replaceChildren();
    const horizontal = modoGeneral() === 'h';
    const R = raiz.getBoundingClientRect();
    // con un zoom elegido, los cables y los puertos se trazan en píxeles sin zoom y el dibujo entero se
    // escala: así conservan su grosor y su tamaño junto a las tarjetas
    const v = vista();
    // (primero en cero: si no, al alejar, la capa con el tamaño de antes seguiría estirando la escena)
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('width', String(raiz.scrollWidth / v));
    svg.setAttribute('height', String(raiz.scrollHeight / v));
    svg.style.transform = v !== 1 ? `scale(${v})` : '';
    capaPuertos.style.transform = v !== 1 ? `scale(${v})` : '';
    // medidas en píxeles propios del esquema: si el esquema está dentro de otro que se achicó (un programa
    // abierto por dentro), las medidas de pantalla se dividen por ese zoom
    const zR = raiz.offsetWidth ? R.width / raiz.offsetWidth : 1;
    const q = (e: Element) => {
      const b = e.getBoundingClientRect();
      const X = (x: number) => ((x - R.left) / zR + raiz.scrollLeft) / v;
      const Y = (y: number) => ((y - R.top) / zR + raiz.scrollTop) / v;
      return { l: X(b.left), r: X(b.right), t: Y(b.top), b: Y(b.bottom), cx: X((b.left + b.right) / 2), cy: Y((b.top + b.bottom) / 2) };
    };
    // el color de un cable: el de la primera pieza con color del símbolo (en ΣJ, la J, no la Σ en tinta)
    // (el de la paleta, no el del texto, que en modo claro va más oscuro para leerse mejor)
    const tonos = new Map<string, string>();
    const tonoDe = (clase: string) => {
      if (!tonos.has(clase)) {
        const muestra = el('span', '');
        muestra.style.color = `var(--g${clase.slice(1)})`;
        muestra.hidden = true;
        raiz.append(muestra);
        tonos.set(clase, getComputedStyle(muestra).color);
        muestra.remove();
      }
      return tonos.get(clase)!;
    };
    const colorDe = (e: Element) => {
      const conColor = e.querySelector('.c0, .c1, .c2, .c3, .c4, .c5');
      const clase = conColor && [...conColor.classList].find((c) => /^c[0-5]$/.test(c));
      return clase ? tonoDe(clase) : getComputedStyle(e.querySelector('.m-l') ?? e).color;
    };
    /** borde donde van los puertos: el de afuera, o el medio del doble marco (R2), según --puerto-inset */
    const qBorde = (e: HTMLElement) => {
      const b = q(e);
      const z = e.offsetWidth ? (b.r - b.l) / e.offsetWidth : 1; // escala del nodo en medidas del esquema
      const i = (parseFloat(getComputedStyle(e).getPropertyValue('--puerto-inset')) || 0) * z;
      return { ...b, l: b.l + i, r: b.r - i, t: b.t + i, b: b.b - i };
    };
    const tipoDe = (e: Element | null | undefined): TipoValor => ((e as HTMLElement | null)?.dataset?.tipo as TipoValor | undefined) ?? 'numero';
    type Salida = Puerto & { c: string; nodo?: string; lado?: string; el: HTMLElement; tipo?: TipoValor };
    const salidas = new Map<string, Salida>();
    /** lo que es de este esquema (no de un programa abierto por dentro, que dibuja sus propios cables) */
    const mio = (x: Element) => x.closest('.esc') === raiz;
    raiz.querySelectorAll<HTMLElement>('[data-out]').forEach((o) => {
      if (!mio(o)) return;
      // la salida final de un estado va sobre el borde derecho (o de abajo) del marco
      if (o.dataset.salBorde === 'nodo') {
        const f = o.closest<HTMLElement>('.mrc, .tj')!;
        const b = qBorde(f);
        const r = q(o);
        salidas.set(o.dataset.out!, horizontal ? { x: b.r, y: r.cy, dx: 1, dy: 0, c: colorDe(o), nodo: f.dataset.n, lado: 'der', el: f, tipo: tipoDe(o) } : { x: r.cx, y: b.b, dx: 0, dy: 1, c: colorDe(o), nodo: f.dataset.n, lado: 'aba', el: f, tipo: tipoDe(o) });
        return;
      }
      const b = q(o);
      salidas.set(o.dataset.out!, horizontal ? { x: b.r, y: b.cy, dx: 1, dy: 0, c: colorDe(o), nodo: o.dataset.out, lado: 'der', el: o, tipo: tipoDe(o) } : { x: b.cx, y: b.b, dx: 0, dy: 1, c: colorDe(o), nodo: o.dataset.out, lado: 'aba', el: o, tipo: tipoDe(o) });
    });
    raiz.querySelectorAll<HTMLElement>('.tj').forEach((tj) => {
      if (!mio(tj)) return;
      const b = qBorde(tj);
      if (tj.dataset.modo === 'h') {
        const s = tj.querySelector('[data-sal]');
        if (s) salidas.set(tj.dataset.n!, { x: b.r, y: q(s).cy, dx: 1, dy: 0, c: colorDe(s), nodo: tj.dataset.n, lado: 'der', el: tj, tipo: tipoDe(s) });
      } else {
        // centrada en la columna del resultado, como las entradas en la suya
        // (el símbolo del resultado propio, no el de una salida de bloque)
        const s = tj.querySelector(':scope > .res > .res-s');
        const res = tj.querySelector('.res');
        if (s && res && !tj.classList.contains('alto')) salidas.set(tj.dataset.n!, { x: q(res).cx, y: b.b, dx: 0, dy: 1, c: colorDe(s), nodo: tj.dataset.n, lado: 'aba', el: tj, tipo: tipoDe(tj.querySelector('[data-sal]')) });
      }
    });
    // puntos (salen) y aros (llegan), dibujados en SVG: su centro queda exacto, sin redondeos de píxel
    const puertosSvg = document.createElementNS(SVG, 'svg');
    puertosSvg.setAttribute('class', 'pts');
    capaPuertos.append(puertosSvg);
    // la forma dice el tipo de lo que pasa por el cable (el del nodo de donde sale) y la piel (ver puertos.ts)
    const punto = (p: Puerto & { c: string; nodo?: string; lado?: string; tipo?: TipoValor }, sale: boolean, sal?: string) => {
      let detalle: SVGPathElement | null = null;
      const forma = formaDePuerto(config.piel as PielDePuerto, p.tipo ?? 'numero', p.x, p.y, p.dx, p.dy);
      if (forma.tinta) {
        const t = document.createElementNS(SVG, 'path');
        t.setAttribute('d', forma.d);
        t.setAttribute('class', 'pt-tinta');
        puertosSvg.append(t);
      }
      const f = document.createElementNS(SVG, 'path');
      f.setAttribute('d', forma.d);
      f.setAttribute('class', sale ? 'pt sale' : 'pt');
      f.dataset.tipo = p.tipo ?? 'numero';
      f.setAttribute('stroke', p.c);
      f.setAttribute('fill', sale ? p.c : 'var(--lienzo)');
      if (forma.detalle) {
        const dd = document.createElementNS(SVG, 'path');
        dd.setAttribute('d', forma.detalle);
        dd.setAttribute('class', 'pt-detalle');
        dd.setAttribute('stroke', sale ? 'var(--lienzo)' : p.c);
        dd.setAttribute('fill', sale ? 'var(--lienzo)' : p.c);
        detalle = dd;
      }
      // de qué nodo es y sobre qué borde va: la revisión comprueba que quede centrado sobre ese borde
      if (p.nodo) f.dataset.nodo = p.nodo;
      // qué valor sale por él (en un marco, cada salida tiene el suyo): el editor lo usa al arrastrar un cable
      if (sal) f.dataset.sale = sal;
      if (p.lado) f.dataset.lado = p.lado;
      puertosSvg.append(f);
      if (detalle) puertosSvg.append(detalle);
    };

    // cada cable: salida, pasos por las capas intermedias y llegada. Cada cable vive en un lienzo
    // (el del esquema o el de adentro de un marco), y sus capas son las de ese lienzo
    const capasDe = (c: Element | null | undefined) => (c ? [...c.children].filter((x) => x.classList.contains('esc-capa')) as HTMLElement[] : []);
    // la capa de un nodo en este esquema: uno abierto por dentro está en una capa del de afuera, que no cuenta
    const capaPropia = (x: Element) => {
      const c = x.closest<HTMLElement>('.esc-capa');
      return c && lienzo.contains(c) ? c : null;
    };
    const rutas: { o: Salida; pasos: Paso[]; l: Puerto; capa: number; ctx: HTMLElement; senal: string }[] = [];
    const vueltas: { o: Salida; l: Puerto; senal: string }[] = [];
    raiz.querySelectorAll<HTMLElement>('[data-in]').forEach((e) => {
      if (!mio(e)) return;
      const propio = e.dataset.borde === 'propio';
      const tj = propio ? e : e.closest<HTMLElement>('.tj, .grf-marco, .mrc, .grp')!;
      const b = propio ? q(tj) : qBorde(tj);
      const s = q(e);
      const enH = (propio ? modoGeneral() : tj.dataset.modo) === 'h';
      const o = salidas.get(e.dataset.in!);
      const tipo = o?.tipo;
      const l = enH ? { x: b.l, y: s.cy, dx: 1, dy: 0, c: colorDe(e), nodo: tj.dataset.n, lado: 'izq', tipo } : { x: s.cx, y: b.t, dx: 0, dy: 1, c: colorDe(e), nodo: tj.dataset.n, lado: 'arr', tipo };
      if (o && deVuelta.has(`${nodoDe(e.dataset.in!)}→${nodoDe(tj.dataset.n!)}`)) {
        vueltas.push({ o, l, senal: e.dataset.in! });
      } else if (o) {
        const tramos: Paso[] = (pasos.get(`${nodoDe(e.dataset.in!)}→${nodoDe(tj.dataset.n!)}`) ?? []).map((id) => {
          const p = q(pasoDe.get(id)!);
          return horizontal
            ? { ent: { x: p.l, y: p.cy, dx: 1, dy: 0 }, sal: { x: p.r, y: p.cy, dx: 1, dy: 0 } }
            : { ent: { x: p.cx, y: p.t, dx: 0, dy: 1 }, sal: { x: p.cx, y: p.b, dx: 0, dy: 1 } };
        });
        const ctx = (capaPropia(tj)?.parentElement ?? lienzo) as HTMLElement;
        const capa = Math.max(0, capasDe(ctx).indexOf(capaPropia(o.el)!));
        rutas.push({ o, pasos: tramos, l, capa, ctx, senal: e.dataset.in! });
      }
      punto(l, false);
    });

    // cada cable lleva la señal (la salida de donde viene): la revisión deja que los de una misma señal
    // compartan tramo, pero no los de señales distintas
    const camino = (d: string, c: string, senal: string) => {
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      p.setAttribute('stroke', c);
      p.dataset.senal = senal;
      svg.append(p);
    };
    // trazo «recto» (en prueba): los datos se corren hacia los puertos que alimentan, sin cambiar su
    // orden ni encimarse, así su cable baja (o avanza) derecho en vez de doblar dos veces
    const trazo = trazoDe(config);
    if ((trazo === 'recto' || trazo === 'suave') && !datosAlineados && !posicionesLibres) {
      datosAlineados = true;
      if (alinearDatos(rutas)) return true;
    }
    // trazo «recto» (en prueba): un cable que salta capas va derecho a la altura de su salida o de su
    // llegada, si en las capas que cruza esa altura está libre (lejos de los nodos y de los otros cables
    // que pasan por ahí); así cambia de altura una sola vez en vez de en cada hueco
    if (trazo === 'recto' || trazo === 'suave') {
      const ocupado = new Map<HTMLElement, number[]>(); // por capa: alturas por donde ya pasa un cable
      const w = (p: Punto) => (horizontal ? p.y : p.x);
      for (const r of rutas) for (const p of r.pasos) {
        const capaEl = capasDe(r.ctx).find((c) => { const b = q(c); return horizontal ? p.ent.x >= b.l - 1 && p.ent.x <= b.r + 1 : p.ent.y >= b.t - 1 && p.ent.y <= b.b + 1; });
        if (capaEl) ocupado.set(capaEl, [...(ocupado.get(capaEl) ?? []), w(p.ent)]);
      }
      const libre = (capaEl: HTMLElement, alto: number, propio: number[]) => {
        const nodos = [...capaEl.children].filter((c) => !c.classList.contains('esc-paso'));
        // (con medio píxel de tolerancia: un caso justo no depende de cómo se redondeó cada medida)
        const lejosDeNodos = nodos.every((n) => { const b = q(n); return horizontal ? alto < b.t - 7.5 || alto > b.b + 7.5 : alto < b.l - 7.5 || alto > b.r + 7.5; });
        const otros = [...(ocupado.get(capaEl) ?? [])];
        for (const x of propio) otros.splice(otros.indexOf(x), 1);
        return lejosDeNodos && otros.every((x) => Math.abs(x - alto) >= 11.5);
      };
      for (const r of rutas) {
        if (!r.pasos.length) continue;
        const capasEl = capasDe(r.ctx).slice(r.capa + 1, r.capa + 1 + r.pasos.length);
        if (capasEl.length !== r.pasos.length) continue;
        const propios = r.pasos.map((p) => w(p.ent));
        const alto = [w(r.o), w(r.l)].find((a) => capasEl.every((c, i) => libre(c, a, [propios[i]])));
        if (alto === undefined) continue;
        r.pasos = capasEl.map((c, i) => {
          const b = q(c);
          // (sin la capa si la página todavía no tiene los estilos: ahí nada mide lo que va a medir)
          const ocupados = ocupado.get(c);
          ocupados?.splice(ocupados.indexOf(propios[i]), 1, alto);
          return horizontal
            ? { ent: { x: b.l, y: alto, dx: 1, dy: 0 }, sal: { x: b.r, y: alto, dx: 1, dy: 0 } }
            : { ent: { x: alto, y: b.t, dx: 0, dy: 1 }, sal: { x: alto, y: b.b, dx: 0, dy: 1 } };
        });
      }
    }
    // los cables que comparten un paso (salen de una misma columna de registros hacia una misma tarjeta)
    // se separan 8 px, en el orden de sus salidas (si no, al doblar se cruzan y corren pegados): centrados
    // en el paso si así quedan lejos de los nodos de la capa; si no, hacia el lado libre
    {
      const wDe = (p: Punto) => (horizontal ? p.y : p.x);
      const porPaso = new Map<HTMLElement, Map<number, { r: (typeof rutas)[number]; i: number }[]>>();
      for (const r of rutas) {
        const capasEl = capasDe(r.ctx).slice(r.capa + 1, r.capa + 1 + r.pasos.length);
        if (capasEl.length !== r.pasos.length) continue;
        capasEl.forEach((c, i) => {
          const h = Math.round(wDe(r.pasos[i].ent) * 2) / 2;
          const m = porPaso.get(c) ?? new Map();
          m.set(h, [...(m.get(h) ?? []), { r, i }]);
          porPaso.set(c, m);
        });
      }
      for (const [capaEl, grupos] of porPaso) {
        const nodos = [...capaEl.children].filter((c) => !c.classList.contains('esc-paso')).map((c) => q(c));
        const lejos = (x: number) => nodos.every((b) => (horizontal ? x < b.t - 8 || x > b.b + 8 : x < b.l - 8 || x > b.r + 8));
        for (const [h, grupo] of grupos) {
          if (grupo.length < 2) continue;
          const n = grupo.length;
          const antes = nodos.some((b) => (horizontal ? b.b < h : b.r < h));
          const despues = nodos.some((b) => (horizontal ? b.t > h : b.l > h));
          const centrados = lejos(h - ((n - 1) / 2) * 8) && lejos(h + ((n - 1) / 2) * 8);
          const desde = centrados ? h - ((n - 1) / 2) * 8 : antes && !despues ? h : despues && !antes ? h - (n - 1) * 8 : h - ((n - 1) / 2) * 8;
          [...grupo].sort((a, b) => wDe(a.r.o) - wDe(b.r.o) || wDe(a.r.l) - wDe(b.r.l)).forEach(({ r, i }, k) => {
            const y = desde + k * 8;
            const p = r.pasos[i];
            r.pasos[i] = horizontal ? { ent: { ...p.ent, y }, sal: { ...p.sal, y } } : { ent: { ...p.ent, x: y }, sal: { ...p.sal, x: y } };
          });
        }
      }
    }
    // los cables de vuelta (un ciclo, cálculo iterativo): punteados, por fuera de todo (abajo en
    // horizontal, a la derecha en vertical), con el rótulo «↻ iterativo». «Todo» son los nodos y también
    // los cables que pasan por el costado de una capa: el rótulo va entre ese cable y la vuelta
    if (vueltas.length && !delNucleo) {
      const nodos = [...lienzo.querySelectorAll<HTMLElement>('.tj, .dato, .mrc, .grf-marco, .grp, .salida')].map((x) => q(x));
      const w = (p: Punto) => (horizontal ? p.y : p.x);
      const deCables = posicionesLibres ? [] : rutas.filter((r) => r.ctx === lienzo).flatMap((r) => r.pasos.map((x) => w(x.ent) + AIRE_DE_VUELTA));
      let afuera = Math.max(...nodos.map((b) => (horizontal ? b.b : b.r)), ...deCables);
      // en vertical los rótulos van a la derecha de la última vuelta, uno debajo del otro si coinciden
      const derecha = afuera + 16 * vueltas.length + 4;
      const alturas: number[] = [];
      for (const { o, l, senal } of vueltas) {
        afuera += 16;
        const sale = horizontal ? { x: o.x + 14, y: o.y } : { x: o.x, y: o.y + 14 };
        const llega = horizontal ? { x: l.x - 14, y: l.y } : { x: l.x, y: l.y - 14 };
        const pts: Punto[] = horizontal
          ? [o, sale, { x: sale.x, y: afuera }, { x: llega.x, y: afuera }, llega, l]
          : [o, sale, { x: afuera, y: sale.y }, { x: afuera, y: llega.y }, llega, l];
        const p = document.createElementNS(SVG, 'path');
        p.setAttribute('d', esquinas(pts, 6, config.piel === 'r2' ? 'chaflan' : 'suaves'));
        p.setAttribute('stroke', o.c);
        p.setAttribute('class', 'vuelta de-ciclo');
        p.dataset.senal = senal;
        svg.append(p);
        const t = document.createElementNS(SVG, 'text');
        t.setAttribute('class', 'rotulo-vuelta');
        t.setAttribute('fill', o.c);
        if (horizontal) {
          t.setAttribute('x', String((sale.x + llega.x) / 2));
          t.setAttribute('y', String(afuera - 4));
        } else {
          let y = (sale.y + llega.y) / 2;
          while (alturas.some((z) => Math.abs(z - y) < 14)) y += 14;
          alturas.push(y);
          t.setAttribute('x', String(derecha));
          t.setAttribute('y', String(y));
        }
        t.setAttribute('text-anchor', horizontal ? 'middle' : 'start');
        t.textContent = '↻ iterativo';
        svg.append(t);
      }
    }
    const enCarril = cablesDe(config) === 'curvos' && trazo !== 'libre' && trazo !== 'suave';
    // cuántas veces doblan los cables (para comparar trazos): una S cuenta como dos
    let quiebresTotales = 0;
    // posiciones dadas: los cables de afuera van directo de su puerto al otro, o rodean los nodos (rodeo.ts). Curvo en R3; con un
    // quiebre al medio (con chaflán en R2, redondeado en R4) en las otras. Adentro de un marco las capas
    // siguen, y sus cables se trazan como siempre (por los pasos, con sus carriles)
    // la disposición del núcleo: sus cables tal cual (en las medidas del lienzo), con sus uniones; la web
    // no traza ninguno (ni los de los marcos, que el núcleo también trae)
    if (delNucleo) {
      const L = q(lienzo);
      const k = lienzo.offsetWidth ? (L.r - L.l) / lienzo.offsetWidth : 1;
      const g = document.createElementNS(SVG, 'g');
      g.setAttribute('class', 'del-nucleo');
      g.setAttribute('transform', `translate(${L.l.toFixed(2)} ${L.t.toFixed(2)}) scale(${k})`);
      svg.append(g);
      // el color de un cable: el de su salida; el de una vuelta de un marco («marco:estado:final»), el del
      // registro de su estado (como cuando la web traza sola)
      const registroDe = (senal: string) => {
        const m = /^(.+):([^:]+):final$/.exec(senal);
        return m ? raiz.querySelector<HTMLElement>(`[data-out="${escaparSel(estadoActual(m[1], m[2]))}"]`) : null;
      };
      const colorDeSenal = (senal: string) => {
        const deSalida = salidas.get(senal)?.c;
        if (deSalida) return deSalida;
        const registro = registroDe(senal);
        return registro ? colorDe(registro) : 'var(--tinta)';
      };
      for (const c of delNucleo.cables) {
        const p = document.createElementNS(SVG, 'path');
        p.setAttribute('d', c.d);
        p.setAttribute('stroke', colorDeSenal(c.senal));
        // (las flechas de una vuelta son un dibujo sobre el cable, no un cable: sin señal, como cuando la web traza sola)
        if (c.clase !== 'vuelta-punta') p.dataset.senal = c.senal;
        if (c.clase) p.setAttribute('class', c.clase);
        // una vuelta se suma a los cables de su registro (no se «cruza» con ellos)
        if (c.clase === 'vuelta') p.dataset.une = registroDe(c.senal)?.dataset.in ?? '';
        g.append(p);
      }
      for (const r of delNucleo.rotulos ?? []) {
        const t = document.createElementNS(SVG, 'text');
        t.setAttribute('class', 'rotulo-vuelta');
        t.setAttribute('fill', colorDeSenal(r.senal));
        t.setAttribute('x', String(r.x));
        t.setAttribute('y', String(r.y));
        t.setAttribute('text-anchor', r.ancla);
        t.textContent = '↻ iterativo';
        g.append(t);
      }
      for (const u of delNucleo.uniones ?? []) {
        const o = document.createElementNS(SVG, 'circle');
        o.setAttribute('cx', String(u.x));
        o.setAttribute('cy', String(u.y));
        o.setAttribute('r', '3.5');
        o.setAttribute('fill', 'var(--tinta)');
        o.setAttribute('class', 'union');
        g.append(o);
      }
      rutas.splice(0);
      vueltas.splice(0);
    }
    if (posicionesLibres) {
      const curvo = config.piel === 'r3';
      // los que doblan en el mismo lugar (de una misma columna a otra) doblan escalonados, 8 px uno de
      // otro, en el orden que no los cruza: si bajan, el que sale más arriba dobla más lejos; si suben, más cerca
      const uu = (p: Punto) => (horizontal ? p.x : p.y);
      const ww = (p: Punto) => (horizontal ? p.y : p.x);
      const directas = rutas.filter((x) => x.ctx === lienzo);
      const escalon = new Map<(typeof rutas)[number], number>();
      // juntos: los que llegan a la misma columna y salen a menos de 1 px uno de otro (sin redondear: el
      // redondeo dependía de dónde estaba el esquema en la página)
      const grupos: (typeof directas)[] = [];
      for (const r of [...directas].sort((p, q) => uu(p.l) - uu(q.l) || uu(p.o) - uu(q.o))) {
        const g = grupos.find((x) => Math.abs(uu(x[0].l) - uu(r.l)) < 1 && x.some((y) => Math.abs(uu(y.o) - uu(r.o)) < 1));
        if (g) g.push(r);
        else grupos.push([r]);
      }
      for (const g of grupos) {
        if (g.length < 2) continue;
        const clave = (r: (typeof rutas)[number]) => -ww(r.o) * Math.sign(ww(r.l) - ww(r.o) || 1);
        [...g].sort((a, b) => clave(a) - clave(b)).forEach((r, k) => escalon.set(r, (k - (g.length - 1) / 2) * 8));
      }
      const trazos = directas.map((r) => {
        const [a, b] = [r.o, r.l];
        if (curvo) {
          const k = Math.max(30, horizontal ? Math.abs(b.x - a.x) / 2 : Math.abs(b.y - a.y) / 2);
          const c1 = horizontal ? { x: a.x + k, y: a.y } : { x: a.x, y: a.y + k };
          const c2 = horizontal ? { x: b.x - k, y: b.y } : { x: b.x, y: b.y - k };
          return { d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)} C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`, pts: muestraDeCurva(a, c1, c2, b) };
        }
        const medio = (horizontal ? (a.x + b.x) / 2 : (a.y + b.y) / 2) + (escalon.get(r) ?? 0);
        const pts: Punto[] = horizontal ? [a, { x: medio, y: a.y }, { x: medio, y: b.y }, b] : [a, { x: a.x, y: medio }, { x: b.x, y: medio }, b];
        return { d: esquinas(pts, config.piel === 'r2' ? 8 : RADIO_EN_CARRIL, config.piel === 'r2' ? 'chaflan' : 'suaves'), pts };
      });
      // el que pasaría por encima de un nodo (o entraría por otro lado que el de su puerto) lo rodea
      const rodeos = tender(directas.map((r, i) => ({ o: r.o, l: r.l, senal: r.senal, directo: trazos[i].pts })), [...lienzo.children].map((x) => q(x)));
      directas.forEach((r, i) => {
        const p = rodeos[i];
        camino(p ? esquinas(p, config.piel === 'r2' ? 8 : RADIO_EN_CARRIL, config.piel === 'r2' ? 'chaflan' : 'suaves') : trazos[i].d, r.o.c, r.senal);
      });
      const adentro = rutas.filter((x) => x.ctx !== lienzo);
      rutas.splice(0, rutas.length, ...adentro);
    }
    if (!rutas.length) {
      // nada más que trazar
    } else if (cablesDe(config) === 'curvos' && trazo === 'suave') {
      // curvas suaves: cada tramo entre dos capas es una S que va de borde a borde del hueco, siempre con
      // la misma forma (los puntos de control a medio hueco), así dos cables cuyo orden no cambia no se
      // cruzan; si sube mucho para lo ancho del hueco, el hueco se ensancha (la S no pasa de ~60°)
      const u = (p: Punto) => (horizontal ? p.x : p.y);
      const w = (p: Punto) => (horizontal ? p.y : p.x);
      const P = (uu: number, ww: number): Punto => (horizontal ? { x: uu, y: ww } : { x: ww, y: uu });
      const bordes = (ctx: HTMLElement, h: number) => {
        const cs = capasDe(ctx);
        const a = cs[h] ? q(cs[h]) : null;
        const b = cs[h + 1] ? q(cs[h + 1]) : null;
        return { fin: a ? (horizontal ? a.r : a.b) : -Infinity, ini: b ? (horizontal ? b.l : b.t) : Infinity, siguiente: cs[h + 1] };
      };
      // lo que pide cada hueco: que la curva no pase de unos 60° y que no baje de su radio mínimo, que crece
      // con el tramo recto más largo que llega a ella (un 25 %, nunca menos de 36 px): después de una recta
      // larga, una curva cerrada se ve como un codo aunque se mire de lejos
      const zl = zoomAjuste();
      const huecos = new Map<string, { ctx: HTMLElement; h: number; hace: number }>();
      const contextos: HTMLElement[] = [];
      const tramosDe = rutas.map((r) => {
        const extremos: Punto[] = [r.o, ...r.pasos.flatMap((p) => [p.ent, p.sal]), r.l];
        const ts: { a: Punto; b: Punto; h: number }[] = [];
        for (let i = 0; i + 1 < extremos.length; i += 2) {
          const t = { a: extremos[i], b: extremos[i + 1], h: r.capa + i / 2 };
          ts.push(t);
          if (!contextos.includes(r.ctx)) contextos.push(r.ctx);
          const clave = `${contextos.indexOf(r.ctx)}:${t.h}`;
          const sube = Math.abs(w(t.b) - w(t.a)) / zl;
          const bb = bordes(r.ctx, t.h);
          const antes = (Math.max(0, bb.fin - u(t.a)) + (i > 0 ? u(t.a) - u(extremos[i - 1]) : 0)) / zl;
          const despues = (Math.max(0, u(t.b) - bb.ini) + (i + 2 < extremos.length ? u(extremos[i + 2]) - u(t.b) : 0)) / zl;
          const hace = sube < 1 ? 0 : Math.max(0.6 * sube, largoParaRadio(sube, radioMinimoTras(Math.max(antes, despues))));
          const previo = huecos.get(clave);
          if (previo) previo.hace = Math.max(previo.hace, hace);
          else huecos.set(clave, { ctx: r.ctx, h: t.h, hace });
          if (Math.abs(w(t.b) - w(t.a)) >= 1) quiebresTotales += 2;
        }
        return ts;
      });
      const ensanches: [HTMLElement, string][] = [];
      huecos.forEach(({ ctx, h, hace: pide }) => {
        const b = bordes(ctx, h);
        if (!b.siguiente || !ensanchar) return;
        const hace = Math.min(220, pide);
        const libre = (b.ini - b.fin) / zl;
        if (libre < hace - 0.5) {
          const ya = parseFloat(b.siguiente.style.getPropertyValue('--hueco')) || 0;
          ensanches.push([b.siguiente, `${Math.ceil(ya + hace - libre)}px`]);
          rehacer = true;
        }
      });
      for (const [capa, hueco] of ensanches) capa.style.setProperty('--hueco', hueco);
      const f = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
      const par = (p: Punto) => `${f(p.x)} ${f(p.y)}`;
      // las S de cada hueco, escalonadas donde dos se cruzarían casi paralelas (escalonarCurvas)
      const curvasPorHueco = new Map<string, { i: number; j: number; c: CurvaDeHueco }[]>();
      rutas.forEach((r, i) => {
        tramosDe[i].forEach((t, j) => {
          const b = bordes(r.ctx, t.h);
          const c: CurvaDeHueco = {
            senal: r.senal,
            desde: j === 0 ? u(t.a) + 6 : u(t.a),
            u0: Math.max(u(t.a), b.fin),
            u1: Math.min(u(t.b), b.ini),
            hasta: j === tramosDe[i].length - 1 ? u(t.b) - 6 : u(t.b),
            w0: w(t.a),
            w1: w(t.b),
          };
          const clave = `${contextos.indexOf(r.ctx)}:${t.h}`;
          if (!curvasPorHueco.has(clave)) curvasPorHueco.set(clave, []);
          curvasPorHueco.get(clave)!.push({ i, j, c });
        });
      });
      const tramoEscalonado = new Map<string, CurvaDeHueco>();
      curvasPorHueco.forEach((lista) => {
        const escalonadas = escalonarCurvas(lista.map((x) => x.c));
        lista.forEach((x, k) => tramoEscalonado.set(`${x.i}:${x.j}`, escalonadas[k]));
      });
      rutas.forEach((r, i) => {
        const d: string[] = [];
        tramosDe[i].forEach((t, j) => {
          const { u0, u1 } = tramoEscalonado.get(`${i}:${j}`)!;
          // la punta de salida (y la de llegada) quedan a 6 px del puerto, como en las otras curvas
          const desde = j === 0 ? P(u(t.a) + 6, w(t.a)) : t.a;
          const hasta = j === tramosDe[i].length - 1 ? P(u(t.b) - 6, w(t.b)) : t.b;
          // el primer tramo arranca junto al puerto; los demás, donde termina el paso por la capa
          d.push(j === 0 ? `M${par(desde)}` : `L${par(t.a)}`);
          if (u0 > u(desde) + 0.5) d.push(`L${par(P(u0, w(t.a)))}`);
          // una curva de transición: sale y llega derecha y sin codo (la curvatura arranca en cero)
          if (Math.abs(w(t.b) - w(t.a)) >= 1 && u1 > u0) d.push(...transicion(u0, w(t.a), u1, w(t.b), horizontal).map((q) => `L${par(q)}`));
          else d.push(`L${par(P(u1, w(t.b)))}`);
          d.push(`L${par(hasta)}`);
        });
        camino(d.join(' '), r.o.c, r.senal);
      });
    } else if (cablesDe(config) === 'curvos' && !enCarril) {
      // si el nodo de origen es más corto que su capa, el cable sigue derecho hasta el borde de la capa
      // y recién ahí empieza la curva: así no pasa por debajo de un nodo más largo de la misma capa
      for (const r of rutas) {
        const tramos = [r.o, ...r.pasos.flatMap((p) => [p.ent, p.sal]), r.l];
        for (let i = 0; i + 1 < tramos.length; i += 2) if (Math.abs(horizontal ? tramos[i + 1].y - tramos[i].y : tramos[i + 1].x - tramos[i].x) >= 1) quiebresTotales += 2;
        const capaEl = capasDe(r.ctx)[r.capa];
        const c = capaEl ? q(capaEl) : null;
        const borde = c ? (horizontal ? c.r : c.b) : NaN;
        const falta = horizontal ? borde - r.o.x : borde - r.o.y;
        if (!(falta > 2)) {
          camino(recorrido(r.o, r.pasos, r.l), r.o.c, r.senal);
          continue;
        }
        const o2 = { ...r.o, x: horizontal ? borde - 6 : r.o.x, y: horizontal ? r.o.y : borde - 6 };
        const resto = recorrido(o2, r.pasos, r.l).replace(/^M[^C]*/, '');
        const ini = { x: r.o.x + 6 * r.o.dx, y: r.o.y + 6 * r.o.dy };
        camino(`M${ini.x.toFixed(1)} ${ini.y.toFixed(1)} L${(o2.x + 6 * r.o.dx).toFixed(1)} ${(o2.y + 6 * r.o.dy).toFixed(1)} ${resto}`, r.o.c, r.senal);
      }
    } else {
      // rectos con quiebres a 45°: cada tramo entre dos capas cambia de carril en su propia vía
      // (algoritmo del borde izquierdo), así dos cables nunca corren encimados
      interface Tramo { a: Punto; b: Punto; hueco: number; via: number; ctx: HTMLElement; senal: string; desvio?: number }
      const tramosDe = rutas.map((r) => {
        const nodos: [Punto, Punto][] = [];
        let desde: Punto = r.o;
        for (const p of r.pasos) {
          nodos.push([desde, p.ent]);
          desde = p.sal;
        }
        nodos.push([desde, r.l]);
        return nodos.map(([a, b], j): Tramo => ({ a, b, hueco: r.capa + j, via: 0, ctx: r.ctx, senal: r.senal }));
      });
      const ctxs: HTMLElement[] = [];
      const porHueco = new Map<string, Tramo[]>();
      tramosDe.flat().forEach((t) => {
        if (!ctxs.includes(t.ctx)) ctxs.push(t.ctx);
        const k = `${ctxs.indexOf(t.ctx)}:${t.hueco}`;
        porHueco.set(k, [...(porHueco.get(k) ?? []), t]);
      });
      const u = (p: Punto) => (horizontal ? p.x : p.y);
      const w = (p: Punto) => (horizontal ? p.y : p.x);
      // los huecos se ensanchan recién al final: si se ensanchan sobre la marcha, la página se reacomoda
      // y los huecos que siguen se miden mezclando posiciones de antes y de después
      const ensanches: [HTMLElement, string][] = [];
      porHueco.forEach((ts) => {
        const asignar = trazo === 'recto' ? asignarViasSinCruces : asignarViasSinEncimar;
        const { via, cantidad } = asignar(ts.map((t) => ({ ini: w(t.a), fin: w(t.b), senal: t.senal })), 8);
        // el hueco entre dos capas va del borde de la capa de origen (su nodo más largo, aunque no tenga
        // cables en este hueco) al comienzo de la siguiente: así ningún carril pasa por encima de un nodo
        const h = ts[0].hueco;
        const capasEl = capasDe(ts[0].ctx);
        const ca = capasEl[h] ? q(capasEl[h]) : null;
        const cb = capasEl[h + 1] ? q(capasEl[h + 1]) : null;
        const ini = Math.max(...ts.map((t) => u(t.a)), ca ? (horizontal ? ca.r : ca.b) : -Infinity);
        const fin = Math.min(...ts.map((t) => u(t.b)), cb ? (horizontal ? cb.l : cb.t) : Infinity);
        // los carriles se reparten dejando un margen junto a cada capa: un carril pegado al borde cruzaría
        // los cables de los otros puertos justo donde salen (regla de las zonas cargadas). Si el hueco no
        // alcanza para los carriles con su margen, se ensancha y los cables se trazan de nuevo
        const MARGEN = 12;
        const siguiente = capasEl[h + 1];
        // lo medido está achicado por el ajuste al ancho (zoom del lienzo); el hueco se pide sin achicar,
        // y con lugar para que en pantalla, ya achicado, los carriles queden a 16 px
        const zl = zoomAjuste();
        // trazo «recto»: los carriles se separan más donde un cruce caería junto a un quiebre o dos quiebres
        // quedarían pegados (corre el carril); si así no entran, el hueco se ensancha
        const esquina = enCarril ? 1.5 * RADIO_EN_CARRIL : 8; // el radio de una esquina llega a 1,5 veces el de base
        const gaps = trazo === 'recto' ? separaciones(ts.map((t) => ({ ini: w(t.a) / zl, fin: w(t.b) / zl, senal: t.senal })), via, cantidad, esquina) : new Array<number>(cantidad + 1).fill(16);
        const total = gaps.reduce((a, b) => a + b, 0);
        const hace = (total + 2 * MARGEN) / zl;
        const libre = (fin - ini) / zl;
        if (ensanchar && cb && siguiente && libre < hace - 0.5) {
          const ya = parseFloat(siguiente.style.getPropertyValue('--hueco')) || 0;
          ensanches.push([siguiente, `${Math.ceil(ya + hace - libre)}px`]);
          rehacer = true;
        }
        const margen = libre >= hace - 0.5 ? MARGEN * zl : 0;
        const [i0, f0] = [ini + margen, fin - margen];
        ts.forEach((t, i) => {
          // cada carril va donde lo dejan sus separaciones, y lo que sobra del hueco se reparte parejo
          const hasta = gaps.slice(0, via[i] + 1).reduce((a, b) => a + b, 0);
          const sobra = f0 - i0 - total * zl;
          t.via = f0 - i0 > 12 ? i0 + hasta * zl + (sobra * (via[i] + 1)) / (cantidad + 1) : (u(t.a) + u(t.b)) / 2;
          // trazo «recto»: si llega por la columna donde sale otro cable y ningún orden de carriles lo
          // evita (cada uno llega por donde sale el otro), baja por una columna corrida 10 px y entra a su
          // puerto con un escalón a 16 px de él (la regla pide 12 derechos)
          if (trazo === 'recto' && ts.some((o, j) => j !== i && o.senal !== t.senal && Math.abs(w(t.b) - w(o.a)) < 3 && via[i] <= via[j])) t.desvio = w(t.a) < w(t.b) ? -10 : 10;
        });
      });
      for (const [capa, hueco] of ensanches) capa.style.setProperty('--hueco', hueco);
      const recorridos: { senal: string; c: string; pts: Punto[] }[] = [];
      rutas.forEach((r, i) => {
        const pts: Punto[] = [r.o];
        tramosDe[i].forEach((t, j) => {
          // trazo «recto»: una diferencia de altura de menos de 6 px va en una recta, sin quiebres
          const casiRecto = trazo === 'recto' && Math.abs(horizontal ? t.b.y - t.a.y : t.b.x - t.a.x) < 6;
          if (casiRecto) pts.push(t.b);
          else if (t.desvio) {
            const u = horizontal ? t.b.x - 16 : t.b.y - 16;
            const corrido = horizontal ? { x: u, y: t.b.y + t.desvio } : { x: t.b.x + t.desvio, y: u };
            pts.push(...quiebres(t.a, corrido, t.via, horizontal, enCarril ? 0 : 8), horizontal ? { x: u, y: t.b.y } : { x: t.b.x, y: u }, t.b);
          }
          else if (!enCarril) pts.push(...quiebres(t.a, t.b, t.via, horizontal, 8));
          else pts.push(...(trazo === 'diagonal' ? enDiagonal(t.a, t.b, t.via, horizontal) : quiebres(t.a, t.b, t.via, horizontal, 0)));
          if (j < r.pasos.length) pts.push(r.pasos[j].sal);
        });
        // en carril, las esquinas se redondean: se lee como un cable curvo, pero cruza a 90° (o a 60°)
        camino(enCarril ? esquinas(pts, RADIO_EN_CARRIL, 'suaves') : poligonal(pts), r.o.c, r.senal);
        recorridos.push({ senal: r.senal, c: r.o.c, pts });
        quiebresTotales += contarQuiebres(pts);
      });
      // donde una salida se reparte a varias entradas, un punto lleno: «se divide», no «se cruza»
      // (en prueba, con el trazo «carril» o «diagonal»)
      for (const u of trazo === 'libre' ? [] : uniones(recorridos)) {
        const o = document.createElementNS(SVG, 'circle');
        o.setAttribute('cx', u.x.toFixed(1));
        o.setAttribute('cy', u.y.toFixed(1));
        o.setAttribute('r', '3.5');
        o.setAttribute('fill', u.c);
        o.setAttribute('class', 'union');
        svg.append(o);
      }
    }
    // marcos: los registros están un poco adentro del borde. Un tramo une cada puerto del borde con su
    // registro, y la vuelta de cada estado va del registro nuevo (derecha) al actual (izquierda) por
    // abajo, por la franja entre los registros y el borde: se lee «el valor nuevo vuelve a entrar»
    for (const m of marcos) {
      const caja = raiz.querySelector<HTMLElement>(`.mrc[data-n="${escaparSel(m.id)}"]`);
      if (!caja) continue;
      const fb = qBorde(caja);
      // el fondo del marco se pinta acá, debajo de los cables: pintado en la caja, los taparía
      const cb = q(caja);
      const zc = caja.offsetWidth ? (cb.r - cb.l) / caja.offsetWidth : 1;
      const fondoMarco = document.createElementNS(SVG, 'rect');
      fondoMarco.setAttribute('class', 'mrc-fondo');
      for (const [at, v] of [['x', cb.l], ['y', cb.t], ['width', cb.r - cb.l], ['height', cb.b - cb.t], ['rx', (parseFloat(getComputedStyle(caja).borderTopLeftRadius) || 0) * zc]] as const) fondoMarco.setAttribute(at, v.toFixed(1));
      svg.prepend(fondoMarco);
      if (delNucleo) continue; // sus cables los trajo el núcleo
      const tramo = (pts: Punto[], c: string, clase: string, senal: string) => {
        const p = document.createElementNS(SVG, 'path');
        p.setAttribute('d', poligonal(pts));
        p.setAttribute('stroke', c);
        p.dataset.senal = senal;
        p.setAttribute('class', clase);
        svg.append(p);
      };
      // solo los registros de este marco (no los de un marco de adentro)
      const propios = (sel: string) => [...caja.querySelectorAll<HTMLElement>(sel)].filter((r) => r.closest('.mrc') === caja);
      const regs = propios(':scope > .mrc-lienzo .mrc-regs.izq > .mrc-reg');
      regs.forEach((r) => {
        // un valor propio de adentro (la vuelta k, la posición i) no entra por el borde: sin tramo
        if (!r.dataset.in) return;
        const b = q(r);
        tramo(horizontal ? [{ x: fb.l, y: b.cy }, { x: b.l, y: b.cy }] : [{ x: b.cx, y: fb.t }, { x: b.cx, y: b.t }], colorDe(r), 'tramo-borde', r.dataset.in ?? '');
      });
      // las salidas que no son estados (resultados, historial, vueltas, motivo): un tramo hasta el borde
      propios(':scope > .mrc-lienzo .mrc-regs.der > .mrc-reg').forEach((r) => {
        if (m.estados.some((st) => r.dataset.out === estadoFinal(m.id, st.id))) return;
        const a = q(r);
        tramo(horizontal ? [{ x: a.r, y: a.cy }, { x: fb.r, y: a.cy }] : [{ x: a.cx, y: a.b }, { x: a.cx, y: fb.b }], colorDe(r), 'tramo-borde', r.dataset.out ?? '');
      });
      // las vueltas se anidan sin cruzarse: el estado de más arriba (o más a la izquierda) va por afuera
      // y más abajo; cada una sale del tramo de su registro nuevo y se suma al de su registro actual con
      // esquinas a tono con la piel. La flecha va en el medio del recorrido de abajo: «vuelve a entrar»
      const vueltas = m.estados
        .map((st) => ({
          id: st.id,
          L: raiz.querySelector<HTMLElement>(`[data-out="${escaparSel(estadoActual(m.id, st.id))}"]`),
          Rr: raiz.querySelector<HTMLElement>(`[data-n="${escaparSel(`${m.id}:${st.id}:der`)}"]`),
        }))
        .filter((v): v is { id: string; L: HTMLElement; Rr: HTMLElement } => !!v.L && !!v.Rr)
        .map((v) => ({ ...v, a: q(v.Rr), b: q(v.L) }))
        .sort((x, y) => (horizontal ? x.b.cy - y.b.cy : x.b.cx - y.b.cx));
      const n = vueltas.length;
      const derBase = Math.max(...vueltas.map((v) => (horizontal ? v.a.r : v.a.b)));
      const izqBase = Math.min(...vueltas.map((v) => (horizontal ? v.b.l : v.b.t)));
      const forma = config.piel === 'r2' ? 'chaflan' : 'redondas';
      const radio = config.piel === 'r2' ? 5 : 8;
      vueltas.forEach(({ id, L, a, b }, j) => {
        const c = colorDe(L);
        tramo(horizontal ? [{ x: a.r, y: a.cy }, { x: fb.r, y: a.cy }] : [{ x: a.cx, y: a.b }, { x: a.cx, y: fb.b }], c, 'tramo-borde', `${m.id}:${id}:final`);
        // las vueltas a 10 px una de otra; la de más afuera (j = 0) es la única con flechas
        const k = 10 + (n - 1 - j) * 10;
        // más cerca de los registros que del borde: así queda lejos de los puertos del borde, donde entran
        // los túneles y salen las salidas (sus cables la cruzan)
        const kIzq = k - 4;
        const kDer = k - 4;
        const fondo = horizontal ? fb.b - 9 - j * 10 : fb.r - 9 - j * 10;
        const pts: Punto[] = horizontal
          ? [{ x: a.r, y: a.cy }, { x: derBase + kDer, y: a.cy }, { x: derBase + kDer, y: fondo }, { x: izqBase - kIzq, y: fondo }, { x: izqBase - kIzq, y: b.cy }, { x: b.l, y: b.cy }]
          : [{ x: a.cx, y: a.b }, { x: a.cx, y: derBase + kDer }, { x: fondo, y: derBase + kDer }, { x: fondo, y: izqBase - kIzq }, { x: b.cx, y: izqBase - kIzq }, { x: b.cx, y: b.t }];
        // R2: regla de no encimar paralelas. La vuelta no corre sobre los tramos de los registros: sale y
        // llega en T, perpendicular, con un punto de unión (como en un plano). En R3 y R4 se abre y se suma
        // al tramo con una curva, que se lee como una sola línea que se bifurca
        const enT = config.piel === 'r2';
        const p = document.createElementNS(SVG, 'path');
        p.setAttribute('d', esquinas(enT ? pts.slice(1, -1) : pts, radio, forma));
        p.setAttribute('stroke', c);
        p.setAttribute('class', 'vuelta');
        p.dataset.senal = `${m.id}:${id}:final`;
        p.dataset.une = L.dataset.in ?? '';
        svg.append(p);
        if (enT) {
          for (const u of [pts[1], pts[4]]) {
            const o = document.createElementNS(SVG, 'circle');
            o.setAttribute('cx', u.x.toFixed(1));
            o.setAttribute('cy', u.y.toFixed(1));
            o.setAttribute('r', '3.5');
            o.setAttribute('fill', c);
            o.setAttribute('class', 'union');
            svg.append(o);
          }
        }
        // flechas a lo largo de la vuelta (bajada, recorrido de abajo y subida): se lee hacia dónde va. Con
        // varias vueltas, solo en la de más afuera: con flechas en todas, compiten con los cables
        if (n > 1 && j > 0) return;
        const f = document.createElementNS(SVG, 'path');
        f.setAttribute('d', flechasEn(pts, 120, radio + 8, j % 2 ? 0.5 : 0));
        f.setAttribute('stroke', c);
        f.setAttribute('class', 'vuelta-punta');
        svg.append(f);
      });
    }
    raiz.dataset.quiebres = String(quiebresTotales);
    raiz.dataset.cables = String(rutas.length);
    // un trazo por color (para imprimir en blanco y negro): cada cable dice de qué color de la paleta es
    const indiceDe = new Map([0, 1, 2, 3, 4, 5].map((k) => [tonoDe(`c${k}`), String(k)]));
    svg.querySelectorAll('path').forEach((p) => {
      const k = indiceDe.get(p.getAttribute('stroke') ?? '');
      if (k !== undefined) p.setAttribute('data-trazo', k);
    });
    salidas.forEach((p, id) => punto(p, true, id));
    if (config.piel === 'r4') capaPuertos.prepend(dibujarJuntas(raiz, vista()));
    return rehacer;
  }

  /**
   * Una tarjeta de bloque en vertical: su ventana (el resumen) tiene por lo menos el alto del título del
   * lomo, así el título queda entre las juntas (R4) y la tarjeta no queda más baja que su nombre.
   */
  function altoDeBloques() {
    raiz.querySelectorAll<HTMLElement>('.tj.bloque[data-modo="v"]').forEach((t) => {
      if (t.closest('.esc') !== raiz) return;
      const ec = t.querySelector<HTMLElement>('.ec');
      const tit = t.querySelector<HTMLElement>('.tit-texto');
      if (!ec || !tit) return;
      ec.style.minHeight = '';
      const z = t.offsetHeight ? t.getBoundingClientRect().height / t.offsetHeight : 1;
      const alto = tit.getBoundingClientRect().height / z;
      if (ec.offsetHeight < alto + 4) ec.style.minHeight = `${Math.ceil(alto + 4)}px`;
    });
  }
  /**
   * El título de un marco va de lomo en vertical, en escritura vertical: el texto se acuesta solo, pero una
   * fórmula (barras, índices, fracciones) se desarma. Se arma derecha y se gira entera, en una caja que
   * ocupa su largo y su alto.
   */
  function acomodarLomos() {
    raiz.querySelectorAll<HTMLElement>('.mrc-tit .mrc-ec').forEach((x) => {
      if (x.closest('.esc') !== raiz) return;
      const f = x.firstElementChild as HTMLElement;
      x.style.setProperty('--ec-largo', `${f.offsetWidth}px`);
      x.style.setProperty('--ec-alto', `${f.offsetHeight}px`);
    });
    // el navegador calcula el ancho del marco antes de saber en cuántas columnas se reparte el lomo, y
    // después aprieta el interior: con el ancho del lomo ya puesto, cada parte tiene el suyo
    raiz.querySelectorAll<HTMLElement>('.mrc-tit').forEach((t) => {
      if (t.closest('.esc') !== raiz) return;
      t.style.minWidth = '';
      if (modoGeneral() === 'v') t.style.minWidth = `${t.offsetWidth}px`;
    });
  }
  /** cuántas veces se dibujó entera (para `listo`) */
  let dibujos = 0;
  function redibujar() {
    dibujos++;
    graficos.forEach((g) => g.redibujar());
    // primero se prueba el modo elegido; si es horizontal y no entra ni achicado, pasa a vertical
    // (la misma regla que los títulos: si no entra, otra columna en vez de cortar)
    if (enVerticalPorAncho) {
      enVerticalPorAncho = false;
      armar();
    }
    // los programas abiertos por dentro se acomodan antes (su tamaño cuenta para este esquema)
    anidadas.forEach((a) => a.redibujar());
    raiz.querySelectorAll<HTMLElement>('.tj').forEach((t) => t.closest('.esc') === raiz && acomodarTitulo(t));
    altoDeBloques();
    if (!encajar() && config.modo === 'h' && modoPropio.size === 0 && !posicionesLibres && !horizontalForzado) {
      enVerticalPorAncho = true;
      armar();
      raiz.querySelectorAll<HTMLElement>('.tj').forEach((t) => t.closest('.esc') === raiz && acomodarTitulo(t));
      encajar();
    }
    // si un hueco de R2 se ensanchó para que entren sus carriles, se ajusta al ancho y se traza de nuevo
    let otra = cables();
    for (let i = 0; i < 3 && otra; i++) {
      if (!encajar() && config.modo === 'h' && modoPropio.size === 0 && !enVerticalPorAncho && !posicionesLibres && !horizontalForzado) {
        enVerticalPorAncho = true;
        armar();
        raiz.querySelectorAll<HTMLElement>('.tj').forEach((t) => t.closest('.esc') === raiz && acomodarTitulo(t));
        encajar();
      }
      otra = cables();
    }
    // si todavía pedía más lugar, se traza una vez más sin ensanchar: lo dibujado tiene que coincidir con lo que se ve
    if (otra) cables(false);
    // el aviso: pasó a vertical porque no entraba, o se pidió horizontal y hay que desplazarse
    // (también en vertical, si una capa tiene tantas tarjetas que ni achicada entra: se desplaza)
    const ancho = lienzo.getBoundingClientRect().width / escalaRaiz();
    // (con posiciones dadas, el lienzo es el que dio la app, más lo que crecieron sus marcos: se desplaza)
    const desborda = ancho > raiz.clientWidth + 1 && (horizontalForzado || modoGeneral() === 'v' || !!posicionesLibres) && config.ajustarAncho && desplazar;
    aviso.hidden = !enVerticalPorAncho && !desborda;
    if (desborda) raiz.dataset.desplazando = 'si';
    else delete raiz.dataset.desplazando;
    const verticalAncho = desborda && !horizontalForzado && !posicionesLibres;
    avisoTexto.textContent = verticalAncho
      ? 'No entra a lo ancho ni en vertical: desplazá de costado para ver todo.'
      : enVerticalPorAncho ? 'No entra a lo ancho: se muestra en vertical.' : 'Se muestra en horizontal: desplazá de costado para ver todo.';
    avisoBoton.textContent = enVerticalPorAncho ? 'Ver en horizontal (desplazando)' : 'Volver a vertical';
    avisoBoton.hidden = (verticalAncho || !!posicionesLibres) && !enVerticalPorAncho;
    // y sus cables se vuelven a ubicar cuando este esquema ya quedó en su lugar
    anidadas.forEach((a) => a.redibujar());
    if (posicionesLibres && alAcomodar) alAcomodar(structuredCloneSimple(acomodoLibre));
  }

  // botón «Personalizar»: abre el mismo panel que usan las apps, como panel lateral (un <dialog> en la
  // capa de arriba de la página: ningún esquema lo recorta). El fondo se atenúa apenas, así se ve cómo
  // cambia el esquema; se cierra con su botón, con Escape o tocando afuera
  if (conPanel) {
    const boton = el('button', 'esc-ajustes', icono('ajustes'));
    boton.setAttribute('type', 'button');
    boton.setAttribute('aria-label', 'Personalizar');
    boton.dataset.globo = 'Personalizar';
    boton.setAttribute('aria-expanded', 'false');
    boton.setAttribute('aria-haspopup', 'dialog');
    const caja = el('dialog', 'esc-panel') as HTMLDialogElement;
    caja.setAttribute('aria-label', `Personalizar${raiz.dataset.titulo ? ` «${raiz.dataset.titulo}»` : ''}`);
    const cerrar = el('button', 'esc-panel-cerrar', 'Cerrar');
    cerrar.setAttribute('type', 'button');
    const panel = crearPanel(config, (c) => {
      escena.configurar(c);
      alCambiarConfig?.(c);
    }, { pieles });
    caja.append(el('header', 'esc-panel-cab', el('h2', 'esc-panel-tit', 'Personalizar'), cerrar), panel.elemento);
    const abierto = () => caja.open;
    const cerrarPanel = () => {
      if (typeof caja.close === 'function') caja.close();
      else caja.removeAttribute('open');
      boton.setAttribute('aria-expanded', 'false');
    };
    caja.addEventListener('close', () => boton.setAttribute('aria-expanded', 'false'));
    cerrar.addEventListener('click', cerrarPanel);
    // tocar afuera del panel (en el fondo atenuado) lo cierra
    caja.addEventListener('click', (ev) => {
      if (ev.target === caja) cerrarPanel();
    });
    boton.addEventListener('click', () => {
      if (abierto()) return cerrarPanel();
      panel.mostrar(config);
      if (typeof caja.showModal === 'function') caja.showModal();
      else caja.setAttribute('open', '');
      boton.setAttribute('aria-expanded', 'true');
    });
    raiz.append(boton, caja);
  }

  // ---------------------------------------------------------------- proceso de cálculo
  const valorDe = (id: string): number => {
    for (const m of marcos) {
      for (const e of m.estados) if (estadoFinal(m.id, e.id) === id && e.valorFinal !== undefined) return numeroDe(e.valorFinal);
      if (id === salidaMarco(m.id, 'vueltas') && m.resultado) return m.resultado.vueltas;
    }
    const deBloque = salidasBloque.get(id);
    if (deBloque) return numeroDe(deBloque.valor);
    const dato = d.datos.find((x) => x.id === id);
    // un vector o una matriz no se sustituye en el proceso de cálculo (todavía): queda como símbolo
    // (un dato sin valor todavía, como uno de un documento que la app no calculó, tampoco)
    if (dato) return numeroDe(dato.valor);
    const t = d.tarjetas.find((x) => x.id === id);
    return numeroDe(t?.resultado?.valor);
  };
  /** lista del proceso de cálculo de todas las tarjetas (para el PDF cuando los nodos no están a la vista) */
  function procesos(): HTMLElement {
    const fmt = formatoDe(config.notaciones);
    const orden = capas.flat().filter((id) => d.tarjetas.some((t) => t.id === id));
    const s = el('section', 'esc-pasos');
    s.setAttribute('aria-label', 'Proceso de cálculo');
    s.append(el('h3', 'pasos-titulo', 'Proceso de cálculo'));
    orden.forEach((id) => {
      const t = d.tarjetas.find((x) => x.id === id)!;
      const i = d.tarjetas.indexOf(t);
      const p = proceso(t.ecuacion, t.entradas.map((e) => ({ simbolo: e.simbolo, valor: valorDe(e.de) })), config.notaciones, fmt);
      const art = el('article', 'pasos-tj');
      art.style.setProperty('--c', `var(--g${t.color === 'k' ? 'k' : t.color.slice(1)})`);
      art.append(el('h4', 'pasos-cab', el('span', 'pasos-cod', t.codigo ?? codigo(i)), el('span', '', t.titulo)));
      const grilla = el('div', 'pasos-lineas');
      p.lineas.forEach((l, k) => {
        const ultima = k === p.lineas.length - 1;
        const valorFinal = ultima && p.resultado !== null;
        const lin = el('div', 'pasos-ec', dibujar(l, config.notaciones));
        if (valorFinal && t.resultado?.unidad) lin.append(el('span', 'u', t.resultado.unidad));
        grilla.append(el('div', 'pasos-izq', k === 0 && p.izquierda ? dibujar(p.izquierda, config.notaciones) : ''), el('div', 'pasos-ig', '='), lin);
      });
      art.append(grilla);
      const r = t.resultado?.valor;
      const esperado = numeroDe(r);
      if (p.motivo) art.append(el('p', 'pasos-nota', `La fórmula ${p.motivo}.`));
      else if (p.resultado !== null && Number.isFinite(esperado) && Math.abs(p.resultado - esperado) > Math.max(1e-9, Math.abs(esperado) * 0.005)) {
        art.append(el('p', 'pasos-nota', `El valor de la tarjeta (${escribirNumero(esperado, fmt)}) no coincide con el que sale de la fórmula.`));
      }
      s.append(art);
    });
    return s;
  }
  // si los nodos de proceso están a la vista, el esquema ya los lleva; si no, la lista va debajo
  const datosHoja = (titulo?: string): Hoja => ({ titulo: titulo ?? raiz.dataset.titulo ?? 'Esquema de cálculo', esquema: raiz, procesos: config.pasos ? undefined : procesos(), pie: new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) });
  const exportar = (titulo?: string) => imprimir(datosHoja(titulo));


  // ---------------------------------------------------------------- para enseñar (ver ensenar.ts)
  /** el dato que se está arrastrando, y los ids cuyos números se ven en lugar de sus símbolos */
  let arrastrando: string | null = null;
  let revelados = new Set<string>();
  let revelarPropio = new Set<string>();
  const fmtActual = () => formatoDe(config.notaciones);
  /** el número de un dato o un resultado, escrito como en su tarjeta (null si no es un número) */
  const textoDeValor = (id: string): string | null => {
    const v = valorDe(id);
    if (!Number.isFinite(v)) return null;
    const dec = d.datos.find((x) => x.id === id)?.decimales ?? decimalesPropios.get(id) ?? d.tarjetas.find((t) => t.id === id)?.resultado?.decimales;
    return escribirNumero(dec === undefined ? Number(v.toPrecision(4)) : v, fmtActual(), dec);
  };
  /** cuántos decimales tiene un número como lo escribió la app (0,172 → 3) */
  const decimalesDe = (x: number) => {
    const m = /\.(\d+)$/.exec(String(x));
    return m ? Math.min(6, m[1].length) : 0;
  };
  /** recalcula, en orden, lo que depende de `id` y se puede resolver con números */
  function recalcularDesde(id: string) {
    const deps = dependientes(exteriores, id);
    const fmt = fmtActual();
    for (let vuelta = 0; vuelta <= deps.size; vuelta++) {
      let cambio = false;
      for (const t of exteriores) {
        if (!deps.has(t.id) || !t.resultado) continue;
        // un control (casos que dicen «verifica» o «no verifica»): su estado sale de la rama que vale
        if (t.resultado.verifica !== undefined) {
          const ramas = evaluarCasos(t.ecuacion, t.entradas.map((x) => ({ simbolo: x.simbolo, valor: valorDe(x.de) })), config.notaciones);
          if (ramas && ramas.activa >= 0) {
            const texto = textoDe(ramas.valores[ramas.activa]).toLowerCase();
            const est: Estado | undefined = /no\s*verifica/.test(texto) ? false : /revisar/.test(texto) ? 'revisar' : /verifica/.test(texto) ? true : undefined;
            if (est !== undefined && est !== t.resultado.verifica) {
              t.resultado.verifica = est;
              cambio = true;
            }
          }
        }
        if (esArreglo(t.resultado.valor) || typeof t.resultado.valor === 'string') continue;
        const pr = proceso(t.ecuacion, t.entradas.map((x) => ({ simbolo: x.simbolo, valor: valorDe(x.de) })), config.notaciones, fmt);
        if (pr.resultado === null || !Number.isFinite(pr.resultado)) continue;
        const nuevo = Number(pr.resultado.toPrecision(12));
        if (nuevo !== t.resultado.valor) {
          // se escribe con los decimales que tenía (0,172 sigue con tres), salvo que la tarjeta diga otros
          if (t.resultado.decimales === undefined && typeof t.resultado.valor === 'number') t.resultado.decimales = decimalesDe(t.resultado.valor);
          t.resultado.valor = nuevo;
          cambio = true;
        }
      }
      if (!cambio) break;
    }
  }
  /** vuelve a dibujar en el próximo cuadro (varios cambios seguidos se dibujan una vez) */
  let pendienteDibujo = 0;
  function dibujarPronto() {
    if (pendienteDibujo) return;
    pendienteDibujo = requestAnimationFrame(() => {
      pendienteDibujo = 0;
      const foco = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-out], .tj[data-n]');
      const clave = foco && raiz.contains(foco) ? (foco.dataset.out ? `[data-out="${escaparSel(foco.dataset.out)}"]` : `.tj[data-n="${escaparSel(foco.dataset.n!)}"]`) : null;
      armar();
      redibujar();
      if (clave) raiz.querySelector<HTMLElement>(clave)?.focus({ preventScroll: true });
    });
  }
  function cambiarDato(id: string, x: number, fin: boolean) {
    const dato = d.datos.find((y) => y.id === id);
    if (!dato) return;
    const cambia = dato.valor !== x;
    if (cambia) soltarNucleo();
    dato.valor = x;
    if (recalcularPorDefecto && cambia) recalcularDesde(id);
    alCambiarDato?.(id, x, fin);
    // mientras se arrastra, lo que depende del dato muestra su ecuación con los números
    const deps = dependientes(exteriores, id);
    revelados = fin ? new Set(revelarPropio) : new Set([...revelarPropio, id, ...deps, ...exteriores.filter((t) => deps.has(t.id)).flatMap((t) => t.entradas.map((e) => e.de))]);
    if (cambia || fin) dibujarPronto();
  }
  // arrastrar un dato de costado: se escucha en la ventana, así sigue aunque el esquema se vuelva a dibujar
  raiz.addEventListener('pointerdown', (ev) => {
    const p = (ev.target as HTMLElement).closest<HTMLElement>('.dato.arrastrable[data-out]');
    if (!p || ev.button !== 0 || p.closest('.esc') !== raiz) return;
    const dato = d.datos.find((y) => y.id === p.dataset.out);
    if (!dato?.ajuste || typeof dato.valor !== 'number') return;
    ev.preventDefault();
    // tocar un dato que se mueve solo lo para
    if (osciladores.get(dato.id)?.activo) return animar(dato.id, false);
    p.focus({ preventScroll: true });
    const [x0, v0, aj, id] = [ev.clientX, dato.valor, dato.ajuste, dato.id];
    let movio = false;
    arrastrando = id;
    p.classList.add('arrastrando');
    const mover = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      const pasos = Math.round((e.clientX - x0) / PIXELES_POR_PASO);
      if (!pasos && !movio) return;
      movio = true;
      cambiarDato(id, acotar(v0 + pasos * aj.paso, aj), false);
    };
    const soltar = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      arrastrando = null;
      raiz.querySelector('.dato.arrastrando')?.classList.remove('arrastrando');
      if (movio) cambiarDato(id, (d.datos.find((y) => y.id === id)!.valor as number), true);
      else if (e.type === 'pointerup') alTocar?.(id);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
  });
  raiz.addEventListener('keydown', (ev) => {
    // Escape para todo lo que se mueve solo
    if (ev.key === 'Escape' && [...osciladores.values()].some((o) => o.activo)) {
      ev.preventDefault();
      for (const id of [...osciladores.keys()]) animar(id, false);
      return;
    }
    const p = (ev.target as HTMLElement).closest<HTMLElement>('.dato.arrastrable[data-out]');
    if (!p || p.closest('.esc') !== raiz) return;
    const dato = d.datos.find((y) => y.id === p.dataset.out);
    if (!dato?.ajuste || typeof dato.valor !== 'number') return;
    const aj = dato.ajuste;
    const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[ev.key];
    let x: number | undefined = k !== undefined ? acotar(dato.valor + k * aj.paso, aj) : undefined;
    if (ev.key === 'Home') x = aj.min;
    if (ev.key === 'End') x = aj.max;
    if (x === undefined) return;
    ev.preventDefault();
    cambiarDato(dato.id, x, true);
  });
  // tocar una tarjeta (o un dato que no se arrastra)
  raiz.addEventListener('click', (ev) => {
    if (!alTocar) return;
    const n = (ev.target as HTMLElement).closest<HTMLElement>('.tj[data-n], .dato[data-out]:not(.arrastrable)');
    if (n && n.closest('.esc') === raiz) alTocar(n.dataset.n ?? n.dataset.out!);
  });
  // al pasar el mouse por un símbolo se iluminan todos sus usos: su dato o tarjeta, sus cables y cada
  // lugar de las ecuaciones donde aparece
  const iluminar = (id: string | null) => {
    raiz.classList.toggle('ligando', !!id);
    raiz.querySelectorAll<HTMLElement | SVGElement>('.ligado').forEach((x) => x.classList.remove('ligado'));
    if (!id) return;
    const q = escaparSel(id);
    raiz.querySelectorAll<HTMLElement | SVGElement>(`[data-uso="${q}"], .dato[data-out="${q}"], .ent-s[data-in="${q}"], .esc-cables path[data-senal="${q}"], .tj[data-n="${q}"] .res-s, .tj[data-n="${q}"] .sal-s`).forEach((x) => {
      if (x.closest('.esc') === raiz || x.closest('svg') === svg) x.classList.add('ligado');
    });
  };
  raiz.addEventListener('mouseover', (ev) => {
    const t = ev.target as HTMLElement;
    const u = t.closest<HTMLElement>('[data-uso], .dato[data-out], .ent-s[data-in], .res-s, .sal-s');
    if (!u || u.closest('.esc') !== raiz) return iluminar(null);
    iluminar(u.dataset.uso ?? u.dataset.out ?? u.dataset.in ?? u.closest<HTMLElement>('.tj')?.dataset.n ?? null);
  });
  raiz.addEventListener('mouseleave', () => iluminar(null));

  // un dato que se anima solo (oscilador): desde su menú, con el modo elegido
  const osciladores = new Map<string, Oscilador>();
  let modoAnimar: ModoOscilador = 'ida-y-vuelta';
  function animar(id: string, si = true, o: { modo?: ModoOscilador; periodo?: number; min?: number; max?: number } = {}) {
    osciladores.get(id)?.parar();
    osciladores.delete(id);
    const dato = d.datos.find((y) => y.id === id);
    if (!si || !dato?.ajuste || typeof dato.valor !== 'number') return dibujarPronto();
    const aj = dato.ajuste;
    const osc = crearOscilador(dato.valor, { min: o.min ?? aj.min, max: o.max ?? aj.max, paso: aj.paso, periodo: o.periodo ?? 4, modo: o.modo ?? modoAnimar }, (x, fin) => cambiarDato(id, x, fin), () => {
      osciladores.delete(id);
      dibujarPronto();
    });
    osciladores.set(id, osc);
  }
  const menuAnimar = (x: Dato): SeccionMenu[] => [{ titulo: 'Animar', items: [
    { tipo: 'opciones', etiqueta: 'Cómo se mueve', valor: modoAnimar, opciones: MODOS_OSCILADOR, alCambiar: (m) => {
      modoAnimar = m as ModoOscilador;
      if (osciladores.has(x.id)) animar(x.id);
    } },
    osciladores.get(x.id)?.activo
      ? { tipo: 'accion', etiqueta: 'Parar', accion: () => animar(x.id, false) }
      : { tipo: 'accion', etiqueta: `Animar ${nombreDato(x)} (tocalo o Escape para parar)`, accion: () => animar(x.id) },
  ] }];
  // tarjetas plegadas: solo el título, las entradas y la salida
  const plegadas = new Set(plegadasIniciales ?? []);
  function plegar(id: string, si?: boolean) {
    const ya = plegadas.has(id);
    const quiere = si ?? !ya;
    if (quiere === ya || !d.tarjetas.some((t) => t.id === id)) return;
    soltarNucleo();
    if (quiere) plegadas.add(id);
    else plegadas.delete(id);
    alPlegar?.([...plegadas]);
    armar();
    redibujar();
  }

  /** un programa por dentro (faceta grupo): solo el de una tarjeta de afuera, que es donde se dibuja */
  const puedeAbrirse = (id: string) => exteriores.some((t) => t.id === id && t.grupo);
  function abrir(id: string, si?: boolean) {
    const ya = gruposAbiertos.has(id);
    const quiere = si ?? !ya;
    if (quiere === ya || !puedeAbrirse(id)) return;
    soltarNucleo();
    if (quiere) gruposAbiertos.add(id);
    else gruposAbiertos.delete(id);
    alAbrir?.([...gruposAbiertos].filter(puedeAbrirse));
    armar();
    redibujar();
  }

  /** el lugar chico para el gráfico de la app, después del valor de un dato o de un resultado */
  function lugarDeChispa(despues: ChildNode | null, id: string) {
    if (!despues) return;
    const lugar = el('span', 'esc-chispa');
    lugar.dataset.de = id;
    lugar.setAttribute('aria-hidden', 'true');
    despues.after(lugar);
  }
  // ---------------------------------------------------------------- mover a mano
  /**
   * Posiciones dadas: un nodo que mide más que lo que dio la app (un marco con tarjetas más grandes que
   * los nodos de la app) corre a la derecha lo que estaba a su derecha y abajo lo que estaba debajo,
   * conservando las distancias. Las posiciones de la app no cambian: se recalcula lo que se muestra.
   * El gráfico de un recorrido con lugar propio no se corre por lo que creció su marco (se lo puso viéndolo ya
   * crecido); si algo corre al marco, va con él.
   */
  function correrLoTapado() {
    const pos = posicionesLibres;
    if (!pos) return;
    const ids = idsAfuera.filter((id) => !id.startsWith(PASO) && elementos.get(id) && pos[id]);
    const real = new Map(ids.map((id) => [id, { ...pos[id], w: elementos.get(id)!.offsetWidth, h: elementos.get(id)!.offsetHeight }]));
    /** los gráficos de recorridos con lugar propio, con su marco */
    const puestos = new Map(marcosAfuera.map((m) => [idGrafico(m.id), m.id] as const).filter(([g, m]) => real.has(g) && real.has(m) && !alLado.has(g)));
    const corrido = (m: string) => ({ x: real.get(m)!.x - pos[m].x, y: real.get(m)!.y - pos[m].y });
    // de arriba a la izquierda hacia abajo a la derecha: cada uno corre a los que tapa al crecer
    const orden = [...ids].sort((p, q) => pos[p].x - pos[q].x || pos[p].y - pos[q].y);
    for (const id of orden) {
      if (alLado.has(id) || puestos.has(id)) continue;
      const a = real.get(id)!;
      const dadoW = pos[id].ancho ?? a.w;
      const dadoH = pos[id].alto ?? a.h;
      const dx = a.w - dadoW;
      const dy = a.h - dadoH;
      for (const otro of ids) {
        if (otro === id || alLado.has(otro) || puestos.has(otro)) continue;
        const b = real.get(otro)!;
        const solapaY = b.y < a.y + a.h && b.y + b.h > a.y;
        const solapaX = b.x < a.x + a.w && b.x + b.w > a.x;
        // (con un hueco de por lo menos 48 px, para que los cables que salen del borde tengan lugar)
        if (dx > 0.5 && b.x >= a.x + dadoW - 1 && solapaY) b.x += Math.max(dx, a.x + a.w + 48 - b.x);
        else if (dy > 0.5 && b.y >= a.y + dadoH - 1 && solapaX) b.y += Math.max(dy, a.y + a.h + 48 - b.y);
      }
    }
    for (const [g, m] of puestos) {
      const c = corrido(m);
      real.get(g)!.x += c.x;
      real.get(g)!.y += c.y;
    }
    // el gráfico del recorrido, a la derecha de su marco y a su altura; si ahí hay algo, más abajo
    for (const id of ids) {
      const m = real.get(alLado.get(id) ?? '');
      if (!m) continue;
      const g = real.get(id)!;
      g.x = m.x + m.w + 80;
      g.y = m.y;
      const otros = ids.filter((x) => x !== id && !(alLado.has(x) && ids.indexOf(x) > ids.indexOf(id))).map((x) => real.get(x)!).sort((p, q) => p.y - q.y);
      for (const b of otros) if (b.x < g.x + g.w + 24 && b.x + b.w + 24 > g.x && b.y < g.y + g.h + 24 && b.y + b.h + 24 > g.y) g.y = b.y + b.h + 24;
      // (guardado sin lo que se corrió su marco: si se lo arrastra, sigue desde donde se ve)
      const c = corrido(alLado.get(id)!);
      pos[id] = { x: g.x - c.x, y: g.y - c.y };
    }
    acomodoLibre = {};
    for (const id of ids) {
      const r = real.get(id)!;
      const e = elementos.get(id)!;
      e.style.left = `${r.x}px`;
      e.style.top = `${r.y}px`;
      acomodoLibre[id] = { x: r.x, y: r.y, ancho: r.w, alto: r.h };
    }
  }
  /** lo que se muestra con posiciones dadas: dónde quedó cada nodo y cuánto mide */
  let acomodoLibre: Record<string, PosicionNodo> = {};
  /** dónde está cada nodo de afuera, medido en la página (en píxeles del lienzo, sin zoom) */
  function posicionesMedidas(): Record<string, PosicionNodo> {
    const L = lienzo.getBoundingClientRect();
    const z = escalaRaiz() * (parseFloat(lienzo.style.zoom) || 1);
    const res: Record<string, PosicionNodo> = {};
    for (const id of idsAfuera) {
      const n = elementos.get(id);
      if (!n || id.startsWith(PASO)) continue;
      const b = n.getBoundingClientRect();
      res[id] = { x: Math.round((b.left - L.left) / z), y: Math.round((b.top - L.top) / z) };
    }
    return res;
  }
  // arrastrar un nodo por su título (una tarjeta, un marco, un gráfico) o por su píldora (un dato)
  if (mover) raiz.addEventListener('pointerdown', (ev) => {
    const t = ev.target as HTMLElement;
    if (ev.button !== 0 || !t.closest('.tit, .mrc-tit, .grf-cab, .grf-tit, .dato:not(.arrastrable), .salida-nodo') || t.closest('button, input, select, .esc-ajustes')) return;
    // el nodo de afuera que contiene lo que se tocó
    let n: HTMLElement | null = t;
    while (n && n.parentElement !== lienzo && !(n.parentElement?.classList.contains('esc-capa') && n.parentElement.parentElement === lienzo)) n = n.parentElement;
    if (!n || n.closest('.esc') !== raiz) return;
    const id = [...elementos].find(([, x]) => x === n)?.[0];
    if (!id) return;
    const [x0, y0] = [ev.clientX, ev.clientY];
    let empezo = false;
    let base: PosicionNodo | null = null;
    const moverA = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      if (!empezo && Math.hypot(e.clientX - x0, e.clientY - y0) < (ev.pointerType === 'mouse' ? 4 : TEMBLOR_DEL_DEDO + 1)) return;
      if (!empezo) {
        empezo = true;
        // la primera vez se toma el acomodo de ahora como posiciones dadas
        if (!posicionesLibres || delNucleo) {
          // (lo acomodado por el núcleo deja de valer: desde acá la web traza los cables)
          posicionesLibres = posicionesMedidas();
          delNucleo = null;
          armar();
          redibujar();
        }
        alLado.delete(id); // (movido a mano, se queda donde lo dejaron)
        base = { ...posicionesLibres[id] };
      }
      const z = escalaRaiz() * (parseFloat(lienzo.style.zoom) || 1);
      const q = posicionesLibres![id];
      q.x = Math.max(0, Math.round(base!.x + (e.clientX - x0) / z));
      q.y = Math.max(0, Math.round(base!.y + (e.clientY - y0) / z));
      const el2 = elementos.get(id);
      if (el2) {
        el2.style.left = `${q.x}px`;
        el2.style.top = `${q.y}px`;
      }
      encajar();
      cables(false);
    };
    const soltar = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      window.removeEventListener('pointermove', moverA);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      if (empezo && posicionesLibres) alMover?.(structuredCloneSimple(Object.fromEntries(Object.entries(posicionesLibres).filter(([k]) => !alLado.has(k)))));
    };
    window.addEventListener('pointermove', moverA);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
  });
  const structuredCloneSimple = (x: Record<string, PosicionNodo>) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, { ...v }]));

  // ---------------------------------------------------------------- zoom de la vista
  function ponerZoom(z: number) {
    const nuevo = Math.round(Math.min(2, Math.max(0.3, z)) * 100) / 100;
    if (nuevo === config.zoom) return;
    config = { ...config, zoom: nuevo };
    redibujar();
    alCambiarConfig?.(config);
  }
  /** el zoom con el que todo el lienzo entra a la vista (a lo ancho y, si la escena tiene alto fijo, a lo alto) */
  function ajustarVista() {
    // el lienzo no siempre crece parejo con el zoom (en vertical, las capas se acomodan al lugar que hay): se
    // vuelve a medir después de dibujar y se corrige, hasta que entra; si sobra lugar, se prueba uno más grande
    const antes = config.zoom;
    let entra: number | null = null;
    let noEntra = Infinity;
    for (let i = 0; i < 6; i++) {
      const { zoom, cabe } = zoomQueEntra();
      if (cabe) entra = config.zoom;
      else noEntra = Math.min(noEntra, config.zoom);
      let nuevo = Math.round(Math.min(2, Math.max(0.3, zoom)) * 100) / 100;
      // (no se vuelve a uno que ya no entró: el siguiente es un poco más chico)
      if (nuevo >= noEntra) nuevo = cabe ? config.zoom : Math.max(0.3, Math.floor(noEntra * 95) / 100);
      if (nuevo === config.zoom || (cabe && nuevo < config.zoom)) break;
      config = { ...config, zoom: nuevo };
      redibujar();
    }
    // el último que se probó puede no entrar: vuelve al más grande que sí
    if (entra !== null && entra !== config.zoom && !zoomQueEntra().cabe) {
      config = { ...config, zoom: entra };
      redibujar();
    }
    if (config.zoom !== antes) alCambiarConfig?.(config);
  }
  /** el zoom con el que entraría lo que se ve ahora, y si con el de ahora ya entra */
  function zoomQueEntra(): { zoom: number; cabe: boolean } {
    const cs = getComputedStyle(raiz);
    const escala = escalaRaiz() * (parseFloat(lienzo.style.zoom) || 1);
    const L = lienzo.getBoundingClientRect();
    const [w, h] = [L.width / escala, L.height / escala];
    const utilW = raiz.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const utilH = raiz.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    // el alto cuenta solo si la escena tiene un alto propio (no crece con lo que tiene adentro)
    const altoFijo = cs.height !== 'auto' && (raiz.style.height !== '' || cs.maxHeight !== 'none' || raiz.scrollHeight > raiz.clientHeight + 1);
    let z = w > 0 ? utilW / w : 1;
    if (altoFijo && h > 0 && utilH > 0) z = Math.min(z, utilH / h);
    // entra si no sobra ni un píxel: con más tolerancia aparecería una barra para desplazarse
    const dibujado = parseFloat(lienzo.style.zoom) || 1;
    const cabe = w <= 0 || (w * dibujado <= utilW + 0.5 && (!altoFijo || utilH <= 0 || h * dibujado <= utilH + 0.5));
    return { zoom: Math.floor(z * 100) / 100, cabe };
  }
  // Ctrl + rueda (o el gesto de pellizcar del panel táctil): acerca y aleja
  let ruedaPendiente = 0;
  let zoomRueda = 0;
  raiz.addEventListener('wheel', (ev) => {
    if (!ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    zoomRueda = (zoomRueda || config.zoom) * Math.exp(-ev.deltaY * 0.0015);
    if (ruedaPendiente) return;
    ruedaPendiente = requestAnimationFrame(() => {
      ruedaPendiente = 0;
      ponerZoom(zoomRueda);
      zoomRueda = 0;
    });
  }, { passive: false });
  // ---------------------------------------------------------------- listo
  /** espera a que la escena esté en la página, con sus fuentes, y dibujada (y sin cambios pendientes) */
  async function esperarListo(): Promise<void> {
    const cuadro = () => new Promise<void>((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));
    for (let i = 0; i < 600 && !raiz.isConnected; i++) await cuadro();
    if (typeof document !== 'undefined' && document.fonts) await document.fonts.ready;
    if (!raiz.isConnected) return;
    if (dibujos === 0) redibujar();
    for (let i = 0; i < 120 && pendienteDibujo; i++) await cuadro();
    await cuadro();
    await cuadro();
  }
  let listoActual: Promise<void> | null = null;

  // ---------------------------------------------------------------- menús (clic derecho)
  function menuTarjeta(t: DatosEscena["tarjetas"][number], tj: HTMLElement, x: number, y: number) {
    const secciones: SeccionMenu[] = [
      { items: [
        { tipo: 'opciones', etiqueta: 'Modo', valor: tj.dataset.modo ?? 'h', opciones: [['h', 'Horizontal'], ['v', 'Vertical']], alCambiar: (m) => {
          modoPropio.set(t.id, m as Modo);
          soltarNucleo();
          armar();
          redibujar();
        } },
      ] },
    ];
    secciones[0].items.push({ tipo: 'casilla', etiqueta: 'Plegada (solo el título)', valor: plegadas.has(t.id), alCambiar: (z) => plegar(t.id, z) });
    if (t.resultado && typeof t.resultado.valor === 'number' && !marcoDe.has(t.id)) {
      secciones[0].items.push({ tipo: 'casilla', etiqueta: 'Con los números', valor: desplegadoPropio.get(t.id) ?? config.calculo === 'numeros', alCambiar: (z) => {
        desplegadoPropio.set(t.id, z);
        soltarNucleo();
        armar();
        redibujar();
      } });
    }
    if (t.resultado && typeof t.resultado.valor === 'number') {
      secciones[0].items.push({ tipo: 'numero', etiqueta: 'Decimales del resultado', valor: decimalesPropios.get(t.id) ?? t.resultado.decimales ?? null, min: 0, max: 8, paso: 1, vacio: 'auto', alCambiar: (z) => {
        if (z === null) decimalesPropios.delete(t.id);
        else decimalesPropios.set(t.id, Math.round(z));
        soltarNucleo();
        armar();
        redibujar();
      } });
    }
    // faceta celda: de qué celda es y qué encontró la revisión de la hoja
    if (t.celda) {
      secciones.push({ titulo: `Celda ${t.celda.ref}`, items: [
        ...(t.celda.hallazgos ?? []).map((h) => ({ tipo: 'nota' as const, texto: h.texto, severidad: h.severidad })),
        ...(alIrACelda ? [{ tipo: 'accion' as const, etiqueta: `Ir a la celda ${t.celda.ref}`, accion: () => alIrACelda(t.celda!.ref) }] : []),
      ] });
    }
    // faceta grupo: el programa que llama la tarjeta, por dentro
    if (t.grupo && puedeAbrirse(t.id)) {
      secciones.push({ titulo: `Programa ${t.grupo.nombre}`, items: [
        { tipo: 'accion', etiqueta: gruposAbiertos.has(t.id) ? 'Cerrar el programa' : 'Ver el programa por dentro', accion: () => abrir(t.id) },
      ] });
    }
    if (edicion) secciones.push(...edicion.menuNodo(t.id));
    secciones.push({ items: [
      { tipo: 'accion', etiqueta: 'Ver su nodo de proceso de cálculo', accion: () => {
        const ir = () => raiz.querySelector<HTMLElement>(`[data-n="${escaparSel(idProceso(t.id))}"]`)?.focus();
        if (!config.pasos) void escena.configurar({ pasos: true }).then(() => {
          alCambiarConfig?.(config);
          ir();
        });
        else ir();
      } },
      { tipo: 'accion', etiqueta: 'Exportar a PDF (esquema y proceso de cálculo)', accion: () => exportar() },
    ] });
    abrirMenu(x, y, t.titulo, secciones, raiz);
  }
  // faceta ejecución: recorrer las vueltas de un marco
  function elegirVuelta(m: DatosMarco, k: number | null, alMarco = true) {
    const antes = vueltaDe.get(m.id);
    // (la última posición del recorrido es el valor final: ya no es una vuelta)
    if (k === null || k >= (m.traza?.estados.length ?? 0)) vueltaDe.delete(m.id);
    else vueltaDe.set(m.id, k);
    armar();
    redibujar();
    raiz.querySelector<HTMLElement>(alMarco ? `.mrc[data-n="${escaparSel(m.id)}"]` : `.grf-marco[data-n="${escaparSel(idGrafico(m.id))}"] .grf-sensor`)?.focus({ preventScroll: true });
    if (vueltaDe.get(m.id) !== antes) alElegirVuelta?.(m.id, vueltaDe.get(m.id) ?? null);
  }
  function ponerRecorrido(id: string, r: RecorridoMarco | null, posicion?: PosicionNodo | null) {
    const m = marcosAfuera.find((x) => x.id === id);
    if (!m || (r === null && !recorridos.has(id))) return;
    const g = idGrafico(id);
    const delNucleoAntes = !!delNucleo;
    soltarNucleo();
    const ponerLugar = () => {
      if (posicion === undefined || !posicionesLibres || !r) return;
      if (posicion) {
        alLado.delete(g);
        posicionesLibres[g] = { ...posicion };
      } else if (posicionesLibres[id]) {
        alLado.set(g, id);
        posicionesLibres[g] = { x: 0, y: 0 };
      }
    };
    // lo mismo que se ve: a lo sumo cambia de lugar, sin armar nada de nuevo
    if (r && JSON.stringify(r) === JSON.stringify(recorridos.get(id))) {
      ponerLugar();
      if (delNucleoAntes) armar();
      if (delNucleoAntes || posicion !== undefined) redibujar();
      return;
    }
    if (r) recorridos.set(id, r);
    else {
      recorridos.delete(id);
      alLado.delete(idGrafico(id));
      if (posicionesLibres) delete posicionesLibres[idGrafico(id)]; // (si vuelve, vuelve al lado de su marco)
    }
    ponerLugar();
    datosDeRecorrido.delete(id);
    graficos.delete(idGrafico(id));
    alCambiarRecorrido?.(id, r);
    armar();
    redibujar();
  }
  /** en el menú del marco y en el de su gráfico: si se muestra, qué y contra qué */
  function seccionRecorrido(m: DatosMarco): SeccionMenu {
    const g = recorridoDe(m);
    const items: SeccionMenu['items'] = [
      { tipo: 'casilla', etiqueta: 'Gráfico del recorrido', valor: !!g, alCambiar: (z) => ponerRecorrido(m.id, z ? {} : null) },
    ];
    if (g) {
      const r = recorridos.get(m.id)!;
      const series = seriesDeMarco(m);
      const estado = g.ejes!.salida!;
      const contra = g.ejes!.variable!;
      if (series.length > 1) items.push({ tipo: 'lista', etiqueta: 'Qué se grafica', valor: estado, opciones: series.map((s): [string, string] => [s.id, s.nombre]), alCambiar: (z) => ponerRecorrido(m.id, { ...r, estado: z, contra: z === contra ? VUELTA : contra }) });
      const ejes = ejesDeRecorrido(m, estado);
      if (ejes.length > 1) items.push({ tipo: 'lista', etiqueta: 'Contra', valor: contra, opciones: ejes.map((x): [string, string] => [x.id, x.nombre]), alCambiar: (z) => ponerRecorrido(m.id, { ...r, estado, contra: z, parejos: undefined }) });
      if (contra !== VUELTA && contra !== ELEMENTO) items.push({ tipo: 'casilla', etiqueta: 'La misma escala en los dos ejes', valor: g.recorrido.parejos, alCambiar: (z) => ponerRecorrido(m.id, { ...r, estado, contra, parejos: z }) });
    }
    return { titulo: 'Recorrido', items };
  }
  function menuMarco(m: DatosMarco, x: number, y: number) {
    const n = m.traza?.estados.length ?? 0;
    const k = vueltaDe.get(m.id);
    const secciones: SeccionMenu[] = [];
    if (m.resultado) secciones.push({ items: [{ tipo: 'nota', texto: `${m.resultado.vueltas} vueltas · ${m.resultado.motivo}` }] });
    if (n) {
      secciones.push({ titulo: 'Recorrer', items: [
        { tipo: 'numero', etiqueta: `Vuelta (1 a ${n})`, valor: k === undefined ? null : k + 1, min: 1, max: n, paso: 1, vacio: 'la final', alCambiar: (z) => elegirVuelta(m, z === null ? null : Math.max(0, Math.min(n - 1, Math.round(z) - 1))) },
        { tipo: 'accion', etiqueta: 'Primera vuelta', accion: () => elegirVuelta(m, 0) },
        { tipo: 'accion', etiqueta: 'Ver el resultado final', accion: () => elegirVuelta(m, null) },
        { tipo: 'nota', texto: 'Con el marco elegido, las flechas ← → pasan de una vuelta a otra.' },
      ] });
    } else secciones.push({ items: [{ tipo: 'nota', texto: m.estados.some((x) => x.falta?.length) ? 'Al marco le falta algo (lo marcado con «?»): todavía no corre.' : 'La app no guardó la traza de este marco: no se puede recorrer.' }] });
    if (marcosAfuera.includes(m) && seriesDeMarco(m).length) secciones.push(seccionRecorrido(m));
    if (edicion?.menuMarco) secciones.push(...edicion.menuMarco(m.id));
    abrirMenu(x, y, m.titulo, secciones, raiz);
  }
  function menuEsquema(x: number, y: number) {
    abrirMenu(x, y, 'Esquema', [
      { items: [
        { tipo: 'opciones', etiqueta: 'Modo de todas las tarjetas', valor: config.modo, opciones: [['h', 'Horizontal'], ['v', 'Vertical']], alCambiar: (m) => {
          void escena.configurar({ modo: m as Modo });
          alCambiarConfig?.({ ...config, modo: m as Modo });
        } },
        { tipo: 'casilla', etiqueta: 'Todas las tarjetas con los números', valor: config.calculo === 'numeros', alCambiar: (z) => {
          void escena.configurar({ calculo: z ? 'numeros' : 'ecuacion' });
          alCambiarConfig?.({ ...config, calculo: z ? 'numeros' : 'ecuacion' });
        } },
        { tipo: 'casilla', etiqueta: 'Nodos de proceso de cálculo', valor: config.pasos, alCambiar: (z) => {
          void escena.configurar({ pasos: z });
          alCambiarConfig?.({ ...config, pasos: z });
        } },
      ] },
      { titulo: `Vista (${Math.round(config.zoom * 100)} %)`, items: [
        { tipo: 'accion', etiqueta: 'Acercar (Ctrl + rueda)', accion: () => ponerZoom(config.zoom * 1.2) },
        { tipo: 'accion', etiqueta: 'Alejar', accion: () => ponerZoom(config.zoom / 1.2) },
        { tipo: 'accion', etiqueta: 'Ajustar: todo a la vista', accion: () => ajustarVista() },
        { tipo: 'accion', etiqueta: 'Tamaño real (100 %)', accion: () => ponerZoom(1) },
      ] },
      ...(edicion ? edicion.menuFondo(x, y) : []),
      { items: [{ tipo: 'accion', etiqueta: 'Exportar a PDF (esquema y proceso de cálculo)', accion: () => exportar() }] },
    ], raiz);
  }
  conMenu(raiz, menuEsquema);

  armar();

  // si algo cambia de tamaño después de dibujar (un gráfico que termina de medirse, una fuente que
  // carga), el lienzo se recentra: los cables y los puertos se vuelven a ubicar para que no queden corridos
  if (typeof ResizeObserver !== 'undefined') {
    let pendiente = 0;
    let previo = '';
    const alCambiarTamano = new ResizeObserver(() => {
      const r = lienzo.getBoundingClientRect();
      const c = raiz.getBoundingClientRect();
      // (también cuenta dónde está: si el contenedor se agranda, el lienzo mide lo mismo pero se recentra)
      const clave = [r.width, r.height, r.left - c.left, r.top - c.top].map((x) => Math.round(x * 10)).join('x');
      if (clave === previo || !raiz.isConnected) return;
      previo = clave;
      cancelAnimationFrame(pendiente);
      pendiente = requestAnimationFrame(() => {
        // al reacomodarse por un cambio de tamaño se trazan de nuevo, sin ensanchar huecos: ensanchar acá
        // cambiaría el tamaño otra vez y podría no terminar nunca (los huecos se ensanchan al dibujar)
        cables(false);
        anidadas.forEach((a) => a.redibujar());
      });
    });
    alCambiarTamano.observe(lienzo);
    alCambiarTamano.observe(raiz);
  }
  // la escena termina de dibujarse sola cuando entra a la página (con sus fuentes), aunque la app no
  // espere `listo` ni cambie el tamaño: si no, con posiciones dadas el lienzo quedaba de ancho 0
  if (typeof ResizeObserver !== 'undefined') {
    const alEntrar = new ResizeObserver(() => {
      if (!raiz.isConnected) return;
      alEntrar.disconnect();
      if (dibujos === 0) redibujar();
      void escena.listo;
    });
    alEntrar.observe(raiz);
  }

  const escena: Escena = {
    raiz,
    redibujar,
    cambiarModo(m: Modo) {
      soltarNucleo();
      modoPropio.clear();
      config = { ...config, modo: m };
      armar();
      redibujar();
    },
    async configurar(parcial) {
      const antes = config;
      soltarNucleo();
      config = normalizarConfig({ ...config, ...parcial }).config;
      if (config.modo !== antes.modo) modoPropio.clear();
      if (config.calculo !== antes.calculo) desplegadoPropio.clear();
      await cargarFuente(FUENTES.find((f) => f.id === config.fuente) ?? FUENTES[0]);
      armar();
      await document.fonts.ready;
      redibujar();
    },
    config: () => config,
    procesos,
    exportarPDF: exportar,
    hoja: (titulo) => armarHoja(datosHoja(titulo)),
    valores: () => Object.fromEntries([...d.datos.map((x) => [x.id, x.valor] as const), ...d.tarjetas.map((t) => [t.id, t.resultado?.valor] as const)]),
    ponerValores(v, o = {}) {
      soltarNucleo();
      for (const [id, x] of Object.entries(v)) {
        const dato = d.datos.find((y) => y.id === id);
        if (dato) dato.valor = x;
        const t = d.tarjetas.find((y) => y.id === id);
        if (t?.resultado) t.resultado.valor = x;
      }
      if (o.recalcular) for (const id of Object.keys(v)) recalcularDesde(id);
      dibujarPronto();
    },
    ponerEstado(id, e) {
      const t = d.tarjetas.find((y) => y.id === id);
      if (!t?.resultado) return;
      soltarNucleo();
      if (e === null) delete t.resultado.verifica;
      else t.resultado.verifica = e;
      dibujarPronto();
    },
    dependientes: (id) => dependientes(d.tarjetas, id),
    vecinos: (id) => vecinosDe(d.tarjetas, id),
    cambiarDato: (id, x, fin = true) => cambiarDato(id, x, fin),
    get listo() {
      if (!listoActual) listoActual = esperarListo().finally(() => (listoActual = null));
      return listoActual;
    },
    ponerZoom,
    ajustarVista,
    posiciones: () => (posicionesLibres ? structuredCloneSimple(posicionesLibres) : posicionesMedidas()),
    volverAlAcomodo() {
      alLado.clear();
      posicionesLibres = null;
      armar();
      redibujar();
    },
    animar,
    plegar,
    abrir,
    ponerRecorrido,
    get abiertos() {
      return [...gruposAbiertos].filter(puedeAbrirse);
    },
    get plegadas() {
      return [...plegadas];
    },
    revelar(ids) {
      revelarPropio = new Set(ids);
      revelados = new Set(revelarPropio);
      dibujarPronto();
    },
  };
  return escena;
}
