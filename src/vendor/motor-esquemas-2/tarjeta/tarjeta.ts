// La tarjeta de cinco piezas: título, entradas, ecuación, resultado y salida.
// Los datos no van adentro: son píldoras afuera (ver escena.ts).

import { tipoDeSimbolo, tipoDeValor, type TipoValor } from './puertos';
import { arbolDeValor, esArreglo, textoDeDimension, type Valor } from './valores';
import { fila, rel, type Color, type Nodo } from '../notacion/arbol';
import type { Elecciones } from '../notacion/convenciones';
import { escribirNumero, type FormatoNumero } from '../notacion/numeros';
import { dibujar } from '../notacion/render';
import { largoMinimo, palabras, repartir } from './lomo';


/** El estado de una verificación: verifica, no verifica, o hay que revisarla (la app no pudo decidir). */
export type Estado = boolean | 'revisar';
export const textoDeEstado = (e: Estado): string => (e === true ? 'verifica' : e === 'revisar' ? 'revisar' : 'no verifica');

export type Modo = 'h' | 'v';

export interface DatosTarjeta {
  id: string;
  titulo: string;
  codigo?: string;
  /** color del resultado: tiñe la salida y el título */
  color: Color;
  entradas: { de: string; simbolo: Nodo }[];
  ecuacion: Nodo;
  /** el valor puede ser un vector o una matriz (ver valores.ts) */
  /** `verifica`: el estado que va al lado del resultado: verifica (true), no verifica (false) o revisar */
  resultado?: { simbolo: Nodo; valor?: Valor; decimales?: number; unidad?: string; verifica?: Estado; tipo?: TipoValor };
  /** el cálculo desplegado: la fórmula con los números puestos (sin el «=»), que va debajo de la ecuación */
  desarrollo?: Nodo;
  modo?: Modo;
  /** faceta «celda»: la tarjeta es una fórmula de una hoja de cálculo */
  celda?: FacetaCelda;
}

/** Faceta «celda»: de qué celda sale la tarjeta y qué encontró la revisión de la hoja. */
export interface FacetaCelda {
  /** dirección: B7, o 'Hoja 2'!B7 */
  ref: string;
  hallazgos?: { severidad: 'error' | 'aviso' | 'info'; texto: string }[];
}

const COLOR_VAR: Record<Color, string> = { c0: '--g0', c1: '--g1', c2: '--g2', c3: '--g3', c4: '--g4', c5: '--g5', k: '--gk' };

/**
 * Un valor escrito (1,414 21 o 4,441·10⁻¹⁶). El exponente va aparte, en letra proporcional:
 * en la letra de ancho fijo de los valores, «⁻¹⁶» quedaba con huecos entre los caracteres.
 */
