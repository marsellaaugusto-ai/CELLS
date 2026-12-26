// La tarjeta de cinco piezas: título, entradas, ecuación, resultado y salida.
// Los datos no van adentro: son píldoras afuera (ver escena.ts).

import { tipoDeSimbolo, tipoDeValor, type TipoValor } from './puertos';
import { arbolDeValor, esArreglo, esComplejo, esFraccion, fraccionCorta, numeroDeFraccion, partesDeComplejo, textoDeDimension, textoDeFraccion, type Complejo, type Fraccion, type Valor } from './valores';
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
  resultado?: { simbolo: Nodo; valor?: Valor; decimales?: number; unidad?: string; verifica?: Estado; tipo?: TipoValor;
    /** qué hacer si no verifica («aumentar la altura de la viga»): se muestra debajo cuando no verifica */
    queHacer?: string };
  /**
   * Faceta «tabla»: una búsqueda (BUSCARV, INDICE…) con su tabla debajo de la ecuación y la fila y la
   * columna elegidas resaltadas (y su cruce). Si la tabla es larga, se muestran las filas alrededor.
   */
  tabla?: TablaBusqueda;
  /** el cálculo desplegado: la fórmula con los números puestos (sin el «=»), que va debajo de la ecuación */
  desarrollo?: Nodo;
  /**
   * Faceta «alto»: la tarjeta es una condición de parada de su marco, que se mira antes de cada vuelta
   * (el nodo Alto de CELLS). Su ecuación es la condición; se resume en el «hasta …» del marco.
   */
  alto?: { tolerancia?: number | string };
  /**
   * Por tramos: la rama que vale, elegida por la app (0, 1, …; −1 es «si no», la última), para cuando el
   * esquema no la puede calcular. Se resalta y las otras quedan tenues.
   */
  rama?: number;
  /**
   * Tarjeta de bloque (Zona, Hoja o Libro de CELLS): en vez de una ecuación, un resumen; las entradas y
   * varias salidas, cada una con su id y su puerto.
   */
  /** el nivel: los de CELLS (zona, hoja, libro) llevan su nombre; cualquier otro (un nivel genérico de un documento) se muestra como viene */
  bloque?: { nivel: 'zona' | 'hoja' | 'libro' | (string & {}); resumen?: string; salidas?: { id: string; simbolo: Nodo; valor?: Valor; unidad?: string; decimales?: number }[] };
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

/** El valor de un dato o un resultado, escrito: un número, un texto, un complejo (la i en itálica) o una fracción (1/3). */
export function spanDeValor(valor: number | string | boolean | Complejo | Fraccion, fmt: FormatoNumero, decimales?: number): HTMLElement {
  // un sí o no (un interruptor, un control que llega de un documento): como lo escribe el núcleo
  if (typeof valor === 'boolean') return spanValor(valor ? 'sí' : 'no');
  if (esFraccion(valor)) {
    // (muy larga, va cortada con «…»: el número entero queda en el título, con su valor aproximado)
    const [entero, corto] = [textoDeFraccion(valor), fraccionCorta(valor)];
    const s = spanValor(corto);
    if (entero.includes('/') || corto !== entero) s.title = `${corto !== entero ? `${entero} ` : ''}≈ ${escribirNumero(Number(numeroDeFraccion(valor).toPrecision(8)), fmt)}`;
    return s;
  }
  if (!esComplejo(valor)) return spanValor(escribirNumero(valor, fmt, decimales));
  const { texto, conI } = partesDeComplejo(valor, (x) => escribirNumero(x, fmt, decimales));
  const s = spanValor(texto);
  s.classList.add('complejo');
  if (conI) s.append(el('i', 'v-i', 'i'));
  return s;
}

export interface TablaBusqueda {
  encabezados?: string[];
  filas: (string | number)[][];
  /** la fila y la columna elegidas (desde 0); sin ellas, nada resaltado */
  fila?: number | null;
  columna?: number | null;
  /** cuántas filas se muestran como mucho (por defecto, 6) */
  maxFilas?: number;
}

