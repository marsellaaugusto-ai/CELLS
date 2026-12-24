// Dibujo propio de las expresiones: el árbol de presentación se convierte en elementos HTML
// (cajas flexibles y grillas) y en SVG para lo que se estira: delimitadores, radicales, flechas,
// llaves y acentos anchos. No usa KaTeX, MathJax ni MathML.

import type { Delim, DirFlecha, Nodo } from './arbol';
import { expandir, type Elecciones } from './convenciones';

const SVG = 'http://www.w3.org/2000/svg';

function el(tag: string, clase: string, ...hijos: (Node | string | undefined)[]): HTMLElement {
  const e = document.createElement(tag);
  e.className = clase;
  for (const h of hijos) if (h !== undefined) e.append(h);
  return e;
}

/** Un SVG estirable: el trazo no se deforma (vector-effect) y su grosor sigue al tamaño de letra. */
function trazo(d: string, clase: string, vb = '0 0 10 100'): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', vb);
  s.setAttribute('preserveAspectRatio', 'none');
  s.setAttribute('class', clase);
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  p.setAttribute('vector-effect', 'non-scaling-stroke');
  s.append(p);
  return s;
}

const DELIMS: Record<Exclude<Delim, ''>, [string, string]> = {
  '(': ['M8 2 C1 30 1 70 8 98', 'par'],
  ')': ['M2 2 C9 30 9 70 2 98', 'par'],
  '[': ['M8 1 L3 1 L3 99 L8 99', 'cor'],
  ']': ['M2 1 L7 1 L7 99 L2 99', 'cor'],
  '{': ['M9 1 C5 1 5 6 5 16 L5 40 C5 47 4 50 1 50 C4 50 5 53 5 60 L5 84 C5 94 5 99 9 99', 'lla'],
  '}': ['M1 1 C5 1 5 6 5 16 L5 40 C5 47 6 50 9 50 C6 50 5 53 5 60 L5 84 C5 94 5 99 1 99', 'lla'],
  '|': ['M5 0 L5 100', 'bar'],
  '‖': ['M3 0 L3 100 M7 0 L7 100', 'dbar'],
  '⟨': ['M8 1 L2 50 L8 99', 'ang'],
  '⟩': ['M2 1 L8 50 L2 99', 'ang'],
  '⌊': ['M3 0 L3 99 L9 99', 'cor'],
  '⌋': ['M7 0 L7 99 L1 99', 'cor'],
  '⌈': ['M9 1 L3 1 L3 100', 'cor'],
  '⌉': ['M1 1 L7 1 L7 100', 'cor'],
  '⟦': ['M9 1 L2 1 L2 99 L9 99 M5 1 L5 99', 'dcor'],
  '⟧': ['M1 1 L8 1 L8 99 L1 99 M5 1 L5 99', 'dcor'],
  ']r': ['M2 1 L7 1 L7 99 L2 99', 'cor'],
  '[r': ['M8 1 L3 1 L3 99 L8 99', 'cor'],
};

/** Caja que se estira con su vecino y lleva adentro un SVG que la ocupa entera. */
function estirable(d: string, clase: string, vb = '0 0 10 100'): HTMLElement {
  const caja = el('span', clase);
  caja.append(trazo(d, 'm-trazo', vb));
  return caja;
}

function delimitador(d: Delim): HTMLElement | undefined {
  if (!d) return undefined;
  const [path, tipo] = DELIMS[d];
  const caja = estirable(path, `m-d m-d-${tipo}`);
  caja.dataset.d = d;
  return caja;
}

/** Punta de flecha de tamaño fijo; el asta es una caja que se estira. */
function punta(tipo: 'flecha' | 'arpon' | 'doble'): SVGSVGElement {
  const d = tipo === 'arpon' ? 'M2 1 L9 5 L0 5' : tipo === 'doble' ? 'M2 0 L9 5 L2 10' : 'M2 1 L9 5 L2 9';
  return trazo(d, 'm-punta', '0 0 10 10');
}

function flechaHorizontal(dir: DirFlecha): HTMLElement {
  const f = el('span', `m-fh m-fh-${dir}`);
  if (dir === 'izq' || dir === 'bi' || dir === 'doblebi') {
    const p = punta(dir === 'doblebi' ? 'doble' : 'flecha');
    p.classList.add('m-izq');
    f.append(p);
  }
  if (dir === 'mapsto') f.append(el('span', 'm-tope'));
  if (dir === 'incl') f.append(trazo('M7 1 C1.5 1 1.5 5 7 5 L10 5', 'm-gancho', '0 0 10 10'));
  f.append(el('span', dir === 'dobleder' || dir === 'doblebi' ? 'm-asta m-asta-doble' : 'm-asta'));
  if (dir !== 'izq') f.append(punta(dir === 'dobleder' || dir === 'doblebi' ? 'doble' : 'flecha'));
  if (dir === 'sobre') f.append(punta('flecha'));
  return f;
}

