// Gráfico de funciones, armado como un nodo más del esquema (la misma anatomía que una tarjeta):
// - entradas: las variables, cada una con su puerto y su rol: X (recorre el eje), C (da la familia
//   de curvas, hasta 5 valores redondos) o P (parámetro, con su deslizador abajo);
// - franja del título: el nombre, el código y los conmutadores (⇄ intercambiar ejes, log en cada eje, tabla);
// - ventana: el gráfico (un solo eje de valores: nunca dos escalas);
// - franja de abajo: los parámetros y la leyenda;
// - salida: la función que se grafica (si hay varias, se elige ahí), con su puerto.
// Cada piel le da su aspecto (R2 plano técnico, R3 circuito, R4 eslabones) con la misma Configuracion
// que los esquemas: piel, tema, fuente, paleta, notaciones.

import type { Color, Nodo } from '../notacion/arbol';
import { fila, rel } from '../notacion/arbol';
import { escribirNumero } from '../notacion/numeros';
import { dibujar } from '../notacion/render';
import { aplicarConfig, normalizarConfig, type Configuracion } from '../config/configuracion';
import { crearPanel } from '../config/panel';
import { abrirMenu, conMenu, type SeccionMenu } from '../menu/menu';
import { cargarFuente, FUENTES } from '../notacion/fuentes';
import { conSimbolos, formatoDe } from '../tarjeta/tarjeta';
import { decimalesDe, escala, marcas, marcasLog, parejar, pasoRedondo, redondear, type Escala } from './escalas';
import { rangoY, tramos, valoresX, type Punto2 } from './muestreo';

export interface VariableGrafico {
  id: string;
  simbolo: Nodo;
  nombre: string;
  valor: number;
  desde: number;
  hasta: number;
  unidad?: string;
  /** recorrerla en escala logarítmica por defecto (rangos de varias décadas) */
  log?: boolean;
  /** solo toma valores enteros (se grafica con puntos, no con una línea) */
  entera?: boolean;
}

export interface SalidaGrafico {
  id: string;
  simbolo: Nodo;
  nombre: string;
  unidad?: string;
  /** la ecuación (se muestra en la vista de tabla y en el nombre accesible) */
  ecuacion?: Nodo;
  color?: Color;
  f: (v: Record<string, number>) => number;
}

export interface Ejes {
  variable: string;
  salida: string;
  /** variable que da la familia de curvas, o null */
  curvas: string | null;
  /** la variable va en el eje vertical y la función en el horizontal */
  traspuesto: boolean;
  logVariable: boolean;
  logSalida: boolean;
}

export interface DatosGrafico {
  titulo: string;
  /** código del gráfico (GR‑01), como el de las ecuaciones */
  codigo?: string;
  variables: VariableGrafico[];
  salidas: SalidaGrafico[];
  ejes?: Partial<Ejes>;
  /** los valores ya vienen hechos, en el orden de las vueltas de un marco (ver `graficoDeRecorrido`): no se usa `f` */
  recorrido?: RecorridoGrafico;
}

/** Un recorrido: un punto por vuelta, en orden. La única variable del gráfico es la del eje. */
export interface RecorridoGrafico {
  /** el número de cada vuelta */
  vueltas: number[];
  /** el valor en el eje de la variable, por vuelta */
  xs: (number | null)[];
  /** el valor de cada salida, por vuelta */
  ys: Record<string, (number | null)[]>;
  /** de qué salida del marco viene cada una (su cable) */
  de: Record<string, string>;
  /** une los puntos en el orden de las vueltas */
  unir: boolean;
  /** la misma escala en los dos ejes */
  parejos: boolean;
  /** el eje de la variable es el número de vuelta */
  porVuelta: boolean;
  /** el símbolo de la vuelta: k (o i) */
  simbolo: Nodo;
}

/** hasta cuántas vueltas se dibuja un punto en cada una; con más, solo la línea y sus puntas */
export const PUNTOS_A_LA_VISTA = 40;

/** Propiedades propias de un gráfico (se cambian con el clic derecho; la app las puede guardar). */
export interface PropiedadesGrafico {
  /** rango de cada variable (null: el de los datos) */
  rangos: Record<string, [number | null, number | null]>;
  /** rango del eje de la función (null: automático) */
  rangoFuncion: [number | null, number | null];
  /** valores de la familia de curvas (vacío: redondos automáticos) */
  curvas: number[];
  alto: 'bajo' | 'medio' | 'alto';
  grilla: boolean;
  rotulos: boolean;
}

export const PROPIEDADES_GRAFICO: PropiedadesGrafico = { rangos: {}, rangoFuncion: [null, null], curvas: [], alto: 'medio', grilla: true, rotulos: true };

export interface OpcionesGrafico extends Partial<Configuracion> {
  propiedades?: Partial<PropiedadesGrafico>;
  alCambiarPropiedades?: (p: PropiedadesGrafico) => void;
  conPanel?: boolean;
  /**
   * Dentro de un esquema: id del nodo cuya salida llega por cable al aro de la función.
   * El gráfico toma la piel y el tema del esquema (no los fija él) y no dibuja sus propios puertos.
   */
  entradaDe?: string;
  alCambiarEjes?: (e: Ejes) => void;
  /** en un recorrido: se tocó (o se eligió con Enter) la vuelta de esta posición; null: otra vez la elegida */
  alElegir?: (k: number | null) => void;
  /** opciones de la app para el menú de propiedades, antes de las del gráfico */
  menuPropio?: () => SeccionMenu[];
}

export interface Grafico {
  raiz: HTMLElement;
  redibujar(): void;
  configurar(p: Partial<Configuracion>): Promise<void>;
  ejes(): Ejes;
  fijarEjes(p: Partial<Ejes>): void;
  propiedades(): PropiedadesGrafico;
  fijarPropiedades(p: Partial<PropiedadesGrafico>): void;
  /** abre el menú de propiedades (lo mismo que el clic derecho) */
  abrirMenu(x: number, y: number): void;
  /** en un recorrido: marca la vuelta de esa posición (null: ninguna) */
  elegir(k: number | null): void;
}

const SVG = 'http://www.w3.org/2000/svg';
const MAX_CURVAS = 5;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  e.append(...hijos);
  return e;
}
function sv<K extends keyof SVGElementTagNameMap>(tag: K, atr: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(atr)) e.setAttribute(k, String(v));
  return e;
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