/** Las filas que se muestran de una tabla: todas, o una ventana alrededor de la elegida. */
export function ventanaDeFilas(total: number, elegida: number | null | undefined, maximo: number): [number, number] {
  if (total <= maximo) return [0, total];
  const centro = elegida ?? 0;
  const desde = Math.max(0, Math.min(total - maximo, centro - Math.floor(maximo / 2)));
  return [desde, desde + maximo];
}

/** La tabla de una búsqueda, con la fila, la columna y su cruce resaltados. */
export function dibujarTabla(t: TablaBusqueda, fmt: FormatoNumero): HTMLElement {
  const [a, b] = ventanaDeFilas(t.filas.length, t.fila, t.maxFilas ?? 6);
  const tabla = el('table', 'tj-tabla');
  if (b - a < t.filas.length) tabla.append(el('caption', '', `filas ${a + 1} a ${b} de ${t.filas.length}`));
  const celda = (x: string | number) => (typeof x === 'number' ? escribirNumero(x, fmt) : x);
  if (t.encabezados) {
    const tr = el('tr', '');
    t.encabezados.forEach((h, j) => tr.append(el('th', j === t.columna ? 'col' : '', h)));
    tabla.append(el('thead', '', tr));
  }
  const cuerpo = el('tbody', '');
  for (let i = a; i < b; i++) {
    const tr = el('tr', i === t.fila ? 'fila' : '');
    t.filas[i].forEach((x, j) => {
      const td = el('td', [j === t.columna ? 'col' : '', i === t.fila && j === t.columna ? 'cruce' : ''].filter(Boolean).join(' '), celda(x));
      if (typeof x === 'number') td.classList.add('num');
      tr.append(td);
    });
    cuerpo.append(tr);
  }
  tabla.append(cuerpo);
  if (t.fila !== undefined && t.fila !== null) tabla.setAttribute('aria-label', `Tabla de búsqueda: fila ${t.fila + 1}${t.columna !== undefined && t.columna !== null ? `, columna ${t.columna + 1}` : ''}`);
  return tabla;
}

export function formatoDe(e: Elecciones): FormatoNumero {
  return { decimal: (e.decimal ?? 'coma') === 'coma' ? ',' : '.', miles: (e.miles ?? 'fino') as FormatoNumero['miles'] };
}