function flechaVertical(dir: 'abajo' | 'arriba'): HTMLElement {
  const f = el('span', `m-fv m-fv-${dir}`);
  const p = punta('flecha');
  if (dir === 'arriba') {
    p.classList.add('m-arr');
    f.append(p, el('span', 'm-asta-v'));
  } else {
    p.classList.add('m-aba');
    f.append(el('span', 'm-asta-v'), p);
  }
  return f;
}

const chica = (x: Node | undefined, clase = 'm-chica') => (x ? el('span', clase, x) : undefined);

function conColor(e: HTMLElement, c?: string): HTMLElement {
  if (c && c !== 'k') e.classList.add(c);
  return e;
}

/** Los acentos que van sobre la letra sola (los índices quedan afuera). */
const SOBRE_LA_LETRA = new Set(['vec', 'arpon', 'sombrero', 'virgulilla', 'barra', 'punto', 'dospuntos', 'trespuntos']);
/** Letras itálicas del bloque matemático de Unicode (latinas y griegas, comunes y negritas). */
const ITALICA = /^[\u{1D434}-\u{1D49B}\u{1D6E2}-\u{1D755}]$/u;

/**
 * El color de la variable de un nodo: el de la letra (con su índice, si lo tiene) o el de un nodo de
 * color; si mezcla colores o no tiene, ninguno. Sirve para que el acento que dice qué tipo de variable es
 * (la flecha de un vector, el sombrero de un versor) vaya del mismo color: es parte de su nombre.
 */
function colorDeVariable(x: Nodo): string | undefined {
  switch (x.t) {
    case 'letra':
    case 'etq':
    case 'num':
      return x.c;
    case 'ind':
      return colorDeVariable(x.base);
    case 'color':
      return x.c;
    case 'acento':
      return colorDeVariable(x.base);
    case 'fila': {
      const cs = new Set(x.h.map(colorDeVariable));
      return cs.size === 1 ? [...cs][0] : undefined;
    }
    default:
      return undefined;
  }
}