/** Ejes válidos: la variable y la función existen, y la de las curvas es otra variable. */
export function ejesValidos(d: DatosGrafico, p: Partial<Ejes> = {}): Ejes {
  const variable = d.variables.some((v) => v.id === p.variable) ? p.variable! : d.variables[0].id;
  const salida = d.salidas.some((s) => s.id === p.salida) ? p.salida! : d.salidas[0].id;
  const curvas = p.curvas && p.curvas !== variable && d.variables.some((v) => v.id === p.curvas) ? p.curvas : null;
  const v = d.variables.find((x) => x.id === variable)!;
  return {
    variable,
    salida,
    curvas,
    traspuesto: !!p.traspuesto,
    // logarítmica solo si todo el rango es positivo
    logVariable: (p.logVariable ?? !!v.log) && v.desde > 0 && !v.entera,
    logSalida: !!p.logSalida,
  };
}

/** Valores de la variable que da la familia de curvas: redondos, dentro del rango, a lo sumo 5. */
export function valoresCurvas(v: VariableGrafico): number[] {
  if (v.entera) {
    const a = Math.ceil(v.desde);
    const b = Math.floor(v.hasta);
    const paso = Math.max(1, Math.ceil((b - a + 1) / MAX_CURVAS));
    const out: number[] = [];
    for (let k = a; k <= b && out.length < MAX_CURVAS; k += paso) out.push(k);
    return out;
  }
  if (v.log && v.desde > 0) return marcasLog(v.desde, v.hasta).slice(0, MAX_CURVAS);
  for (let n = 4; n >= 1; n--) {
    const m = marcas(v.desde, v.hasta, n).filter((x) => x !== 0 || v.desde < 0);
    if (m.length <= MAX_CURVAS && m.length >= 2) return m;
  }
  return [v.desde, v.hasta];
}

export type Rol = 'x' | 'c' | 'p';

/** Rol de una variable según los ejes. */
export const rolDe = (e: Ejes, id: string): Rol => (e.variable === id ? 'x' : e.curvas === id ? 'c' : 'p');

/**
 * Cambia el rol de una variable y acomoda las demás: siempre hay exactamente una variable en el eje
 * y a lo sumo una que da las curvas.
 */
export function conRol(d: DatosGrafico, e: Ejes, id: string, rol: Rol): Ejes {
  const otra = (excluir: (string | null)[]) => d.variables.find((v) => !excluir.includes(v.id))?.id;
  if (rol === 'x') return ejesValidos(d, { ...e, variable: id, curvas: e.curvas === id ? null : e.curvas, logVariable: undefined });
  if (rol === 'c') {
    if (e.variable !== id) return ejesValidos(d, { ...e, curvas: id });
    const nueva = otra([id]);
    return nueva ? ejesValidos(d, { ...e, variable: nueva, curvas: id, logVariable: undefined }) : e;
  }
  if (e.curvas === id) return ejesValidos(d, { ...e, curvas: null });
  if (e.variable === id) {
    const nueva = otra([id, e.curvas]) ?? e.curvas;
    if (!nueva) return e;
    return ejesValidos(d, { ...e, variable: nueva, curvas: nueva === e.curvas ? null : e.curvas, logVariable: undefined });
  }
  return e;
}

const GLIFO: Record<string, Record<Rol, string>> = {
  r2: { x: 'X', c: 'C', p: 'P' },
  r3: { x: '↔', c: '≋', p: '·' },
  r4: { x: '↔', c: '≋', p: '·' },
};
const NOMBRE_ROL: Record<Rol, string> = { x: 'eje del gráfico', c: 'una curva por valor', p: 'parámetro' };

/** Íconos de los conmutadores (trazo de 1,4 en una grilla de 16). */
export function icono(nombre: 'cambiar' | 'escala-x' | 'escala-y' | 'tabla' | 'ajustes', log = false): SVGSVGElement {
  const s = sv('svg', { viewBox: '0 0 16 16', width: 14, height: 14, class: 'grf-icono', 'aria-hidden': 'true' });
  const t = (d: string) => s.append(sv('path', { d }));
  if (nombre === 'cambiar') {
    t('M3 5.5h9.5M10 3l2.5 2.5L10 8M13 10.5H3.5M6 8l-2.5 2.5L6 13');
  } else if (nombre === 'escala-x' || nombre === 'escala-y') {
    // eje con marcas parejas (lineal) o que se aprietan (logarítmica)
    const xs = log ? [2.5, 8, 11.2, 13.1, 14.3] : [2.5, 5.5, 8.5, 11.5, 14.5];
    const g = sv('g', nombre === 'escala-y' ? { transform: 'rotate(-90 8 8)' } : {});
    g.append(sv('path', { d: `M1.5 11.5H15 ${xs.map((x) => `M${x} 11.5V7.5`).join(' ')}` }));
    s.append(g);
  } else if (nombre === 'tabla') {
    t('M2.5 3.5h11v9h-11zM2.5 6.5h11M2.5 9.5h11M6.5 3.5v9');
  } else {
    // rueda dentada: ocho dientes y un agujero
    const dientes = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4;
      const p = (r: number) => `${(8 + r * Math.cos(a)).toFixed(2)} ${(8 + r * Math.sin(a)).toFixed(2)}`;
      return `M${p(4.6)}L${p(6.6)}`;
    }).join('');
    t(dientes);
    s.append(sv('circle', { cx: 8, cy: 8, r: 4.4 }), sv('circle', { cx: 8, cy: 8, r: 1.6 }));
  }
  return s;
}

/** El menor y el mayor (sin repartirlos como argumentos: un recorrido puede tener 100 000 vueltas). */
function extremos(ys: number[]): [number, number] {
  let [a, b] = [Infinity, -Infinity];
  for (const y of ys) {
    if (!Number.isFinite(y)) continue;
    if (y < a) a = y;
    if (y > b) b = y;
  }
  return a <= b ? [a, b] : [0, 1];
}