export function spanValor(texto: string, clase = 'v'): HTMLElement {
  const s = document.createElement('span');
  s.className = clase;
  const m = /^(.*·10)([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(texto);
  if (!m) {
    s.textContent = texto;
    return s;
  }
  const exp = document.createElement('span');
  exp.className = 'v-exp';
  exp.textContent = m[2];
  s.append(m[1], exp);
  return s;
}

function el(tag: string, clase: string, ...hijos: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  e.className = clase;
  e.append(...hijos);
  return e;
}

export function formatoDe(e: Elecciones): FormatoNumero {
  return { decimal: (e.decimal ?? 'coma') === 'coma' ? ',' : '.', miles: (e.miles ?? 'fino') as FormatoNumero['miles'] };
}

export function crearTarjeta(d: DatosTarjeta, elecciones: Elecciones = {}): HTMLElement {
  const tj = el('div', 'tj');
  tj.dataset.n = d.id;
  tj.dataset.modo = d.modo ?? 'h';
  tj.dataset.titulo = d.titulo;
  tj.tabIndex = 0;
  tj.setAttribute('aria-label', d.titulo);
  tj.style.setProperty('--c', `var(${COLOR_VAR[d.color]})`);

  const tit = el('div', 'tit', el('span', 'tit-texto', d.titulo));
  tit.dataset.pieza = 'tit';
  // código de la ecuación (EC‑01) o, si la tarjeta es una celda, su dirección (B7)
  const cod = d.celda?.ref ?? d.codigo;
  if (cod) {
    tit.dataset.cod = cod;
    tit.append(el('span', 'tit-cod', cod));
  }
  // hallazgos de la revisión de la hoja: una marca en la esquina, con lo encontrado en un globo
  const hallazgos = d.celda?.hallazgos ?? [];
  if (hallazgos.length) {
    const peor = hallazgos.some((h) => h.severidad === 'error') ? 'error' : hallazgos.some((h) => h.severidad === 'aviso') ? 'aviso' : 'info';
    const marca = el('span', `tj-hallazgo ${peor}`);
    marca.dataset.globo = hallazgos.map((h) => h.texto).join(' · ');
    marca.textContent = String(hallazgos.length); // el número lo muestra la marca de R2
    marca.setAttribute('aria-label', `Revisión: ${marca.dataset.globo}`);
    tj.classList.add('con-hallazgo');
    tit.append(marca);
  }

  const ent = el('div', 'ent');
  ent.dataset.pieza = 'ent';
  for (const e of d.entradas) {
    const s = el('span', 'ent-s', dibujar(e.simbolo, elecciones));
    s.dataset.in = e.de;
    ent.append(s);
  }

  const ec = el('div', 'ec', dibujar(d.ecuacion, elecciones));
  ec.dataset.pieza = 'ec';
  // el cálculo desplegado («con los números»): debajo de la ecuación, la misma fórmula con los números
  // puestos. El resultado va en su renglón, justo abajo: se lee «= 0,1215 · 20 · 1,5» y «W = 3,64 t»
  if (d.desarrollo && d.resultado && typeof d.resultado.valor === 'number') {
    const des = el('div', 'ec-des', dibujar(fila(rel('='), d.desarrollo), elecciones));
    ec.append(des);
    ec.classList.add('con-des');
  }

  const res = el('div', 'res');
  res.dataset.pieza = 'res';
  const sal = el('div', 'sal');
  sal.dataset.pieza = 'sal';
  if (d.resultado) {
    const r = d.resultado;
    const simb = el('span', 'res-s', dibujar(r.simbolo, elecciones));
    res.append(simb);
    if (esArreglo(r.valor)) {
      res.append(el('span', 'ig', '='), el('span', 'res-arreglo', dibujar(arbolDeValor(r.valor, r.decimales), elecciones)), el('span', 'dim', textoDeDimension(r.valor)));
      if (r.unidad) res.append(el('span', 'u', r.unidad));
    } else if (r.valor !== undefined) {
      res.append(el('span', 'ig', '='), spanValor(escribirNumero(r.valor, formatoDe(elecciones), r.decimales)));
      if (r.unidad) res.append(el('span', 'u', r.unidad));
    } else if (r.verifica === undefined) {
      // un resultado que es una expresión (una matriz, una función): se aclara en vez de dejar el símbolo solo
      res.append(el('span', 'u simbolico', 'resultado simbólico'));
    }
    if (r.verifica !== undefined) res.append(el('span', `est${r.verifica === true ? '' : r.verifica === 'revisar' ? ' revisar' : ' no'}`, textoDeEstado(r.verifica)));
    const s = el('span', 'sal-s', dibujar(r.simbolo, elecciones));
    s.dataset.sal = '';
    // el tipo de lo que sale (número, vector, matriz o texto): da la forma de sus puertos
    s.dataset.tipo = r.tipo ?? (r.valor === undefined ? tipoDeSimbolo(r.simbolo) : undefined) ?? tipoDeValor(r.valor, r.verifica !== undefined);
    sal.append(s);
  }
  tj.append(tit, ent, ec, res, sal);
  if (!d.entradas.length) tj.classList.add('sin-entradas');
  if (!d.resultado) tj.classList.add('sin-resultado');
  return tj;
}

/**
 * Acomoda el título una vez que la tarjeta está en la página (hace falta medir).
 * Si no entra, se reparte en más renglones (horizontal) o en más columnas del lomo (vertical), hasta
 * `--tit-max` (2 por defecto). Si con ese máximo tampoco entra (una tarjeta vertical muy baja, o una
 * palabra más larga que el lomo), la tarjeta crece lo justo: el título nunca se corta ni se sale de sus márgenes.
 */
export function acomodarTitulo(tj: HTMLElement): { lineas: number; desborda: boolean } {
  const span = tj.querySelector<HTMLElement>('.tit-texto');
  const tit = tj.querySelector<HTMLElement>('.tit');
  if (!span || !tit) return { lineas: 0, desborda: false };
  const texto = tj.dataset.titulo ?? '';
  const ps = palabras(texto);
  const vertical = tj.dataset.modo === 'v';
  // 1. sin título, el largo disponible lo fijan las otras piezas
  span.textContent = '';
  span.style.display = 'none';
  tit.style.minHeight = '';
  tit.style.minWidth = '';
  const est = getComputedStyle(tit);
  const relleno = vertical ? parseFloat(est.paddingTop) + parseFloat(est.paddingBottom) : parseFloat(est.paddingLeft) + parseFloat(est.paddingRight);
  // el código (si se ve) comparte la franja con el título
  const cod = tit.querySelector<HTMLElement>('.tit-cod');
  const bc = cod?.getBoundingClientRect();
  const lugarCodigo = bc && bc.width > 0 ? (vertical ? bc.height : bc.width) + parseFloat(est.columnGap || est.gap || '0') : 0;
  const disponible = (vertical ? tit.getBoundingClientRect().height : tit.getBoundingClientRect().width) - relleno - lugarCodigo;
  const maxLineas = Math.max(1, parseInt(getComputedStyle(tj).getPropertyValue('--tit-max'), 10) || 2);
  span.style.display = '';
  // 2. medir cada palabra con la misma letra del título
  const medidor = document.createElement('span');
  medidor.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;writing-mode:horizontal-tb';
  span.append(medidor);
  const ancho = (t: string) => {
    medidor.textContent = t;
    return medidor.getBoundingClientRect().width;
  };
  const anchos = ps.map(ancho);
  const espacio = ancho('a a') - ancho('aa');
  medidor.remove();
  // 3. repartir (si no se pudo medir, por ejemplo fuera de la página, queda en un renglón)
  // medible: la tarjeta está en la página. Si lo disponible da cero o menos (una tarjeta vertical más
  // baja que el código y los márgenes), igual se reparte: el título no entra y la tarjeta crece.
  const medible = tit.getClientRects().length > 0 && anchos.some((a) => a > 0);
  let r = medible ? repartir(anchos, espacio, Math.max(1, disponible)) : { lineas: [ps.map((_, i) => i)], largo: 0, desborda: false };
  let crece = false;
  if (medible && (r.desborda || r.lineas.length > maxLineas)) {
    const largo = largoMinimo(anchos, espacio, maxLineas);
    r = repartir(anchos, espacio, largo);
    // +1 px por redondeo de las medidas
    tit.style[vertical ? 'minHeight' : 'minWidth'] = `${Math.ceil(largo + relleno + lugarCodigo + 1)}px`;
    crece = true;
  }
  tj.classList.toggle('tit-agranda', crece);
  span.replaceChildren();
  r.lineas.forEach((l, i) => {
    if (i) span.append(document.createElement('br'));
    span.append(...conSimbolos(l.map((k) => ps[k]).join(' ')));
  });
  tj.dataset.lineasTitulo = String(r.lineas.length);
  return { lineas: r.lineas.length, desborda: r.desborda };
}

/**
 * Parte un texto en trozos y envuelve las letras griegas y los símbolos matemáticos en `.tit-sim`,
 * que no se pasa a mayúsculas: en R2 el título va en mayúsculas, y φ no puede volverse Φ.
 */
export function conSimbolos(texto: string): (string | HTMLElement)[] {
  const simbolo = /^[\u0370-\u03ff\u2100-\u214f\u{1d400}-\u{1d7ff}]+$/u;
  return texto.split(/([\u0370-\u03ff\u2100-\u214f\u{1d400}-\u{1d7ff}]+)/u).filter(Boolean).map((t) => {
    if (!simbolo.test(t)) return t;
    const e = document.createElement('span');
    e.className = 'tit-sim';
    e.textContent = t;
    return e;
  });
}

const SVG = 'http://www.w3.org/2000/svg';

/**
 * R4: ingletes desde cada esquina de la ventana de la ecuación hacia el arco de la esquina del marco.
 * Devuelve un SVG con las coordenadas relativas a `raiz` (que tiene que estar posicionada).
 */
export function dibujarJuntas(raiz: HTMLElement): SVGSVGElement {
  const capa = document.createElementNS(SVG, 'svg');
  capa.setAttribute('class', 'juntas');
  const R = raiz.getBoundingClientRect();
  const q = (e: Element) => {
    const b = e.getBoundingClientRect();
    return { l: b.left - R.left + raiz.scrollLeft, r: b.right - R.left + raiz.scrollLeft, t: b.top - R.top + raiz.scrollTop, b: b.bottom - R.top + raiz.scrollTop };
  };
  const radio = parseFloat(getComputedStyle(raiz).getPropertyValue('--t')) / 2 || 20;
  const rr = radio * (1 - Math.SQRT1_2) + 2.5;
  // tarjetas (ventana: la ecuación) y nodos de proceso de cálculo (ventana: los pasos)
  raiz.querySelectorAll<HTMLElement>('.tj, .prc-marco').forEach((tj) => {
    // las de un esquema anidado (un programa abierto por dentro) las dibuja ese esquema
    if (tj.closest('.esc') !== raiz.closest('.esc') && raiz.classList.contains('esc')) return;
    const ec = tj.querySelector('.ec, .prc-ven');
    // una tarjeta plegada no tiene ventana: sin juntas
    if (!ec || !(ec as HTMLElement).offsetWidth) return;
    const e = q(ec);
    const b = q(tj);
    const vertical = tj.classList.contains('tj') && tj.dataset.modo === 'v';
    const esquinas: [number, number, number, number][] = [[e.l, e.t, b.l, b.t], [e.r, e.t, b.r, b.t], [e.l, e.b, b.l, b.b], [e.r, e.b, b.r, b.b]];
    esquinas.forEach(([x1, y1, x2, y2], i) => {
      // en vertical la banda de la derecha es angosta: una diagonal ahí queda casi parada y se ve torcida
      if (vertical && i % 2) return;
      const l = document.createElementNS(SVG, 'line');
      l.setAttribute('class', 'junta');
      l.setAttribute('x1', String(x1));
      l.setAttribute('y1', String(y1));
      l.setAttribute('x2', String(x2 + (x1 > x2 ? rr : -rr)));
      l.setAttribute('y2', String(y2 + (y1 > y2 ? rr : -rr)));
      capa.append(l);
    });
  });
  return capa;
}
