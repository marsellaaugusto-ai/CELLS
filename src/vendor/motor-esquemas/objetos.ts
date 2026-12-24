/**
 * Objetos algebraicos y tarjetas especiales: piezas que quien usa el motor pone dentro de un dato (`DefDato.el`)
 * o de una tarjeta (`DefTarjeta.ecuacion`).
 *
 *  - Píldora de vector: el símbolo, «n = 7» y los valores como barras chicas (un rango o una columna como objeto).
 *  - Píldora de matriz: el símbolo, «[3×3]» y una grilla chica: con números hasta 6×6, y más grande como mapa de
 *    calor (un solo tono, sin rojo ni azul, que en estructuras son tracción y compresión).
 *  - Casos: las ramas de un SI con la que vale resaltada y cada condición con ✓ o ✗.
 *  - Control: una comparación que verifica o no, con «qué hacer si no verifica» (el chip `.me-estado` lo pinta
 *    `ponerEstado`).
 *  - Tabla: una búsqueda (BUSCARV, INDICE…) con la fila y la columna elegidas resaltadas.
 *
 * Cada pieza tiene su versión en texto HTML (pura, se prueba sin página) y la que arma el elemento.
 * Los textos que llegan como `string` son HTML ya armado por quien usa el motor (un símbolo con su color, por
 * ejemplo); los números se escriben con `formato` (por defecto, a la manera de la Argentina: 1.234,5).
 */

export type TipoValor = 'escalar' | 'vector' | 'matriz';

/** «[3×4]» para una matriz, «n = 7» para un vector (una fila o una columna) */
export function dimension(filas: number, columnas: number): string {
  return filas === 1 || columnas === 1 ? `n = ${filas * columnas}` : `[${filas}×${columnas}]`;
}

/** un número corto, con coma decimal y punto de miles */
export const formatoCorto = (x: number) =>
  !Number.isFinite(x) ? String(x) : Math.abs(x) >= 1e6 || (x !== 0 && Math.abs(x) < 1e-3) ? x.toExponential(2).replace('.', ',') : x.toLocaleString('es-AR', { maximumFractionDigits: 3 });

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** de 0 a 1 según el lugar de x entre el mínimo y el máximo (0,5 si son todos iguales) */
export function proporcion(x: number, min: number, max: number): number {
  return max > min ? Math.max(0, Math.min(1, (x - min) / (max - min))) : 0.5;
}

// ---- vector

export interface OpVector {
  /** el símbolo (HTML) */
  simbolo: string;
  valores: number[];
  formato?: (x: number) => string;
  /** cuántas barras se dibujan como mucho (si hay más, se toman parejas a lo largo) */
  barras?: number;
}

/** el HTML de una píldora de vector: símbolo, n y barras (con la línea del cero si hay negativos) */
export function htmlVector(o: OpVector): string {
  const f = o.formato ?? formatoCorto, n = o.valores.length, max = o.barras ?? 32;
  const tomados = n <= max ? o.valores : Array.from({ length: max }, (_, i) => o.valores[Math.round((i * (n - 1)) / (max - 1))]);
  const fin = tomados.filter(Number.isFinite);
  const lo = Math.min(0, ...fin), hi = Math.max(0, ...fin), W = 5, H = 22;
  const cero = H - proporcion(0, lo, hi) * H;
  const rects = tomados.map((x, i) => {
    if (!Number.isFinite(x)) return '';
    const y = H - proporcion(x, lo, hi) * H;
    return `<rect x="${i * W}" y="${Math.min(y, cero).toFixed(1)}" width="${W - 1}" height="${Math.max(0.8, Math.abs(cero - y)).toFixed(1)}"/>`;
  }).join('');
  const ayuda = o.valores.slice(0, 12).map(f).join('; ') + (n > 12 ? '; …' : '');
  return `<span class="me-obj me-vector" title="${esc(ayuda)}"><span class="me-obj-cab"><span class="me-obj-sim">${o.simbolo}</span><small class="me-dim">${dimension(n, 1)}</small></span>`
    + `<svg class="me-barras" width="${tomados.length * W}" height="${H}" viewBox="0 0 ${tomados.length * W} ${H}" aria-hidden="true">${rects}${lo < 0 ? `<line x1="0" x2="${tomados.length * W}" y1="${cero.toFixed(1)}" y2="${cero.toFixed(1)}"/>` : ''}</svg></span>`;
}