export function crearGrafico(d: DatosGrafico, opciones: OpcionesGrafico = {}): Grafico {
  const { conPanel = true, alCambiarEjes, entradaDe, propiedades: props0, alCambiarPropiedades, alElegir, menuPropio, ...resto } = opciones;
  let props: PropiedadesGrafico = { ...PROPIEDADES_GRAFICO, ...props0 };
  let config = normalizarConfig(resto).config;
  let ejes = ejesValidos(d, d.ejes);
  const rec = d.recorrido;
  let elegida: number | null = null;
  const valores: Record<string, number> = Object.fromEntries(d.variables.map((v) => [v.id, v.valor]));
  /** la variable con el rango propio que se le haya dado (clic derecho) */
  const varDe = (id: string): VariableGrafico => {
    const v = d.variables.find((x) => x.id === id)!;
    const [a, b] = props.rangos[id] ?? [null, null];
    const desde = a ?? v.desde;
    const hasta = b ?? v.hasta;
    return desde < hasta ? { ...v, desde, hasta } : v;
  };
  const salDe = (id: string) => d.salidas.find((s) => s.id === id)!;
  const fmt = () => formatoDe(config.notaciones);
  const mt = (n: Nodo) => dibujar(n, config.notaciones);

  /** número para leer: decimales según el paso, o potencia de diez si es muy grande o muy chico */
  const numero = (x: number, paso?: number): string => {
    if (!Number.isFinite(x)) return '—';
    const a = Math.abs(x);
    if (a !== 0 && (a >= 1e6 || a < 1e-3)) {
      const k = Math.floor(Math.log10(a));
      const m = x / 10 ** k;
      const ms = Math.abs(m - 1) < 1e-9 ? '' : `${escribirNumero(Number(m.toPrecision(3)), fmt())}·`;
      return `${ms}10${String(k).split('').map((c) => SUP[c]).join('')}`;
    }
    const dec = paso !== undefined ? decimalesDe(paso) : a >= 100 ? 1 : a >= 1 ? 3 : 4;
    return escribirNumero(Number(x.toFixed(dec)), fmt(), dec);
  };

  /** un valor de un recorrido, con 8 cifras: cerca de donde converge, las vueltas se distinguen recién ahí */
  const cifras = (x: number): string => {
    const a = Math.abs(x);
    return !Number.isFinite(x) || (a !== 0 && (a >= 1e9 || a < 1e-3)) ? numero(x) : escribirNumero(Number(x.toPrecision(8)), fmt());
  };

  const raiz = el('div', 'grf');
  const marco = el('figure', 'grf-marco');
  const ent = el('div', 'grf-ent');
  const tit = el('div', 'grf-tit');
  const ven = el('div', 'grf-ven');
  const res = el('div', 'grf-res');
  // sin columna de salida: el gráfico es un nodo final; la función le llega por la izquierda
  marco.append(ent, tit, ven, res);
  const tabla = el('div', 'grf-tabla');
  tabla.hidden = true;
  const aviso = el('p', 'grf-aviso');
  aviso.setAttribute('aria-live', 'polite');
  raiz.append(marco, aviso, tabla);
  let panelCaja: HTMLElement | null = null;

  const fijar = (p: Partial<Ejes>) => cambiar(ejesValidos(d, { ...ejes, ...p }));
  function cambiar(e: Ejes) {
    ejes = e;
    alCambiarEjes?.(ejes);
    armar();
  }

  /** conmutador de la franja del título: un ícono con su nombre en un globo (sin texto: no ocupa lugar ni depende del idioma) */
  const conmutador = (icono: SVGSVGElement, nombre: string, activo: boolean | null, accion: () => void, habilitado = true) => {
    const b = el('button', 'grf-chip', icono);
    b.type = 'button';
    b.dataset.globo = nombre;
    b.setAttribute('aria-label', nombre);
    if (activo !== null) b.setAttribute('aria-pressed', String(activo));
    b.disabled = !habilitado;
    b.onclick = accion;
    return b;
  };

  // ---------------------------------------------------------------- piezas (se rearman al cambiar algo)
  function armar() {
    const glifos = GLIFO[config.piel];
    // entrada: arriba, la función que llega (con su aro; si hay varias, se elige cuál graficar);
    // debajo, sus variables, cada una con su rol (un selector invisible encima del glifo)
    const funciones = d.salidas.map((s) => {
      const b = el('button', 'grf-fun', mt(s.simbolo));
      b.type = 'button';
      b.title = s.nombre;
      b.setAttribute('aria-label', d.salidas.length > 1 ? `Graficar ${s.nombre}` : s.nombre);
      b.setAttribute('aria-pressed', String(s.id === ejes.salida));
      b.disabled = d.salidas.length === 1;
      b.onclick = () => fijar({ salida: s.id });
      if (entradaDe && s.id === ejes.salida) b.dataset.in = rec?.de[s.id] ?? entradaDe;
      return b;
    });
    const variables = d.variables.map((v) => {
      const rol = rolDe(ejes, v.id);
      const sel = el('select', 'grf-rol-sel');
      sel.setAttribute('aria-label', `Rol de ${v.nombre}`);
      sel.title = `${v.nombre}: ${NOMBRE_ROL[rol]}`;
      for (const r of ['x', 'c', 'p'] as Rol[]) sel.append(new Option(`${glifos[r]} · ${NOMBRE_ROL[r]}`, r, false, r === rol));
      sel.disabled = !!rec; // (en un recorrido, lo que va en el eje se elige en el menú)
      sel.onchange = () => cambiar(conRol(d, ejes, v.id, sel.value as Rol));
      const rolEl = el('span', `grf-rol ${rol}`, el('span', '', glifos[rol]), sel);
      const fila_ = el('span', 'grf-var', rolEl, mt(v.simbolo));
      fila_.dataset.var = v.id;
      return fila_;
    });
    ent.replaceChildren(el('div', 'grf-funs', ...funciones), el('div', 'grf-vars', ...variables));

    // franja del título: nombre, conmutadores y código
    const hVar = !ejes.traspuesto;
    const vLog = ejes.logVariable;
    const sLog = ejes.logSalida;
    const logH = hVar ? vLog : sLog;
    const logV = hVar ? sLog : vLog;
    const v = varDe(ejes.variable);
    const puedeLogVar = v.desde > 0 && !v.entera;
    const ponerLog = (horizontal: boolean, valor: boolean) => fijar(horizontal === hVar ? { logVariable: valor } : { logSalida: valor });
    const chips = el('span', 'grf-chips',
      conmutador(icono('cambiar'), 'Intercambiar los ejes', ejes.traspuesto, () => fijar({ traspuesto: !ejes.traspuesto })),
      conmutador(icono('escala-x', logH), logH ? 'Eje x: escala logarítmica' : 'Eje x: escala lineal', logH, () => ponerLog(true, !logH), hVar ? puedeLogVar : true),
      conmutador(icono('escala-y', logV), logV ? 'Eje y: escala logarítmica' : 'Eje y: escala lineal', logV, () => ponerLog(false, !logV), hVar ? true : puedeLogVar),
      conmutador(icono('tabla'), 'Ver los valores en una tabla', !tabla.hidden, () => {
        tabla.hidden = !tabla.hidden;
        armar();
      }),
    );
    if (conPanel) {
      chips.append(conmutador(icono('ajustes'), 'Personalizar (piel, tema, fuente, colores, notaciones)', !!panelCaja && !panelCaja.hidden, () => {
        if (panelCaja) {
          panelCaja.hidden = !panelCaja.hidden;
          armar();
        }
      }));
    }
    tit.replaceChildren(el('span', 'grf-tit-texto', ...conSimbolos(d.titulo)), chips);
    if (d.codigo) tit.append(el('span', 'grf-cod', d.codigo));

    marco.style.setProperty('--c', colorSalida(salDe(ejes.salida)));

    // parámetros (abajo)
    const libres = d.variables.filter((x) => x.id !== ejes.variable && x.id !== ejes.curvas);
    res.replaceChildren(...libres.map((x) => {
      const r = el('input', 'grf-desliz');
      r.type = 'range';
      const log = !!x.log && x.desde > 0;
      const a = log ? Math.log10(x.desde) : x.desde;
      const b = log ? Math.log10(x.hasta) : x.hasta;
      r.min = String(a);
      r.max = String(b);
      r.step = x.entera ? '1' : String((b - a) / 200);
      r.value = String(log ? Math.log10(valores[x.id]) : valores[x.id]);
      r.setAttribute('aria-label', x.nombre);
      const lectura = el('span', 'grf-lectura');
      const leer = () => lectura.replaceChildren(mt(fila(x.simbolo, rel('='))), el('span', 'v', numero(valores[x.id], pasoRedondo(x.desde, x.hasta, 200))), x.unidad ? el('span', 'u', x.unidad) : '');
      leer();
      r.oninput = () => {
        const y = Number(r.value);
        valores[x.id] = log ? 10 ** y : y;
        leer();
        dibujarPlano();
      };
      return el('label', 'grf-param', lectura, r);
    }));
    const ley = el('span', 'grf-leyenda');
    res.append(ley);
    dibujarPlano();
  }

  function colorDe(simbolo: Nodo): string {
    let c: string | undefined;
    const buscar = (n: Nodo) => {
      if (c) return;
      if ('c' in n && typeof n.c === 'string' && /^c\d$/.test(n.c)) c = n.c;
      for (const hijo of Object.values(n)) {
        if (hijo && typeof hijo === 'object') {
          if (Array.isArray(hijo)) hijo.forEach((h) => h && typeof h === 'object' && 't' in h && buscar(h as Nodo));
          else if ('t' in hijo) buscar(hijo as Nodo);
        }
      }
    };
    buscar(simbolo);
    return c ? `var(--g${c.slice(1)})` : 'var(--tinta)';
  }
  const colorSalida = (s: SalidaGrafico) => (s.color && s.color !== 'k' ? `var(--g${s.color.slice(1)})` : colorDe(s.simbolo));

  // ---------------------------------------------------------------- plano
  function dibujarPlano() {
    const v = varDe(ejes.variable);
    const s = salDe(ejes.salida);
    const vc = ejes.curvas ? varDe(ejes.curvas) : null;
    const familia = vc ? (props.curvas.length ? props.curvas.slice(0, MAX_CURVAS) : valoresCurvas(vc)) : [NaN];
    const pasoFam = familia.length > 1 && !(vc && vc.log) ? Math.min(...familia.slice(1).map((c, i) => Math.abs(c - familia[i]))) : undefined;
    const xs = rec ? rec.xs.map((x) => x ?? NaN) : valoresX(v.desde, v.hasta, 241, ejes.logVariable, v.entera);
    const evaluar = (args: Record<string, number>) => {
      try {
        return s.f(args);
      } catch {
        return NaN;
      }
    };
    const series = familia.map((c, i) => {
      const pts = xs.map((x, k) => {
        if (rec) return { x, y: rec.ys[s.id][k] ?? NaN };
        const args = { ...valores, [v.id]: x };
        if (vc) args[vc.id] = c;
        return { x, y: evaluar(args) };
      });
      const color = vc ? `var(--g${i})` : colorSalida(s);
      return { c, pts, color, nombre: vc ? `${numero(c, pasoFam)}${vc.unidad ? ' ' + vc.unidad : ''}` : s.nombre };
    });

    const ys = series.flatMap((x) => x.pts.map((p) => p.y));
    let logSal = ejes.logSalida;
    if (logSal && !ys.some((y) => y > 0)) logSal = false;
    aviso.textContent = ejes.logSalida && !logSal ? 'La escala logarítmica necesita valores positivos: queda lineal.' : '';
    // (un recorrido se ve entero: el pico de Collatz no es una asíntota)
    let [y0, y1] = (rec ? extremos : rangoY)(logSal ? ys.filter((y) => y > 0) : ys);
    if (logSal) {
      y0 = 10 ** Math.floor(Math.log10(y0));
      y1 = 10 ** Math.ceil(Math.log10(y1));
    }
    const [fMin, fMax] = props.rangoFuncion;
    const fijo = fMin !== null && fMax !== null && fMin < fMax && !(logSal && fMin <= 0);
    if (fijo) [y0, y1] = [fMin, fMax];

    // tamaño: el ancho que deja el marco; el alto, proporcionado y acotado (el gráfico es una ventana, no una página)
    const ev = getComputedStyle(ven);
    const util = ven.clientWidth - (parseFloat(ev.paddingLeft) || 0) - (parseFloat(ev.paddingRight) || 0);
    const ancho = Math.max(260, util > 0 ? util : 420);
    const [kAlto, minAlto, maxAlto] = props.alto === 'bajo' ? [0.32, 130, 190] : props.alto === 'alto' ? [0.62, 230, 380] : [0.44, 170, 260];
    const alto = Math.round(Math.min(maxAlto, Math.max(minAlto, ancho * kAlto)));
    let domV: [number, number] = [v.desde, v.hasta];
    const nV = ejes.traspuesto ? Math.max(3, Math.round(alto / 50)) : Math.max(3, Math.round(ancho / 85));
    const nS = ejes.traspuesto ? Math.max(3, Math.round(ancho / 85)) : Math.max(3, Math.round(alto / 50));
    let domS: [number, number] = logSal || fijo ? [y0, y1] : redondear(y0, y1, nS);
    // el valor que va en el eje de un recorrido (que no es la vuelta) también empieza y termina en una marca
    const propio = (props.rangos[v.id] ?? []).some((q) => q !== null);
    if (rec && !v.entera && !propio) domV = ejes.logVariable ? [10 ** Math.floor(Math.log10(v.desde)), 10 ** Math.ceil(Math.log10(v.hasta))] : redondear(v.desde, v.hasta, nV);
    const largoTxt = (t: string[]) => Math.max(0, ...t.map((x) => x.length)) * 6.1;
    const arr = 20; // lugar para el rótulo del eje vertical
    const aba = 30; // marcas y rótulo del eje horizontal
    /** las marcas de los dos ejes, sus textos y lo que ocupan los del vertical */
    const marcar = () => {
      const deV = ejes.logVariable ? marcasLog(domV[0], domV[1]) : marcas(domV[0], domV[1], nV).filter((x) => !v.entera || Number.isInteger(x));
      const deS = logSal ? marcasLog(domS[0], domS[1]) : marcas(domS[0], domS[1], nS);
      const pV = deV.length > 1 ? deV[1] - deV[0] : 1;
      const pS = deS.length > 1 ? deS[1] - deS[0] : 1;
      const aV = deV.map((x) => numero(x, ejes.logVariable ? undefined : pV));
      const aS = deS.map((x) => numero(x, logSal ? undefined : pS));
      return { tV: deV, tS: deS, pasoV: pV, pasoS: pS, txtV: aV, txtS: aS, izq: Math.ceil(largoTxt(ejes.traspuesto ? aV : aS)) + 10 };
    };
    let m = marcar();
    if (rec?.parejos && !ejes.logVariable && !logSal && !propio && !fijo) {
      const [baseV, baseS] = [domV, domS];
      // dos veces: al agrandar un dominio pueden cambiar los textos del eje, y con ellos el lugar que queda
      for (let i = 0; i < 2; i++) {
        const lados: [number, number] = [ancho - 8 - m.izq, alto - aba - arr];
        if (ejes.traspuesto) [domS, domV] = parejar(baseS, baseV, ...lados);
        else [domV, domS] = parejar(baseV, baseS, ...lados);
        const antes = m.izq;
        m = marcar();
        if (i) m.izq = antes;
      }
    }
    const { tV, tS, pasoV, txtV, txtS, izq } = m;
    const rangoCorte: [number, number] = logSal ? [y0, y1] : domS;
    const eV: Escala = ejes.traspuesto ? escala(domV, [alto - aba, arr], ejes.logVariable) : escala(domS, [alto - aba, arr], logSal);
    // rótulos al final de cada curva (solo el valor), si quedan separados; si no, alcanza con la leyenda
    const ultimos = series.map((se) => {
      const p = [...se.pts].reverse().find((q) => Number.isFinite(q.y) && q.y >= rangoCorte[0] && q.y <= rangoCorte[1]);
      return p && !ejes.traspuesto ? eV.a(p.y) : NaN;
    });
    const orden = ultimos.filter(Number.isFinite).sort((a, b) => a - b);
    const rotulosFinales = props.rotulos && !!vc && familia.length <= 5 && !ejes.traspuesto && !v.entera && orden.length === series.length && orden.every((y, i) => i === 0 || y - orden[i - 1] >= 12);
    const textosFinales = series.map((se) => numero(se.c, pasoFam));
    const der = rotulosFinales ? Math.ceil(largoTxt(textosFinales)) + 12 : 8;
    const eH: Escala = ejes.traspuesto ? escala(domS, [izq, ancho - der], logSal) : escala(domV, [izq, ancho - der], ejes.logVariable);
    const P = (p: Punto2) => (ejes.traspuesto ? { x: eH.a(p.y), y: eV.a(p.x) } : { x: eH.a(p.x), y: eV.a(p.y) });

    const svg = sv('svg', { width: ancho, height: alto, viewBox: `0 0 ${ancho} ${alto}`, class: 'grf-svg', role: 'img' });
    svg.setAttribute('aria-label', `${d.titulo}: ${s.nombre} según ${v.nombre}${vc ? `, una curva por cada valor de ${vc.nombre}` : ''}.`);
    const grilla = sv('g', { class: 'grf-grilla' });
    const textos = sv('g', { class: 'grf-marcas' });
    const [hT, hTxt, vT, vTxt] = ejes.traspuesto ? [tS, txtS, tV, txtV] : [tV, txtV, tS, txtS];
    const abajo = alto - aba;
    // R2: papel milimetrado (una subdivisión entre marcas); R3: grilla suave; R4: puntos en los cruces
    const sub = (t: number[], e: Escala, log: boolean) => (log || t.length < 2 ? [] : t.slice(0, -1).map((x, i) => e.a((x + t[i + 1]) / 2)));
    if (!props.grilla) {
      /* sin grilla: solo los ejes */
    } else if (config.piel === 'r4') {
      for (const a of hT) for (const b of vT) grilla.append(sv('circle', { cx: eH.a(a), cy: eV.a(b), r: 1.1 }));
    } else {
      hT.forEach((t) => grilla.append(sv('line', { x1: eH.a(t), x2: eH.a(t), y1: arr, y2: abajo })));
      vT.forEach((t) => grilla.append(sv('line', { x1: izq, x2: ancho - der, y1: eV.a(t), y2: eV.a(t) })));
      if (config.piel === 'r2') {
        for (const x of sub(hT, eH, ejes.traspuesto ? logSal : ejes.logVariable)) grilla.append(sv('line', { x1: x, x2: x, y1: arr, y2: abajo, class: 'fina' }));
        for (const y of sub(vT, eV, ejes.traspuesto ? ejes.logVariable : logSal)) grilla.append(sv('line', { x1: izq, x2: ancho - der, y1: y, y2: y, class: 'fina' }));
      }
    }
    hT.forEach((t, i) => {
      const tx = sv('text', { x: eH.a(t), y: abajo + 12, 'text-anchor': 'middle', class: 'grf-marca' });
      tx.textContent = hTxt[i];
      textos.append(tx);
    });
    vT.forEach((t, i) => {
      const tx = sv('text', { x: izq - 6, y: eV.a(t) + 3.5, 'text-anchor': 'end', class: 'grf-marca' });
      tx.textContent = vTxt[i];
      textos.append(tx);
    });
    const ejesSvg = sv('g', { class: 'grf-ejes' });
    ejesSvg.append(sv('line', { x1: izq, x2: izq, y1: arr, y2: abajo }), sv('line', { x1: izq, x2: ancho - der, y1: abajo, y2: abajo }));
    const cero = sv('g', { class: 'grf-cero' });
    if (!logSal && domS[0] < 0 && domS[1] > 0) {
      if (ejes.traspuesto) cero.append(sv('line', { x1: eH.a(0), x2: eH.a(0), y1: arr, y2: abajo }));
      else cero.append(sv('line', { x1: izq, x2: ancho - der, y1: eV.a(0), y2: eV.a(0) }));
    }
    if (rec && !ejes.logVariable && domV[0] < 0 && domV[1] > 0) {
      if (ejes.traspuesto) cero.append(sv('line', { x1: izq, x2: ancho - der, y1: eV.a(0), y2: eV.a(0) }));
      else cero.append(sv('line', { x1: eH.a(0), x2: eH.a(0), y1: arr, y2: abajo }));
    }
    const curvas = sv('g', { class: 'grf-curvas' });
    const clip = `grf-clip-${Math.random().toString(36).slice(2, 8)}`;
    const defs = sv('defs');
    const cp = sv('clipPath', { id: clip });
    const holgura = v.entera || rec ? 6 : 2;
    cp.append(sv('rect', { x: izq - holgura, y: arr - holgura, width: ancho - der - izq + 2 * holgura, height: abajo - arr + 2 * holgura }));
    defs.append(cp);
    curvas.setAttribute('clip-path', `url(#${clip})`);
    /** si un punto se puede dibujar (con una escala logarítmica, solo los valores positivos) */
    const sirve = (p: Punto2) => Number.isFinite(p.x) && Number.isFinite(p.y) && !(logSal && p.y <= 0) && !(ejes.logVariable && p.x <= 0);
    for (const se of series) {
      if (rec) {
        const punto = (p: Punto2, clase: string, r: number) => {
          const q = P(p);
          curvas.append(sv('circle', { cx: q.x, cy: q.y, r, class: clase, ...(clase === 'grf-inicio' ? { stroke: se.color } : { fill: se.color }) }));
        };
        const buenos = se.pts.filter(sirve);
        if (rec.unir) {
          let linea = '';
          let sigue = false;
          for (const p of se.pts) {
            if (sirve(p)) {
              const q = P(p);
              linea += `${sigue ? ' L' : `${linea ? ' ' : ''}M`}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
            }
            sigue = sirve(p);
          }
          curvas.append(sv('path', { d: linea, stroke: se.color, class: 'grf-linea grf-recorrido' }));
        }
        if (!rec.unir || buenos.length <= PUNTOS_A_LA_VISTA) buenos.forEach((p) => punto(p, 'grf-punto', rec.unir ? 3 : 3.5));
        // de dónde sale (hueco) y dónde termina (más grande): en una trayectoria no se ve de otra forma
        if (rec.unir && buenos.length) {
          if (!rec.porVuelta) punto(buenos[0], 'grf-inicio', 4);
          punto(buenos[buenos.length - 1], 'grf-punto grf-fin', 4.5);
        }
        const e = elegida === null ? undefined : se.pts[elegida];
        if (e && sirve(e)) {
          const q = P(e);
          curvas.append(sv('circle', { cx: q.x, cy: q.y, r: 7, class: 'grf-elegida' }));
        }
      } else if (v.entera) {
        for (const p of se.pts) {
          if (!Number.isFinite(p.y) || (logSal && p.y <= 0)) continue;
          const q = P(p);
          curvas.append(sv('circle', { cx: q.x, cy: q.y, r: 3.5, fill: se.color, class: 'grf-punto' }));
        }
      } else {
        const util2 = logSal ? se.pts.map((p) => ({ x: p.x, y: p.y > 0 ? p.y : NaN })) : se.pts;
        for (const t of tramos(util2, rangoCorte)) {
          const dpath = t.map((p, i) => {
            const q = P(p);
            return `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
          }).join(' ');
          curvas.append(sv('path', { d: dpath, stroke: se.color, class: 'grf-linea' }));
        }
      }
    }
    const finales = sv('g', { class: 'grf-finales' });
    if (rotulosFinales) {
      series.forEach((_, i) => {
        const tx = sv('text', { x: ancho - der + 5, y: ultimos[i] + 3.5, class: 'grf-marca grf-final' });
        tx.textContent = textosFinales[i];
        finales.append(tx);
      });
    }
    const cruz = sv('g', { class: 'grf-cruz' });
    cruz.style.display = 'none';
    const linea = sv('line', {});
    cruz.append(linea);
    const puntos = series.map((se) => {
      const c = sv('circle', { r: 4, fill: se.color, class: 'grf-marcador' });
      cruz.append(c);
      return c;
    });
    svg.append(defs, grilla, cero, ejesSvg, curvas, textos, finales, cruz);

    // rótulos de los ejes, con el motor de notación
    const rotulo = (sim: Nodo, unidad: string | undefined, clase: string) => {
      const r = el('span', `grf-rotulo ${clase}`, mt(sim));
      if (unidad) r.append(el('span', 'u', `[${unidad}]`)); // como en los planos: H [m]
      return r;
    };
    const rH = ejes.traspuesto ? rotulo(s.simbolo, s.unidad, 'grf-rotulo-h') : rotulo(v.simbolo, v.unidad, 'grf-rotulo-h');
    const rV = ejes.traspuesto ? rotulo(v.simbolo, v.unidad, 'grf-rotulo-v') : rotulo(s.simbolo, s.unidad, 'grf-rotulo-v');
    rH.style.right = `${der}px`;
    rV.style.left = `${Math.max(0, izq - 6)}px`;

    const caja = el('div', 'grf-caja');
    caja.style.height = `${alto}px`;
    const tip = el('div', 'grf-tip');
    tip.hidden = true;
    const sensor = el('div', 'grf-sensor');
    sensor.tabIndex = 0;
    sensor.setAttribute('role', 'slider');
    sensor.setAttribute('aria-label', `Lectura de ${s.nombre}: flechas para recorrer ${v.nombre}`);
    sensor.style.cssText = `left:${izq}px;top:${arr}px;width:${ancho - der - izq}px;height:${abajo - arr}px`;
    caja.append(svg, rH, rV, sensor, tip);
    ven.replaceChildren(caja);

    // lectura: la cruz se engancha al valor de la variable más cercano
    let actual: number | null = null;
    const leer = (i: number | null) => {
      actual = i;
      if (i === null) {
        cruz.style.display = 'none';
        tip.hidden = true;
        return;
      }
      const x = xs[i];
      cruz.style.display = '';
      // (en una trayectoria se lee un punto, no una columna: va sin la recta)
      linea.style.display = rec && !rec.porVuelta ? 'none' : '';
      const pos = ejes.traspuesto ? { x1: izq, x2: ancho - der, y1: eV.a(x), y2: eV.a(x) } : { x1: eH.a(x), x2: eH.a(x), y1: arr, y2: abajo };
      for (const [k, val] of Object.entries(pos)) linea.setAttribute(k, String(val));
      series.forEach((se, k) => {
        const p = se.pts[i];
        const ok = sirve(p) && p.y >= rangoCorte[0] && p.y <= rangoCorte[1] && !(logSal && p.y <= 0);
        puntos[k].style.display = ok ? '' : 'none';
        if (ok) {
          const q = P(p);
          puntos[k].setAttribute('cx', String(q.x));
          puntos[k].setAttribute('cy', String(q.y));
        }
      });
      // el valor primero; la variable arriba
      tip.replaceChildren(el('div', 'grf-tip-var', mt(fila(v.simbolo, rel('='))), el('strong', '', v.entera ? numero(x, 1) : rec ? cifras(x) : numero(x, ejes.logVariable ? undefined : pasoV / 10)), v.unidad ? el('span', 'u', v.unidad) : ''));
      if (rec && !rec.porVuelta) tip.prepend(el('div', 'grf-tip-var', mt(fila(rec.simbolo, rel('='))), el('strong', '', numero(rec.vueltas[i], 1))));
      for (const se of series) {
        const clave = el('i', 'grf-clave');
        clave.style.background = se.color;
        tip.append(el('div', 'grf-tip-fila', clave, el('strong', '', rec ? cifras(se.pts[i].y) : numero(se.pts[i].y)), s.unidad ? el('span', 'u', s.unidad) : '', vc ? el('span', 'grf-tip-nombre', mt(fila(vc.simbolo, rel('='))), se.nombre) : ''));
      }
      tip.hidden = false;
      const q = rec && !rec.porVuelta && sirve(series[0].pts[i]) ? P(series[0].pts[i]) : ejes.traspuesto ? { x: izq + 10, y: eV.a(x) } : { x: eH.a(x), y: arr };
      const derecha = q.x > ancho / 2;
      tip.style.left = derecha ? '' : `${q.x + 10}px`;
      tip.style.right = derecha ? `${ancho - q.x + 10}px` : '';
      tip.style.top = `${Math.min(alto - 90, Math.max(0, q.y))}px`;
      sensor.setAttribute('aria-valuetext', `${rec && !rec.porVuelta ? `vuelta ${rec.vueltas[i]}, ` : ''}${v.nombre} ${numero(x)}: ${series.map((se) => `${se.nombre} ${numero(se.pts[i].y)}`).join(', ')}`);
    };
    const indice = (e: PointerEvent) => {
      const r = sensor.getBoundingClientRect();
      const pos = ejes.traspuesto ? eV.de(arr + e.clientY - r.top) : eH.de(izq + e.clientX - r.left);
      let mejor = 0;
      if (rec && !rec.porVuelta) {
        // el punto más cercano, en px (las medidas de la página vienen con el zoom del esquema)
        const z = sensor.offsetWidth ? r.width / sensor.offsetWidth : 1;
        const [px, py] = [izq + (e.clientX - r.left) / z, arr + (e.clientY - r.top) / z];
        let cerca = Infinity;
        series[0].pts.forEach((p, i) => {
          if (!sirve(p)) return;
          const c = P(p);
          const dist = Math.hypot(c.x - px, c.y - py);
          if (dist <= cerca) [mejor, cerca] = [i, dist];
        });
        return mejor;
      }
      xs.forEach((x, i) => {
        if (Math.abs(x - pos) < Math.abs(xs[mejor] - pos)) mejor = i;
      });
      return mejor;
    };
    sensor.addEventListener('pointermove', (e) => leer(indice(e)));
    if (rec && alElegir) {
      const elegirEste = (i: number | null) => i !== null && alElegir(i === elegida ? null : i);
      sensor.classList.add('elegible');
      sensor.addEventListener('click', (e) => elegirEste(indice(e as PointerEvent)));
      sensor.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        elegirEste(actual);
      });
    }
    sensor.addEventListener('pointerleave', () => leer(null));
    sensor.addEventListener('blur', () => leer(null));
    sensor.addEventListener('keydown', (e) => {
      const paso = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (e.key === 'Escape') leer(null);
      if (!paso) return;
      e.preventDefault();
      leer(Math.max(0, Math.min(xs.length - 1, (actual ?? Math.floor(xs.length / 2)) + paso * Math.max(1, Math.round(xs.length / 60)))));
    });

    // leyenda (con dos curvas o más), al final de la franja de abajo
    const ley = res.querySelector<HTMLElement>('.grf-leyenda');
    if (ley) {
      ley.replaceChildren();
      if (series.length > 1 && vc) {
        ley.append(el('span', 'grf-ley-tit', mt(vc.simbolo)));
        for (const se of series) {
          const clave = el('i', v.entera ? 'grf-clave punto' : 'grf-clave');
          clave.style.background = se.color;
          ley.append(el('span', 'grf-ley', clave, se.nombre));
        }
      }
    }

    // tabla: los mismos valores, sin depender del puntero
    if (!tabla.hidden && rec) tablaDelRecorrido(rec);
    else if (!tabla.hidden) {
      const filas = valoresX(v.desde, v.hasta, 11, ejes.logVariable, v.entera).filter((_, i, a) => a.length <= 11 || i % Math.ceil(a.length / 11) === 0);
      const t = el('table');
      const encab = el('tr', '', el('th', '', mt(v.simbolo), v.unidad ? ` [${v.unidad}]` : ''));
      series.forEach((se) => encab.append(el('th', '', vc ? `${s.nombre} (${se.nombre})` : s.nombre)));
      t.append(el('thead', '', encab));
      const cuerpo = el('tbody');
      for (const x of filas) {
        const tr = el('tr', '', el('td', '', numero(x)));
        for (const se of series) {
          const args = { ...valores, [v.id]: x };
          if (vc) args[vc.id] = se.c;
          tr.append(el('td', '', numero(evaluar(args))));
        }
        cuerpo.append(tr);
      }
      t.append(cuerpo);
      tabla.replaceChildren(...(s.ecuacion ? [el('div', 'grf-ec', mt(s.ecuacion))] : []), t);
    }
    if (config.piel === 'r4') juntas();
    else marco.querySelector('.grf-juntas')?.remove();
  }

  /** la tabla de un recorrido: una fila por vuelta (de muchas, unas 25 parejas y la última) */
  function tablaDelRecorrido(r: RecorridoGrafico) {
    const v = varDe(ejes.variable);
    const paso = Math.ceil(r.vueltas.length / 25);
    const t = el('table');
    const encab = el('tr', '', el('th', '', mt(r.simbolo)));
    if (!r.porVuelta) encab.append(el('th', '', mt(v.simbolo), v.unidad ? ` [${v.unidad}]` : ''));
    d.salidas.forEach((s) => encab.append(el('th', '', mt(s.simbolo), s.unidad ? ` [${s.unidad}]` : '')));
    t.append(el('thead', '', encab));
    const cuerpo = el('tbody');
    r.vueltas.forEach((k, i) => {
      if (i % paso && i !== r.vueltas.length - 1) return;
      const tr = el('tr', '', el('td', '', numero(k, 1)));
      if (!r.porVuelta) tr.append(el('td', '', cifras(r.xs[i] ?? NaN)));
      d.salidas.forEach((s) => tr.append(el('td', '', cifras(r.ys[s.id][i] ?? NaN))));
      cuerpo.append(tr);
    });
    t.append(cuerpo);
    tabla.replaceChildren(t);
  }

  /** R4: ingletes desde las esquinas de la ventana hacia el arco de las esquinas del marco. */
  function juntas() {
    marco.querySelector('.grf-juntas')?.remove();
    const M = marco.getBoundingClientRect();
    const V = ven.getBoundingClientRect();
    if (!M.width || !V.width) return;
    // las medidas de la página vienen con el zoom del esquema; el SVG va en medidas propias del marco
    const z = marco.offsetWidth ? M.width / marco.offsetWidth : 1;
    const W = M.width / z;
    const Hh = M.height / z;
    const capa = sv('svg', { class: 'grf-juntas', width: W, height: Hh });
    const rr = 20 * (1 - Math.SQRT1_2) + 2.5;
    const borde = 1.5;
    const l = (V.left - M.left) / z - borde;
    const r = (V.right - M.left) / z - borde;
    const t = (V.top - M.top) / z - borde;
    const b = (V.bottom - M.top) / z - borde;
    for (const [x1, y1, x2, y2] of [[l, t, rr, rr], [r, t, W - rr - 2 * borde, rr], [l, b, rr, Hh - rr - 2 * borde], [r, b, W - rr - 2 * borde, Hh - rr - 2 * borde]]) {
      capa.append(sv('line', { x1, y1, x2, y2 }));
    }
    marco.append(capa);
  }

  // ---------------------------------------------------------------- personalización
  if (conPanel) {
    panelCaja = el('div', 'esc-panel grf-panel');
    panelCaja.hidden = true;
    const panel = crearPanel(config, (c) => grafico.configurar(c));
    panelCaja.append(panel.elemento);
    raiz.append(panelCaja);
  }

  const aplicar = () => {
    if (entradaDe) {
      // dentro de un esquema: la piel, el tema y las variables de diseño vienen del esquema
      raiz.className = 'grf incrustado';
      return;
    }
    aplicarConfig(raiz, config);
    raiz.classList.add('grf');
  };
  aplicar();
  armar();

  let ultimoAncho = 0;
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      const a = ven.clientWidth;
      if (a && Math.abs(a - ultimoAncho) > 4) {
        ultimoAncho = a;
        dibujarPlano();
      }
    }).observe(ven);
  }

  // ---------------------------------------------------------------- propiedades (clic derecho)
  const fijarProps = (p: Partial<PropiedadesGrafico>) => {
    props = { ...props, ...p };
    alCambiarPropiedades?.(props);
    armar();
  };
  function menu(x: number, y: number) {
    const v = varDe(ejes.variable);
    const base = d.variables.find((q) => q.id === ejes.variable)!;
    const hVar = !ejes.traspuesto;
    const logH = hVar ? ejes.logVariable : ejes.logSalida;
    const logV = hVar ? ejes.logSalida : ejes.logVariable;
    const ponerLog = (horizontal: boolean, valor: boolean) => fijar(horizontal === hVar ? { logVariable: valor } : { logSalida: valor });
    const [fMin, fMax] = props.rangoFuncion;
    const secciones: SeccionMenu[] = [
      ...(menuPropio?.() ?? []),
      { titulo: 'Ejes', items: [
        { tipo: 'opciones', etiqueta: 'Escala del eje x', valor: logH ? 'log' : 'lin', opciones: [['lin', 'Lineal'], ['log', 'Logarítmica']], alCambiar: (z) => ponerLog(true, z === 'log') },
        { tipo: 'opciones', etiqueta: 'Escala del eje y', valor: logV ? 'log' : 'lin', opciones: [['lin', 'Lineal'], ['log', 'Logarítmica']], alCambiar: (z) => ponerLog(false, z === 'log') },
        { tipo: 'casilla', etiqueta: 'Intercambiar los ejes', valor: ejes.traspuesto, alCambiar: (z) => fijar({ traspuesto: z }) },
      ] },
      { titulo: `Rango de ${base.nombre}`, items: [
        { tipo: 'numero', etiqueta: 'Desde', valor: props.rangos[v.id]?.[0] ?? null, vacio: rec && !base.entera ? 'automático' : String(base.desde), alCambiar: (z) => fijarProps({ rangos: { ...props.rangos, [v.id]: [z, props.rangos[v.id]?.[1] ?? null] } }) },
        { tipo: 'numero', etiqueta: 'Hasta', valor: props.rangos[v.id]?.[1] ?? null, vacio: rec && !base.entera ? 'automático' : String(base.hasta), alCambiar: (z) => fijarProps({ rangos: { ...props.rangos, [v.id]: [props.rangos[v.id]?.[0] ?? null, z] } }) },
      ] },
      { titulo: `Rango de ${salDe(ejes.salida).nombre}`, items: [
        { tipo: 'numero', etiqueta: 'Mínimo', valor: fMin, vacio: 'automático', alCambiar: (z) => fijarProps({ rangoFuncion: [z, props.rangoFuncion[1]] }) },
        { tipo: 'numero', etiqueta: 'Máximo', valor: fMax, vacio: 'automático', alCambiar: (z) => fijarProps({ rangoFuncion: [props.rangoFuncion[0], z] }) },
      ] },
    ];
    if (ejes.curvas) {
      const vc = varDe(ejes.curvas);
      secciones.push({ titulo: `Curvas de ${vc.nombre}`, items: [
        { tipo: 'texto', etiqueta: 'Valores', valor: props.curvas.join('; '), ayuda: valoresCurvas(vc).join('; '), alCambiar: (z) => fijarProps({ curvas: z.split(/[;\s]+/).map((w) => Number(w.replace(',', '.'))).filter(Number.isFinite).slice(0, MAX_CURVAS) }) },
      ] });
    }
    secciones.push({ titulo: 'Vista', items: [
      { tipo: 'opciones', etiqueta: 'Alto', valor: props.alto, opciones: [['bajo', 'Bajo'], ['medio', 'Medio'], ['alto', 'Alto']], alCambiar: (z) => fijarProps({ alto: z as PropiedadesGrafico['alto'] }) },
      { tipo: 'casilla', etiqueta: 'Grilla', valor: props.grilla, alCambiar: (z) => fijarProps({ grilla: z }) },
      { tipo: 'casilla', etiqueta: 'Valores al final de las curvas', valor: props.rotulos, alCambiar: (z) => fijarProps({ rotulos: z }) },
    ] }, { items: [
      { tipo: 'accion', etiqueta: tabla.hidden ? 'Ver la tabla de valores' : 'Ocultar la tabla de valores', accion: () => {
        tabla.hidden = !tabla.hidden;
        armar();
      } },
      { tipo: 'accion', etiqueta: 'Restablecer las propiedades', accion: () => fijarProps({ ...PROPIEDADES_GRAFICO }) },
    ] });
    abrirMenu(x, y, d.titulo, secciones, (marco.closest('.esc') as HTMLElement | null) ?? raiz);
  }
  marco.tabIndex = 0;
  marco.setAttribute('aria-label', `${d.titulo}. Mayús+F10: propiedades`);
  conMenu(marco, menu);

  const grafico: Grafico = {
    raiz,
    redibujar: dibujarPlano,
    async configurar(p) {
      config = normalizarConfig({ ...config, ...p }).config;
      await cargarFuente(FUENTES.find((f) => f.id === config.fuente) ?? FUENTES[0]);
      aplicar();
      armar();
    },
    ejes: () => ejes,
    fijarEjes: fijar,
    propiedades: () => props,
    fijarPropiedades: fijarProps,
    abrirMenu: menu,
    elegir(k) {
      if (k === elegida) return;
      elegida = k;
      dibujarPlano();
    },
  };
  return grafico;
}
