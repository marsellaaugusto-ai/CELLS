import type { Workbook } from '../model/types';
import { sampleWorkbook } from '../model/sample';
import { heatPlate, hotDuct } from './heat';
import { carFlow, lidCavity } from './flow';
import { trussBridge } from './truss';
import { coffeeCooling } from './cooling';
import { numberTable } from './numbers';
import { linearAlgebra } from './linear';
import { functionCanvas } from './canvas';
import { complexNumbers } from './complex';
import { calculus } from './calculus';

// The examples offered in the Guía panel. Each opens as a new workbook of its own.
// They are kept small (a few hundred cells in a loop at most) so a modest computer runs them.

export interface Example {
  id: string;
  title: string;
  /** The subject, as a short tag. */
  subject: string;
  /** What it shows and what to try, in one or two sentences. */
  about: string;
  build(): Workbook;
}

export const EXAMPLES: Example[] = [
  {
    id: 'placa',
    title: 'Placa con calor',
    subject: 'Transferencia de calor',
    about: 'Ecuación de Laplace con diferencias finitas. Cambiá los bordes y mirá el mapa de temperaturas.',
    build: heatPlate,
  },
  {
    id: 'conducto',
    title: 'Conducto con caño caliente',
    subject: 'Transferencia de calor',
    about: 'Laplace con un obstáculo a temperatura fija. Movés el caño escribiendo en las celdas.',
    build: hotDuct,
  },
  {
    id: 'auto',
    title: 'Flujo de aire sobre un auto',
    subject: 'Mecánica de fluidos',
    about: 'Flujo potencial: la función de corriente ψ dibuja cómo el aire rodea el auto.',
    build: carFlow,
  },
  {
    id: 'cavidad',
    title: 'Cavidad con tapa móvil',
    subject: 'Mecánica de fluidos',
    about: 'Navier–Stokes en función de corriente y vorticidad: un remolino que cambia con Reynolds.',
    build: lidCavity,
  },
  {
    id: 'puente',
    title: 'Puente reticulado',
    subject: 'Estructuras',
    about: 'Método de rigidez (elementos finitos): K·u = F, desplazamientos y esfuerzos en cada barra.',
    build: trussBridge,
  },
  {
    id: 'cafe',
    title: 'Un café que se enfría',
    subject: 'Ecuaciones diferenciales',
    about: 'Método de Euler contra la solución exacta, con la derivada y la integral numéricas.',
    build: coffeeCooling,
  },
  {
    id: 'numeros',
    title: 'Teoría de números',
    subject: 'Aritmética',
    about: 'Paridad, primos, divisores, factorización, M.C.D y M.C.M del 1 al 60.',
    build: numberTable,
  },
  {
    id: 'matrices',
    title: 'Álgebra lineal',
    subject: 'Matrices',
    about: 'Rango, determinante, autovalores, polinomios característico y minimal, forma de Jordan y signatura de una matriz.',
    build: linearAlgebra,
  },
  {
    id: 'lienzo',
    title: 'Lienzo de funciones',
    subject: 'Cálculo y álgebra lineal',
    about: 'Una parábola con su recta tangente, la cónica de una matriz, dos vectores y una rosa polar, dibujados desde la hoja.',
    build: functionCanvas,
  },
  {
    id: 'complejos',
    title: 'Números complejos',
    subject: 'Álgebra',
    about: 'Suma, producto, módulo, argumento, forma polar y CCR en el plano de Argand, y las raíces n-ésimas como un polígono regular.',
    build: complexNumbers,
  },
  {
    id: 'calculo',
    title: 'Cálculo',
    subject: 'Cálculo',
    about: 'La secante que se vuelve tangente, sumas de Riemann, polinomios de Taylor, el método de Euler y un área en polares, con sus parámetros en la hoja.',
    build: calculus,
  },
  {
    id: 'inventario',
    title: 'Inventario',
    subject: 'Planilla básica',
    about: 'Una lista de precios: fórmulas copiadas, una suma y formato de moneda.',
    build: sampleWorkbook,
  },
];