export function crearTarjeta(d: DatosTarjeta, elecciones: Elecciones = {}): HTMLElement {
  const tj = el('div', 'tj');
  tj.dataset.n = d.id;
  tj.dataset.modo = d.modo ?? 'h';
  // una condición de alto lleva la marca en el texto del título (así se reparte y se mide con él)
  const titulo = d.alto ? `alto · ${d.titulo}` : d.titulo;
  tj.dataset.titulo = titulo;
  if (d.alto) tj.classList.add('alto');
  tj.tabIndex = 0;
  tj.setAttribute('aria-label', d.titulo);
  tj.style.setProperty('--c', `var(${COLOR_VAR[d.color]})`);

  const tit = el('div', 'tit', el('span', 'tit-texto', titulo));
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

  const ec = d.bloque ? el('div', 'ec bloque-resumen', el('p', '', d.bloque.resumen ?? '')) : el('div', 'ec', dibujar(d.ecuacion, elecciones));
  ec.dataset.pieza = 'ec';
  if (d.tabla) {
    ec.append(dibujarTabla(d.tabla, formatoDe(elecciones)));
    ec.classList.add('con-tabla');
  }
  if (d.bloque) {
    tj.classList.add('bloque', `bloque-${d.bloque.nivel}`);
    // en vertical, el nivel va al comienzo del resumen (en el lomo alargaría el título)
    const nivel = ({ zona: 'Zona', hoja: 'Hoja', libro: 'Libro' } as Record<string, string>)[d.bloque.nivel] ?? d.bloque.nivel;
    ec.dataset.nivel = nivel;
    tit.prepend(el('span', 'tit-nivel', nivel));
  }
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
      res.append(el('span', 'ig', '='), spanDeValor(r.valor, formatoDe(elecciones), r.decimales));
      if (r.unidad) res.append(el('span', 'u', r.unidad));
    } else if (r.verifica === undefined) {
      // un resultado que es una expresión (una matriz, una función): se aclara en vez de dejar el símbolo solo
      res.append(el('span', 'u simbolico', 'resultado simbólico'));
    }
    if (r.verifica !== undefined) res.append(el('span', `est${r.verifica === true ? '' : r.verifica === 'revisar' ? ' revisar' : ' no'}`, textoDeEstado(r.verifica)));
    // qué hacer si no verifica: debajo del resultado, solo cuando no verifica (o hay que revisar)
    if (r.queHacer && (r.verifica === false || r.verifica === 'revisar')) {
      res.append(el('span', 'que-hacer', r.queHacer));
      res.classList.add('con-que-hacer');
    }
    // (de una condición no sale un valor: su resultado solo dice si se cumple, y no tiene puerto)
    const s = el('span', 'sal-s', dibujar(d.alto ? fila() : r.simbolo, elecciones));
    if (!d.alto) s.dataset.sal = '';
    // el tipo de lo que sale (número, vector, matriz o texto): da la forma de sus puertos
    s.dataset.tipo = r.tipo ?? (r.valor === undefined ? tipoDeSimbolo(r.simbolo) : undefined) ?? tipoDeValor(r.valor, r.verifica !== undefined);
    sal.append(s);
  }
  // un bloque: cada salida con su valor (en el renglón del resultado) y su puerto (en la columna de salida)
  for (const x of d.bloque?.salidas ?? []) {
    const fila1 = el('span', 'res-bloque', el('span', 'res-s', dibujar(x.simbolo, elecciones)));
    if (x.valor !== undefined && !esArreglo(x.valor)) fila1.append(el('span', 'ig', '='), spanDeValor(x.valor, formatoDe(elecciones), x.decimales));
    else if (esArreglo(x.valor)) fila1.append(el('span', 'ig', '='), el('span', 'dim', textoDeDimension(x.valor)));
    if (x.unidad) fila1.append(el('span', 'u', x.unidad));
    res.append(fila1);
    const s = el('span', 'sal-s', dibujar(x.simbolo, elecciones));
    s.dataset.out = x.id;
    s.dataset.salBorde = 'nodo';
    s.dataset.tipo = tipoDeValor(x.valor);
    sal.append(s);
  }
  tj.append(tit, ent, ec, res, sal);
  if (!d.entradas.length) tj.classList.add('sin-entradas');
  if (!d.resultado && !d.bloque?.salidas?.length) tj.classList.add('sin-resultado');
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
    // +1 px por redondeo de las medidas. El mínimo se aplica adentro del relleno de la pieza (su caja de
    // contenido): el relleno no se suma acá, o quedaría dos veces
    tit.style[vertical ? 'minHeight' : 'minWidth'] = `${Math.ceil(largo + lugarCodigo + 1)}px`;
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
export function dibujarJuntas(raiz: HTMLElement, vista = 1): SVGSVGElement {
  const capa = document.createElementNS(SVG, 'svg');
  capa.setAttribute('class', 'juntas');
  const R = raiz.getBoundingClientRect();
  // lo medido en pantalla se pasa a píxeles propios de `raiz`: si un contenedor la achica (un CSS zoom
  // o un transform, como la app entera de CELLS al 80 %), la escala real es lo que mide sobre lo que ocupa
  // (`vista`: el zoom elegido de la escena, que la capa donde van las juntas ya aplica)
  const z = (raiz.offsetWidth ? R.width / raiz.offsetWidth : 1) * vista;
  const q = (e: Element) => {
    const b = e.getBoundingClientRect();
    return { l: (b.left - R.left) / z + raiz.scrollLeft / vista, r: (b.right - R.left) / z + raiz.scrollLeft / vista, t: (b.top - R.top) / z + raiz.scrollTop / vista, b: (b.bottom - R.top) / z + raiz.scrollTop / vista };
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