// ---- matriz

export interface OpMatriz {
  simbolo: string;
  /** fila por fila; null: una celda sin número */
  valores: (number | null)[][];
  formato?: (x: number) => string;
  /** hasta cuántas filas y columnas se escriben los números (si no, mapa de calor) */
  numerosHasta?: number;
  /** entradas marcadas: «i,j» (desde 1) → 'a' o 'b' (dos marcas, por ejemplo una fila y una columna) */
  marcas?: Map<string, 'a' | 'b' | 'yo'>;
}

/** la grilla de una matriz (sin el símbolo): números o mapa de calor */
export function htmlGrilla(o: Omit<OpMatriz, 'simbolo'>): string {
  const f = o.formato ?? formatoCorto, filas = o.valores.length, cols = Math.max(0, ...o.valores.map(r => r.length));
  const numeros = Math.max(filas, cols) <= (o.numerosHasta ?? 6);
  const todos = o.valores.flat().filter((x): x is number => x !== null && Number.isFinite(x));
  const lo = Math.min(...todos), hi = Math.max(...todos);
  const trs = o.valores.map((r, i) => `<tr>${Array.from({ length: cols }, (_, j) => {
    const x = r[j] ?? null, m = o.marcas?.get(`${i + 1},${j + 1}`);
    const cls = `me-g${m ? ` me-g-${m}` : ''}`;
    const tit = ` title="(${i + 1}, ${j + 1})${x === null ? '' : ` = ${esc(f(x))}`}"`;
    if (numeros) return `<td class="${cls}"${tit}>${x === null ? '' : esc(f(x))}</td>`;
    const t = x === null ? 0 : proporcion(x, lo, hi);
    return `<td class="${cls}"${tit} style="--t:${t.toFixed(3)}"></td>`;
  }).join('')}</tr>`).join('');
  return `<table class="me-grilla${numeros ? '' : ' me-calor'}"><tbody>${trs}</tbody></table>`;
}

/** el HTML de una píldora de matriz: símbolo, dimensión y grilla */
export function htmlMatriz(o: OpMatriz): string {
  const filas = o.valores.length, cols = Math.max(0, ...o.valores.map(r => r.length));
  return `<span class="me-obj me-matriz"><span class="me-obj-cab"><span class="me-obj-sim">${o.simbolo}</span><small class="me-dim">${dimension(filas, cols)}</small></span>${htmlGrilla(o)}</span>`;
}

// ---- casos

export interface Rama {
  /** el valor de la rama (HTML) */
  valor: string;
  /** la condición (HTML); vacía: «si no» */
  condicion?: string;
  /** la condición se cumple (✓), no (✗) o no se sabe (nada) */
  cumple?: boolean | null;
}

/**
 * el HTML de unos casos: la llave, una fila por rama (valor y condición) y la rama que vale resaltada: la primera
 * cuya condición se cumple, o la de «si no» si ninguna se cumple. `textoSiNo` es el texto de la rama sin condición.
 */
export function htmlCasos(ramas: Rama[], textoSiNo = 'si no'): string {
  const activa = (() => {
    const i = ramas.findIndex(r => r.condicion && r.cumple === true);
    if (i >= 0) return i;
    if (ramas.some(r => r.condicion && r.cumple === undefined)) return -1;
    return ramas.findIndex(r => !r.condicion);
  })();
  const filas = ramas.map((r, i) => {
    const marca = r.condicion && r.cumple !== undefined && r.cumple !== null ? `<span class="me-cumple${r.cumple ? '' : ' me-no'}" aria-label="${r.cumple ? 'se cumple' : 'no se cumple'}">${r.cumple ? '✓' : '✗'}</span>` : '';
    return `<span class="me-rama${i === activa ? ' me-activa' : ''}"><span class="me-rama-v">${r.valor}</span><span class="me-rama-c">${r.condicion ? `si ${r.condicion}` : esc(textoSiNo)}${marca}</span></span>`;
  }).join('');
  return `<span class="me-casos"><span class="me-llave" aria-hidden="true"></span><span class="me-ramas">${filas}</span></span>`;
}