/** Convierte un nodo de presentación (ya expandido) en DOM. */
export function dibujarNodo(x: Nodo): HTMLElement {
  switch (x.t) {
    case 'num': return conColor(el('span', 'm-n', String(x.v)), x.c);
    case 'letra': return conColor(el('span', 'm-l', x.s), x.c);
    case 'etq': return conColor(el('span', 'm-etq', x.s), x.c);
    case 'fn': return el('span', 'm-fn', x.s);
    case 'op': return el('span', 'm-op', x.s === '-' ? '−' : x.s);
    case 'rel': return el('span', 'm-rel', x.s);
    case 'sim': return el('span', x.s === ',' || x.s === ';' ? 'm-sim m-coma' : 'm-sim', x.s);
    case 'txt': return el('span', 'm-txt', x.s);
    case 'esp': {
      const e = el('span', 'm-esp');
      e.style.width = `${x.em}em`;
      return e;
    }
    case 'fila': {
      const e = el('span', 'm-fila');
      let previo: Nodo | undefined;
      for (const h of x.h) {
        const d = dibujarNodo(h);
        // un operador al principio, o después de otro operador o relación, es unario: va pegado
        if (h.t === 'op' && (!previo || previo.t === 'op' || previo.t === 'rel' || (previo.t === 'sim' && [',', ';', ':', '(', '['].includes(previo.s)))) d.classList.add('m-unario');
        e.append(d);
        if (h.t !== 'esp') previo = h;
      }
      return e;
    }
    case 'ind': {
      if (!x.sub && !x.presub && !x.presup && x.sup && x.sup.t === 'sim' && /^[′″‴]+$/.test(x.sup.s)) {
        return el('span', 'm-ind', el('span', 'm-base', dibujarNodo(x.base)), el('span', 'm-prima', x.sup.s));
      }
      const e = el('span', 'm-ind');
      if (x.presub || x.presup) e.append(el('span', 'm-scr m-pre', el('span', 'm-sup', x.presup ? dibujarNodo(x.presup) : ''), el('span', 'm-sub', x.presub ? dibujarNodo(x.presub) : '')));
      e.append(el('span', 'm-base', dibujarNodo(x.base)));
      if (x.sub || x.sup) {
        e.append(el('span', `m-scr${x.sup ? ' con-sup' : ''}${x.sub ? ' con-sub' : ''}`, el('span', 'm-sup', x.sup ? dibujarNodo(x.sup) : ''), el('span', 'm-sub', x.sub ? dibujarNodo(x.sub) : '')));
      }
      return e;
    }
    case 'frac':
      return el('span', `m-frac${x.forma === 'binom' ? ' m-binom' : ''}`, el('span', 'm-fn-num', dibujarNodo(x.num)), el('span', 'm-fbarra'), el('span', 'm-fn-den', dibujarNodo(x.den)));
    case 'raiz': {
      const e = el('span', 'm-raiz');
      if (x.indice) e.append(el('span', 'm-indice', dibujarNodo(x.indice)));
      e.append(estirable('M0 62 L2.5 54 L5.5 99 L9.4 1 L10 1', 'm-radical'), el('span', 'm-radicando', dibujarNodo(x.rad)));
      return e;
    }
    case 'delim': {
      const e = el('span', 'm-delim');
      const a = delimitador(x.a);
      const c = delimitador(x.c);
      if (a) e.append(a);
      e.append(el('span', 'm-cuerpo', dibujarNodo(x.cuerpo)));
      if (c) e.append(c);
      return e;
    }
    case 'grande': {
      const integral = /[∫∬∭∮∯]/.test(x.s);
      const signo = el('span', integral ? 'm-gop m-integral' : 'm-gop', x.s);
      if ((x.limites ?? (integral ? 'costado' : 'debajo')) === 'costado') {
        return el('span', 'm-grande m-costado', signo, el('span', 'm-scr m-scr-int', el('span', 'm-sup', x.arriba ? dibujarNodo(x.arriba) : ''), el('span', 'm-sub', x.abajo ? dibujarNodo(x.abajo) : '')));
      }
      return el('span', 'm-grande m-debajo', chica(x.arriba ? dibujarNodo(x.arriba) : undefined, 'm-lim m-lim-arr') ?? el('span', 'm-lim'), signo, chica(x.abajo ? dibujarNodo(x.abajo) : undefined, 'm-lim m-lim-aba') ?? el('span', 'm-lim'));
    }
    case 'matriz': {
      const cols = Math.max(...x.filas.map((f) => f.length));
      const e = el('span', `m-mat${x.chica ? ' m-mat-chica' : ''}`);
      e.style.gridTemplateColumns = `repeat(${cols}, auto)`;
      e.dataset.filas = String(x.filas.length);
      e.dataset.columnas = String(cols);
      x.filas.forEach((f) => {
        for (let j = 0; j < cols; j++) {
          const celda = el('span', `m-celda m-al-${x.alin ?? 'c'}${x.separador === j ? ' m-sep' : ''}`);
          if (f[j]) celda.append(dibujarNodo(f[j]));
          e.append(celda);
        }
      });
      return e;
    }
    case 'casos': {
      const g = el('span', 'm-casos');
      for (const [a, b] of x.filas) g.append(el('span', 'm-celda m-al-l', dibujarNodo(a)), el('span', 'm-celda m-al-l m-cond', b ? dibujarNodo(b) : ''));
      return el('span', 'm-delim', delimitador('{')!, el('span', 'm-cuerpo', g));
    }
    case 'acento': {
      // un acento sobre una letra con índices va sobre la letra, no sobre los índices (F⃗_f, no F_f con
      // la flecha encima de los dos): el índice queda afuera, como en los libros
      if (SOBRE_LA_LETRA.has(x.a) && x.base.t === 'ind') return dibujarNodo({ ...x.base, base: { ...x, base: x.base.base } });
      const base = dibujarNodo(x.base);
      const e = el('span', `m-acento m-ac-${x.a}`);
      if (x.a === 'subrayado') {
        e.append(base, el('span', 'm-subr'));
        return e;
      }
      if (x.a === 'llave-abajo') {
        e.append(base, estirable('M0 1 C0 6 3 5 25 5 C45 5 48 6 50 9 C52 6 55 5 75 5 C97 5 100 6 100 1', 'm-llave-h', '0 0 100 10'), chica(x.etiqueta ? dibujarNodo(x.etiqueta) : undefined) ?? '');
        return e;
      }
      let marca: Node;
      switch (x.a) {
        case 'vec': marca = flechaHorizontal('der'); break;
        case 'arpon': {
          const f = el('span', 'm-fh m-fh-arpon', el('span', 'm-asta'), punta('arpon'));
          marca = f;
          break;
        }
        case 'sombrero': marca = estirable('M2 9 L50 1 L98 9', 'm-sombrero', '0 0 100 10'); break;
        case 'virgulilla': marca = estirable('M2 7 C25 0 35 0 50 5 C65 10 75 10 98 3', 'm-sombrero', '0 0 100 10'); break;
        case 'barra': marca = el('span', 'm-barra-ac'); break;
        case 'punto': marca = el('span', 'm-puntos', '˙'); break;
        case 'dospuntos': marca = el('span', 'm-puntos', '¨'); break;
        case 'trespuntos': marca = el('span', 'm-puntos', '⋯'); break;
        case 'llave-arriba': {
          const ll = estirable('M0 9 C0 4 3 5 25 5 C45 5 48 4 50 1 C52 4 55 5 75 5 C97 5 100 4 100 9', 'm-llave-h', '0 0 100 10');
          e.append(chica(x.etiqueta ? dibujarNodo(x.etiqueta) : undefined) ?? '', ll, base);
          return e;
        }
        default: marca = el('span', '');
      }
      // sobre una letra itálica, la marca se corre con la inclinación: así queda centrada con lo que se ve
      if (x.base.t === 'letra' && ITALICA.test(x.base.s)) e.classList.add('m-sesgo');
      e.append(conColor(el('span', 'm-marca', marca), colorDeVariable(x.base)), base);
      return e;
    }
    case 'apilar':
      return el('span', 'm-apilar', chica(x.arriba ? dibujarNodo(x.arriba) : undefined) ?? el('span', 'm-chica'), el('span', 'm-centro', dibujarNodo(x.centro)), chica(x.abajo ? dibujarNodo(x.abajo) : undefined) ?? el('span', 'm-chica'));
    case 'flecha': {
      if (x.dir === 'abajo' || x.dir === 'arriba') {
        return el('span', 'm-flecha m-vertical', chica(x.arriba ? dibujarNodo(x.arriba) : undefined, 'm-chica m-lado') ?? el('span', 'm-lado'), flechaVertical(x.dir), chica(x.abajo ? dibujarNodo(x.abajo) : undefined, 'm-chica m-lado') ?? el('span', 'm-lado'));
      }
      if (x.dir === 'NE' || x.dir === 'SE') {
        const d = x.dir === 'NE' ? 'M1 9 L9 1 M4 1 L9 1 L9 6' : 'M1 1 L9 9 M4 9 L9 9 L9 4';
        return el('span', 'm-flecha m-diag', trazo(d, 'm-diagonal', '0 0 10 10'));
      }
      const f = flechaHorizontal(x.dir);
      if (x.dir === 'iso') f.append(el('span', 'm-iso-marca', '∼'));
      // con rótulo de un solo lado, el otro lleva una copia invisible: así el asta queda a la altura del eje,
      // como las flechas sin rótulo, y no se hunde
      const lado = (y?: Nodo, otro?: Nodo) => chica(y ? dibujarNodo(y) : undefined) ?? (otro ? chica(dibujarNodo(otro), 'm-chica m-fantasma') : el('span', 'm-chica'));
      return el('span', 'm-flecha m-horizontal', lado(x.arriba, x.abajo), f, lado(x.abajo, x.arriba));
    }
    case 'diagrama': {
      const cols = Math.max(...x.celdas.map((f) => f.length));
      const g = el('span', 'm-diagrama');
      g.style.gridTemplateColumns = `repeat(${cols}, auto)`;
      for (const f of x.celdas) for (let j = 0; j < cols; j++) {
        const c = f[j];
        g.append(el('span', `m-celda${c && c.t === 'flecha' ? ' m-celda-flecha' : ''}`, c ? dibujarNodo(c) : ''));
      }
      return g;
    }
    case 'color': return conColor(el('span', 'm-color', dibujarNodo(x.n)), x.c);
    case 'sem': return el('span', 'm-txt', `¿${x.k}?`);
  }
}

/** Dibuja una expresión con las convenciones elegidas. Devuelve la caja raíz (.mt). */
export function dibujar(x: Nodo, elecciones: Elecciones = {}): HTMLElement {
  const e = el('span', 'mt', dibujarNodo(expandir(x, elecciones)));
  e.setAttribute('role', 'math');
  return e;
}
