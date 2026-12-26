// Los puertos: el punto (sale, lleno) y la aureola (llega, hueca) de cada cable. Su forma dice dos cosas:
// · el tipo de lo que pasa por el cable (el del nodo de donde sale): número, vector, matriz o texto;
// · la piel a la que pertenece, con la misma lógica que el resto de su dibujo.
//
//            número     vector       matriz         texto            complejo: hexágono partido (R2),
//                                                                    círculo partido (R3, R4)
//            número     vector       matriz         texto
//   R2       ◆ rombo    ⬥ rombo      ⊞ cuadrado     ▷ triángulo       (plano técnico: líneas, sin curvas)
//                       alargado     con grilla
//   R3       ● círculo  ⬬ píldora    ▢ cuadrado     ◉ aro con         (curvas suaves)
//                                    redondeado     centro
//   R4       ● círculo  ⬬ píldora    ⯃ octógono     ⬠ etiqueta        (todo con contorno de tinta, como
//            con tinta  con tinta    (esquinas      con tinta          las tarjetas; el octógono repite
//                                    al sesgo)                         sus esquinas al sesgo)
//
// Las formas alargadas (vector, texto) van a lo largo del cable: acostadas en un borde izquierdo o
// derecho, paradas en uno de arriba o de abajo, según el borde de la tarjeta donde está el puerto (no
// según el modo del esquema). Todas son simétricas respecto de su caja: el centro de la caja es el punto
// exacto del borde, que es lo que mide la revisión.

import type { Nodo } from '../notacion/arbol';
import type { Valor } from './valores';
import { esArreglo, esComplejo, esMatriz } from './valores';

export type TipoValor = 'numero' | 'vector' | 'matriz' | 'texto' | 'complejo';
export type PielDePuerto = 'r2' | 'r3' | 'r4';

/** El tipo de un valor: un arreglo es vector o matriz; una palabra («verifica») es texto. */
export function tipoDeValor(v: Valor | undefined, soloEstado = false): TipoValor {
  if (esArreglo(v)) return esMatriz(v) ? 'matriz' : 'vector';
  if (esComplejo(v)) return 'complejo';
  if (typeof v === 'string' && !/^[-+−]?\d/.test(v.trim())) return 'texto';
  if (v === undefined && soloEstado) return 'texto';
  return 'numero';
}

/** El tipo que dice la notación de un símbolo: una flecha o negrita de vector, o la de matriz. */
export function tipoDeSimbolo(s: Nodo | undefined): TipoValor | undefined {
  if (s && typeof s === 'object' && 't' in s && s.t === 'sem') {
    if (s.k === 'vector') return 'vector';
    if (s.k === 'matsim') return 'matriz';
  }
  return undefined;
}

export interface FormaDePuerto {
  /** el contorno, con el color de la variable (lleno si sale, con el fondo del lienzo si llega) */
  d: string;
  /** trazos de adentro (la grilla de la matriz, el centro del texto): del color del fondo si sale */
  detalle?: string;
  /** R4: el contorno de tinta va detrás, un poco más grueso */
  tinta?: boolean;
}

const f = (v: number) => String(Math.round(v * 100) / 100);

/**
 * La forma de un puerto en (x, y), con el cable que avanza en la dirección (dx, dy): u va a lo largo del
 * cable y v de costado. Devuelve caminos SVG ya ubicados.
 */
export function formaDePuerto(piel: PielDePuerto, tipo: TipoValor, x: number, y: number, dx: number, dy: number): FormaDePuerto {
  const P = (u: number, v: number) => `${f(x + u * dx - v * dy)},${f(y + u * dy + v * dx)}`;
  const poligono = (pts: [number, number][]) => `M${pts.map(([u, v]) => P(u, v)).join(' L')} Z`;
  // una píldora o un rectángulo redondeado: medio largo a, medio ancho b, radio r
  const redondeado = (a: number, b: number, r: number) =>
    `M${P(-a + r, -b)} L${P(a - r, -b)} A${r},${r} 0 0 1 ${P(a, -b + r)} L${P(a, b - r)} A${r},${r} 0 0 1 ${P(a - r, b)} L${P(-a + r, b)} A${r},${r} 0 0 1 ${P(-a, b - r)} L${P(-a, -b + r)} A${r},${r} 0 0 1 ${P(-a + r, -b)} Z`;
  const circulo = (r: number) => `M${P(-r, 0)} A${r},${r} 0 1 1 ${P(r, 0)} A${r},${r} 0 1 1 ${P(-r, 0)} Z`;
  // el sentido de los arcos depende de hacia dónde gira (u, v): con dx, dy de un borde siempre es el mismo
  if (piel === 'r2') {
    if (tipo === 'numero') return { d: poligono([[-6.6, 0], [0, -6.6], [6.6, 0], [0, 6.6]]) };
    if (tipo === 'vector') return { d: poligono([[-9.5, 0], [0, -5], [9.5, 0], [0, 5]]) };
    if (tipo === 'matriz') return { d: poligono([[-5.5, -5.5], [5.5, -5.5], [5.5, 5.5], [-5.5, 5.5]]), detalle: `M${P(0, -5.5)} L${P(0, 5.5)} M${P(-5.5, 0)} L${P(5.5, 0)}` };
    // complejo: un hexágono (dos partes, real e imaginaria, en un solo valor)
    if (tipo === 'complejo') return { d: poligono([[-6.5, 0], [-3.25, -5.6], [3.25, -5.6], [6.5, 0], [3.25, 5.6], [-3.25, 5.6]]), detalle: `M${P(0, -5.6)} L${P(0, 5.6)}` };
    return { d: poligono([[-6, -6.5], [6, 0], [-6, 6.5]]) };
  }
  const tinta = piel === 'r4';
  if (tipo === 'numero') return { d: circulo(5), tinta };
  // complejo: un círculo partido por una raya a lo largo del cable (la parte real y la imaginaria)
  if (tipo === 'complejo') return { d: circulo(5.6), detalle: `M${P(-5.6, 0)} L${P(5.6, 0)}`, tinta };
  if (tipo === 'vector') return { d: redondeado(8.5, 4.5, 4.5), tinta };
  if (tipo === 'matriz') {
    if (tinta) {
      const [a, c] = [5.5, 2.6];
      return { d: poligono([[-a + c, -a], [a - c, -a], [a, -a + c], [a, a - c], [a - c, a], [-a + c, a], [-a, a - c], [-a, -a + c]]), tinta };
    }
    return { d: redondeado(5.5, 5.5, 3) };
  }
  if (tinta) return { d: poligono([[-6.5, -5], [1.5, -5], [6.5, 0], [1.5, 5], [-6.5, 5]]), tinta };
  return { d: circulo(5.6), detalle: circulo(1.9) };
}
