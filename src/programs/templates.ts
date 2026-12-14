import { newId } from '../model/types';
import { freeName } from './names';
import type { Program, ProgramNode, Wire } from './types';

// Programs to start from (Programas → Nuevo). Each one shows something: Collatz a Por tramos
// inside an Iterar frame, Herón convergence, z²+c complex numbers and escape, Fibonacci two
// states at once, and the Collatz table a frame inside another.

export interface ProgramTemplate {
  id: string;
  title: string;
  about: string;
  /** The name it takes, or a free one like it. */
  name: string;
  build(): Omit<Program, 'id' | 'name'>;
}

/** Builds nodes and wires with short local names, then gives them real ids. */
function graph(nodes: (ProgramNode & { key?: string })[], wires: [string, string, string, string][]): Omit<Program, 'id' | 'name'> {
  const ids = new Map<string, string>();
  for (const n of nodes) ids.set(n.id, newId());
  const real = nodes.map((n) => ({ ...n, id: ids.get(n.id)!, ...(n.parent ? { parent: ids.get(n.parent)! } : {}) }) as ProgramNode);
  const w: Wire[] = wires.map(([a, ap, b, bp]) => ({ id: newId(), from: { node: ids.get(a)!, port: ap }, to: { node: ids.get(b)!, port: bp } }));
  return { nodes: real, wires: w };
}