// ---- control

export interface OpControl {
  /** la comparación (HTML): «f ≤ H/500» */
  expresion: string;
  cumple: boolean | null;
  /** qué hacer si no verifica */
  queHacer?: string;
  textos?: { si: string; no: string; nada: string };
}

/** el HTML de un control: la comparación, el chip de estado y, si no verifica, qué hacer */
export function htmlControl(o: OpControl): string {
  const t = o.textos ?? { si: 'verifica', no: 'no verifica', nada: '—' };
  const chip = `<span class="me-estado${o.cumple === false ? ' me-no' : o.cumple === null ? ' me-nada' : ''}">${esc(o.cumple === null ? t.nada : o.cumple ? t.si : t.no)}</span>`;
  const que = o.queHacer ? `<span class="me-que-hacer"${o.cumple === false ? '' : ' hidden'}>${esc(o.queHacer)}</span>` : '';
  return `<span class="me-control"><span class="me-control-ec">${o.expresion}</span>${chip}${que}</span>`;
}

// ---- tabla

export interface OpTabla {
  encabezados?: string[];
  filas: (string | number)[][];
  /** la fila y la columna elegidas (desde 0); null: ninguna */
  fila?: number | null;
  columna?: number | null;
  formato?: (x: number) => string;
  /** cuántas filas se muestran como mucho (alrededor de la elegida) */
  maxFilas?: number;
}

/** las filas que se muestran: todas, o una ventana alrededor de la elegida */
export function ventana(total: number, elegida: number | null | undefined, max: number): [number, number] {
  if (total <= max) return [0, total];
  const c = elegida ?? 0, desde = Math.max(0, Math.min(total - max, c - Math.floor(max / 2)));
  return [desde, desde + max];
}

/** el HTML de una tabla de búsqueda, con la fila y la columna elegidas resaltadas (y su cruce) */
export function htmlTabla(o: OpTabla): string {
  const f = o.formato ?? formatoCorto, [a, b] = ventana(o.filas.length, o.fila, o.maxFilas ?? 8);
  const celda = (x: string | number) => esc(typeof x === 'number' ? f(x) : x);
  const cab = o.encabezados ? `<thead><tr>${o.encabezados.map((h, j) => `<th${j === o.columna ? ' class="me-t-col"' : ''}>${esc(h)}</th>`).join('')}</tr></thead>` : '';
  const trs = o.filas.slice(a, b).map((r, k) => {
    const i = a + k, fi = i === o.fila;
    return `<tr${fi ? ' class="me-t-fila"' : ''}>${r.map((x, j) => `<td${j === o.columna ? ` class="me-t-col${fi ? ' me-t-cruce' : ''}"` : ''}>${celda(x)}</td>`).join('')}</tr>`;
  }).join('');
  const corte = b - a < o.filas.length ? `<caption>filas ${a + 1} a ${b} de ${o.filas.length}</caption>` : '';
  return `<table class="me-tabla">${corte}${cab}<tbody>${trs}</tbody></table>`;
}

// ---- los elementos

const elemento = (html: string): HTMLElement => {
  const e = document.createElement('span');
  e.innerHTML = html;
  return e.firstElementChild as HTMLElement;
};
export const pildoraVector = (o: OpVector) => elemento(htmlVector(o));
export const pildoraMatriz = (o: OpMatriz) => elemento(htmlMatriz(o));
export const casos = (ramas: Rama[], textoSiNo?: string) => elemento(htmlCasos(ramas, textoSiNo));
export const control = (o: OpControl) => elemento(htmlControl(o));
export const tabla = (o: OpTabla) => elemento(htmlTabla(o));
