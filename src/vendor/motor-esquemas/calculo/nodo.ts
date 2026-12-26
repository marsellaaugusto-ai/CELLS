// Nodo «Proceso de cálculo»: un widget más del esquema. Le llega por cable la salida de una tarjeta
// (q_v, f…) y muestra, paso a paso, cómo se obtiene ese resultado: fórmula, sustitución y un paso por
// nivel. El resultado final va del color de la variable de salida.
// Usa la misma anatomía (y las mismas clases de piel) que el gráfico: entrada, título, ventana y franja de abajo.

import type { Color, Nodo } from '../notacion/arbol';
import type { Elecciones } from '../notacion/convenciones';
import { escribirNumero, type FormatoNumero } from '../notacion/numeros';
import { dibujar } from '../notacion/render';
import { aNumero, type Proceso } from './pasos';

export interface DatosNodoProceso {
  /** id de la tarjeta cuyo resultado llega por cable */
  de: string;
  titulo: string;
  codigo: string;
  /** símbolo del resultado (el que llega al aro) */
  simbolo: Nodo;
  color: Color;
  unidad?: string;
  /** valor que muestra la tarjeta, para compararlo con el que sale del proceso */
  valorTarjeta?: number | string;
  proceso: Proceso;
}

function el(tag: string, clase = '', ...hijos: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  e.append(...hijos);
  return e;
}

/** Envuelve un nodo con el color de una variable (si no es la tinta). */
const pintar = (x: Nodo, c: Color): Nodo => (c === 'k' ? x : { t: 'color', c, n: x });

export function crearNodoProceso(d: DatosNodoProceso, elecciones: Elecciones, formato: FormatoNumero): HTMLElement {
  const raiz = el('div', 'grf prc incrustado');
  const marco = el('figure', 'grf-marco prc-marco');
  marco.tabIndex = 0;
  marco.setAttribute('aria-label', `Proceso de cálculo de ${d.titulo}`);
  if (d.color !== 'k') marco.style.setProperty('--c', `var(--g${d.color.slice(1)})`);

  // entrada: el resultado de la tarjeta, que llega por cable
  const entra = el('span', 'grf-fun prc-entra', dibujar(d.simbolo, elecciones));
  entra.dataset.in = d.de;
  const ent = el('div', 'grf-ent', el('div', 'grf-funs', entra));

  const tit = el('div', 'grf-tit', el('span', 'grf-tit-texto', 'Proceso de cálculo'), el('span', 'grf-cod', d.codigo));

  // ventana: una línea por paso; la última, el resultado, del color de la variable de salida
  const lineas = el('div', 'pasos-lineas');
  const p = d.proceso;
  p.lineas.forEach((l, k) => {
    const ultima = k === p.lineas.length - 1 && p.resultado !== null;
    const ec = el('div', 'pasos-ec', dibujar(ultima ? pintar(l, d.color) : l, elecciones));
    if (ultima && d.unidad) ec.append(el('span', 'u', d.unidad));
    if (ultima) ec.classList.add('pasos-final');
    lineas.append(el('div', 'pasos-izq', k === 0 && p.izquierda ? dibujar(p.izquierda, elecciones) : ''), el('div', 'pasos-ig', '='), ec);
  });
  const ven = el('div', 'grf-ven prc-ven', lineas);

  // abajo: si el proceso llega al valor de la tarjeta (o por qué no llega)
  const res = el('div', 'grf-res prc-res');
  const esperado = d.valorTarjeta !== undefined ? aNumero(d.valorTarjeta) : NaN;
  if (p.motivo) res.append(el('span', 'prc-nota', `La fórmula ${p.motivo}.`));
  else if (p.resultado !== null && Number.isFinite(esperado)) {
    const coincide = Math.abs(p.resultado - esperado) <= Math.max(1e-9, Math.abs(esperado) * 0.005);
    res.append(el('span', coincide ? 'prc-ok' : 'prc-nota', coincide ? `Coincide con ${d.codigo}` : `${d.codigo} muestra ${escribirNumero(esperado, formato)}: no coincide`));
  }
  marco.append(ent, tit, ven, res);
  raiz.append(marco);
  return raiz;
}