export const PROGRAM_TEMPLATES: ProgramTemplate[] = [
  {
    id: 'blank',
    title: 'En blanco',
    about: 'Una entrada, una fórmula y una salida, para empezar de cero.',
    name: 'MI.PROGRAMA',
    build: () =>
      graph(
        [
          { id: 'x', kind: 'input', name: 'x', sample: '3', x: 40, y: 60 },
          { id: 'f', kind: 'formula', formula: 'x^2+1', x: 280, y: 60 },
          { id: 'o', kind: 'output', name: 'resultado', x: 570, y: 60 },
        ],
        [
          ['x', 'out', 'f', 'x'],
          ['f', 'out', 'o', 'in'],
        ],
      ),
  },
  {
    id: 'collatz',
    title: 'Collatz',
    about: 'Si n es divisible por b (2), n/b; si no, a·n + c (3n+1); hasta que el Alto ve n = 1. Los datos a, b y c son fichas: cambialos o agregá pasos. Da el historial, los pasos y por qué paró.',
    name: 'COLLATZ',
    build: () =>
      graph(
        [
          { id: 'n0', kind: 'input', name: 'n0', sample: '7', x: 30, y: 131 },
          { id: 'a', kind: 'value', formula: '3', label: 'multiplicador', x: 30, y: 330 },
          { id: 'b', kind: 'value', formula: '2', label: 'divisor', x: 30, y: 390 },
          { id: 'c', kind: 'value', formula: '1', label: 'sumando', x: 30, y: 450 },
          { id: 'it', kind: 'iterate', states: ['n'], stop: '', tol: null, max: 1000, x: 300, y: 40, w: 740, h: 520, label: 'Collatz' },
          { id: 'q', kind: 'formula', parent: 'it', formula: 'RESIDUO(n;b)=0', label: 'condición', x: 350, y: 230 },
          { id: 'paso', kind: 'cases', parent: 'it', cases: [{ when: 'condición', then: 'n/b' }], otherwise: 'a*n+c', label: 'paso', x: 660, y: 230 },
          { id: 'alto', kind: 'stop', parent: 'it', formula: 'n=1', label: 'alto', x: 350, y: 410 },
          { id: 'h', kind: 'output', name: 'historial', x: 1110, y: 176 },
          { id: 'p', kind: 'output', name: 'pasos', x: 1110, y: 236 },
          { id: 'o', kind: 'output', name: 'motivo', x: 1110, y: 296 },
        ],
        [
          ['n0', 'out', 'it', 'in:n'],
          ['it', 'cur:n', 'q', 'n'],
          ['it', 'cur:n', 'paso', 'n'],
          ['it', 'cur:n', 'alto', 'n'],
          ['b', 'out', 'q', 'b'],
          ['b', 'out', 'paso', 'b'],
          ['a', 'out', 'paso', 'a'],
          ['c', 'out', 'paso', 'c'],
          ['q', 'out', 'paso', 'condición'],
          ['paso', 'out', 'it', 'next:n'],
          ['it', 'hist:n', 'h', 'in'],
          ['it', 'pasos', 'p', 'in'],
          ['it', 'motivo', 'o', 'in'],
        ],
      ),
  },
  {
    id: 'collatz-gauss',
    title: 'Collatz con complejos',
    about: 'n = a + bi: si a + b es par, n se divide por 1+i; si no, n + 1; hasta que el Alto ve |n| ≤ 1. Separa la parte real y la imaginaria en nodos propios.',
    name: 'COLLATZ.COMPLEJO',
    build: () =>
      graph(
        [
          { id: 'n0', kind: 'input', name: 'n0', sample: '7+4i', x: 30, y: 131 },
          { id: 'it', kind: 'iterate', states: ['n'], stop: '', tol: null, max: 500, x: 300, y: 40, w: 1000, h: 660, label: 'n = a + bi' },
          { id: 'a', kind: 'formula', parent: 'it', formula: 'IM.REAL(n)', label: 'parte real', x: 350, y: 230 },
          { id: 'b', kind: 'formula', parent: 'it', formula: 'IMAGINARIO(n)', label: 'parte imaginaria', x: 350, y: 380 },
          { id: 'q', kind: 'formula', parent: 'it', formula: 'ES.PAR(a+b)', label: 'par', x: 650, y: 200 },
          { id: 'h', kind: 'formula', parent: 'it', formula: 'COMPLEJO((a+b)/2;(b-a)/2)', label: 'dividido', x: 650, y: 350 },
          { id: 'u', kind: 'formula', parent: 'it', formula: 'IM.SUMA(n;1)', label: 'siguiente', x: 650, y: 500 },
          { id: 'c', kind: 'cases', parent: 'it', cases: [{ when: 'par', then: 'dividido' }], otherwise: 'siguiente', label: 'paso', x: 940, y: 260 },
          { id: 'alto', kind: 'stop', parent: 'it', formula: 'IM.ABS(n)<=1', label: 'alto', x: 350, y: 550 },
          { id: 'ho', kind: 'output', name: 'historial', x: 1370, y: 176 },
          { id: 'p', kind: 'output', name: 'pasos', x: 1370, y: 236 },
          { id: 'o', kind: 'output', name: 'motivo', x: 1370, y: 296 },
        ],
        [
          ['n0', 'out', 'it', 'in:n'],
          ['it', 'cur:n', 'a', 'n'],
          ['it', 'cur:n', 'b', 'n'],
          ['it', 'cur:n', 'u', 'n'],
          ['it', 'cur:n', 'alto', 'n'],
          ['a', 'out', 'q', 'a'],
          ['b', 'out', 'q', 'b'],
          ['a', 'out', 'h', 'a'],
          ['b', 'out', 'h', 'b'],
          ['q', 'out', 'c', 'par'],
          ['h', 'out', 'c', 'dividido'],
          ['u', 'out', 'c', 'siguiente'],
          ['c', 'out', 'it', 'next:n'],
          ['it', 'hist:n', 'ho', 'in'],
          ['it', 'pasos', 'p', 'in'],
          ['it', 'motivo', 'o', 'in'],
        ],
      ),
  },
  {
    id: 'collatz-3z',
    title: 'Collatz 3z+1 en el plano',
    about: 'z = a + bi: si a + b es par, z/2 = a/2 + (b/2)i; si no, 3z + 1 = (3a + 1) + 3bi; hasta que a + b = 1. La suma a + b hace el Collatz de siempre (por eso para cuando llega a 1) y z se acerca al ciclo 1 → 4 → 2. El Gráfico dibuja cada salto con una flecha y compara varios valores iniciales.',
    name: 'COLLATZ.3Z',
    build: () => ({
      ...graph(
        [
          { id: 'z0', kind: 'input', name: 'z0', sample: '3+4i', x: 30, y: 131 },
          { id: 'd', kind: 'value', formula: '2', label: 'divisor', x: 30, y: 400 },
          { id: 'm', kind: 'value', formula: '3', label: 'multiplicador', x: 30, y: 460 },
          { id: 'c', kind: 'value', formula: '1', label: 'sumando', x: 30, y: 520 },
          { id: 'it', kind: 'iterate', states: ['z'], stop: '', tol: null, max: 2000, x: 300, y: 40, w: 1000, h: 660, label: 'z = a + bi' },
          { id: 'a', kind: 'formula', parent: 'it', formula: 'IM.REAL(z)', label: 'parte real', x: 350, y: 230 },
          { id: 'b', kind: 'formula', parent: 'it', formula: 'IMAGINARIO(z)', label: 'parte imaginaria', x: 350, y: 380 },
          { id: 'q', kind: 'formula', parent: 'it', formula: 'ES.PAR(REDONDEAR(a+b;9))', label: 'condición', x: 650, y: 180 },
          { id: 'h', kind: 'formula', parent: 'it', formula: 'COMPLEJO(a/d;b/d)', label: 'mitad', x: 650, y: 330 },
          { id: 't', kind: 'formula', parent: 'it', formula: 'COMPLEJO(m*a+c;m*b)', label: 'triple', x: 650, y: 490 },
          { id: 'p', kind: 'cases', parent: 'it', cases: [{ when: 'condición', then: 'mitad' }], otherwise: 'triple', label: 'paso', x: 940, y: 260 },
          { id: 'alto', kind: 'stop', parent: 'it', formula: 'REDONDEAR(IM.REAL(z)+IMAGINARIO(z);9)=1', label: 'alto', x: 350, y: 550 },
          { id: 'ho', kind: 'output', name: 'historial', x: 1370, y: 176 },
          { id: 'n', kind: 'output', name: 'pasos', x: 1370, y: 236 },
          { id: 'o', kind: 'output', name: 'motivo', x: 1370, y: 296 },
        ],
        [
          ['z0', 'out', 'it', 'in:z'],
          ['it', 'cur:z', 'a', 'z'],
          ['it', 'cur:z', 'b', 'z'],
          ['it', 'cur:z', 'alto', 'z'],
          ['a', 'out', 'q', 'a'],
          ['b', 'out', 'q', 'b'],
          ['a', 'out', 'h', 'a'],
          ['b', 'out', 'h', 'b'],
          ['a', 'out', 't', 'a'],
          ['b', 'out', 't', 'b'],
          ['d', 'out', 'h', 'd'],
          ['m', 'out', 't', 'm'],
          ['c', 'out', 't', 'c'],
          ['q', 'out', 'p', 'condición'],
          ['h', 'out', 'p', 'mitad'],
          ['t', 'out', 'p', 'triple'],
          ['p', 'out', 'it', 'next:z'],
          ['it', 'hist:z', 'ho', 'in'],
          ['it', 'pasos', 'n', 'in'],
          ['it', 'motivo', 'o', 'in'],
        ],
      ),
      compare: ['1+2i', '6+4i', '5+2i'],
    }),
  },
  {
    id: 'heron',
    title: 'Raíz cuadrada de Herón',
    about: 'x nuevo = (x + a/x)/2 hasta que x deja de cambiar: converge a √a en pocas vueltas.',
    name: 'RAIZ.HERON',
    build: () =>
      graph(
        [
          { id: 'a', kind: 'input', name: 'a', sample: '2', x: 30, y: 40 },
          { id: 'x0', kind: 'input', name: 'x0', sample: '1', x: 30, y: 200 },
          { id: 'it', kind: 'iterate', states: ['x'], stop: '', tol: 1e-12, max: 100, x: 250, y: 30, w: 540, h: 300, label: 'Herón' },
          { id: 'f', kind: 'formula', parent: 'it', formula: '(x + a/x)/2', x: 410, y: 190 },
          { id: 'r', kind: 'output', name: 'raíz', x: 880, y: 30 },
          { id: 'h', kind: 'output', name: 'historial', x: 880, y: 150 },
          { id: 'p', kind: 'output', name: 'pasos', x: 880, y: 270 },
        ],
        [
          ['x0', 'out', 'it', 'in:x'],
          ['it', 'cur:x', 'f', 'x'],
          ['a', 'out', 'f', 'a'],
          ['f', 'out', 'it', 'next:x'],
          ['it', 'out:x', 'r', 'in'],
          ['it', 'hist:x', 'h', 'in'],
          ['it', 'pasos', 'p', 'in'],
        ],
      ),
  },
  {
    id: 'z2c',
    title: 'Órbita de z² + c',
    about: 'Con números complejos: z nuevo = z² + c desde z = 0, hasta que |z| pasa de 2 (escapa) o se repite.',
    name: 'ORBITA.Z2C',
    build: () =>
      graph(
        [
          { id: 'c', kind: 'input', name: 'c', sample: 'i', x: 30, y: 40 },
          { id: 'z0', kind: 'value', formula: '0', x: 30, y: 200 },
          { id: 'it', kind: 'iterate', states: ['z'], stop: 'IM.ABS(z)>2', tol: null, max: 200, x: 250, y: 30, w: 560, h: 300, label: 'z² + c' },
          { id: 'f', kind: 'formula', parent: 'it', formula: 'IM.SUMA(IM.POT(z;2);c)', x: 410, y: 190 },
          { id: 'o', kind: 'output', name: 'órbita', x: 900, y: 30 },
          { id: 'p', kind: 'output', name: 'pasos', x: 900, y: 150 },
          { id: 'm', kind: 'output', name: 'motivo', x: 900, y: 270 },
        ],
        [
          ['z0', 'out', 'it', 'in:z'],
          ['it', 'cur:z', 'f', 'z'],
          ['c', 'out', 'f', 'c'],
          ['f', 'out', 'it', 'next:z'],
          ['it', 'hist:z', 'o', 'in'],
          ['it', 'pasos', 'p', 'in'],
          ['it', 'motivo', 'm', 'in'],
        ],
      ),
  },
  {
    id: 'fibonacci',
    title: 'Fibonacci',
    about: 'Dos estados a la vez: a nuevo = b, b nuevo = a + b, durante n vueltas.',
    name: 'FIBONACCI',
    build: () =>
      graph(
        [
          { id: 'n', kind: 'input', name: 'n', sample: '10', x: 30, y: 30 },
          { id: 'a0', kind: 'value', formula: '0', x: 30, y: 150 },
          { id: 'b0', kind: 'value', formula: '1', x: 30, y: 270 },
          { id: 'it', kind: 'iterate', states: ['a', 'b'], stop: 'k>=n', tol: null, max: 1000, x: 250, y: 30, w: 560, h: 360, label: 'Fibonacci' },
          { id: 'f', kind: 'formula', parent: 'it', formula: 'a+b', x: 420, y: 250 },
          { id: 's', kind: 'output', name: 'sucesión', x: 900, y: 40 },
          { id: 'u', kind: 'output', name: 'último', x: 900, y: 170 },
        ],
        [
          ['a0', 'out', 'it', 'in:a'],
          ['b0', 'out', 'it', 'in:b'],
          ['it', 'cur:b', 'it', 'next:a'],
          ['it', 'cur:a', 'f', 'a'],
          ['it', 'cur:b', 'f', 'b'],
          ['f', 'out', 'it', 'next:b'],
          ['it', 'hist:a', 's', 'in'],
          ['it', 'out:a', 'u', 'in'],
        ],
      ),
  },
  {
    id: 'collatz-table',
    title: 'Pasos de Collatz de una lista',
    about: 'Un marco Para cada con un Iterar adentro: los pasos de Collatz de cada número de un rango.',
    name: 'COLLATZ.PASOS',
    build: () =>
      graph(
        [
          { id: 'l', kind: 'input', name: 'lista', sample: '{1;2;3;6;7;9;27}', x: 30, y: 140 },
          { id: 'each', kind: 'each', item: 'x', index: 'i', x: 250, y: 20, w: 820, h: 460, label: 'Cada número' },
          { id: 'it', kind: 'iterate', parent: 'each', states: ['n'], stop: 'n=1', tol: null, max: 1000, x: 390, y: 140, w: 560, h: 320, label: 'Collatz' },
          { id: 'c', kind: 'cases', parent: 'it', cases: [{ when: 'ES.PAR(n)', then: 'n/2' }], otherwise: '3*n+1', x: 530, y: 290 },
          { id: 'o', kind: 'output', name: 'pasos', x: 1160, y: 140 },
        ],
        [
          ['l', 'out', 'each', 'in:lista'],
          ['each', 'cur:item', 'it', 'in:n'],
          ['it', 'cur:n', 'c', 'n'],
          ['c', 'out', 'it', 'next:n'],
          ['it', 'pasos', 'each', 'next:resultado'],
          ['each', 'out:resultado', 'o', 'in'],
        ],
      ),
  },
];

/** A new program from a template, with a name not taken yet. */
export function programFrom(t: ProgramTemplate, programs: Program[]): Program {
  return { id: newId(), name: freeName(t.name, programs), about: t.about, ...t.build() };
}
