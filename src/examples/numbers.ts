import type { Workbook } from '../model/types';
import { SheetDraft, workbook } from './draft';

// Arithmetic and number theory: a table of the numbers 1 to 60 with their properties, and two
// numbers to compare. Uses the functions in engine/numberTheory.ts.

export function numberTable(): Workbook {
  const s = new SheetDraft('Números');
  s.title('A1', 'Teoría de números · del 1 al 60');
  s.note('A2', 'Paridad, primos, divisores y factorización de cada número. Las fórmulas están en español: ES.PAR, ES.PRIMO, FACTORIZAR, DIVISORES…');
  s.note('A3', 'Consigna: ¿qué tienen en común los números con exactamente 2 divisores? ¿Cuáles son perfectos? ¿Para qué números primos p vale φ(p) = p − 1?');

  const head = { bold: true, tint: 'blue' as const, wrap: true };
  const cols: [string, string, (r: number) => string][] = [
    ['n', 'A', (r) => (r === 6 ? '1' : `=A${r - 1}+1`)],
    ['¿Par?', 'B', (r) => `=ES.PAR(A${r})`],
    ['¿Primo?', 'C', (r) => `=ES.PRIMO(A${r})`],
    ['Factorización', 'D', (r) => `=FACTORIZAR(A${r})`],
    ['Divisores', 'E', (r) => `=DIVISORES(A${r})`],
    ['τ(n), cantidad de divisores', 'F', (r) => `=NUM.DIVISORES(A${r})`],
    ['σ(n), suma de divisores', 'G', (r) => `=SUMA.DIVISORES(A${r})`],
    ['¿Perfecto?', 'H', (r) => `=ES.PERFECTO(A${r})`],
    ['φ(n) de Euler', 'I', (r) => `=PHI.EULER(A${r})`],
    ['n mod 7', 'J', (r) => `=RESIDUO(A${r};7)`],
  ];
  for (const [h, c] of cols) s.set(`${c}5`, h, head);
  s.layout.rowHeights = { '4': 46 }; // the headers take two lines
  for (let r = 6; r <= 65; r++) for (const [, c, f] of cols) s.set(`${c}${r}`, f(r), c === 'A' ? { bold: true } : undefined);
  s.variable('A6:A65', 'n', 'Número');
  s.conditional('F6:F65', { type: 'colorScale', cfvo: [{ type: 'min' }, { type: 'max' }], color: [{ argb: 'FFFFFFFF' }, { argb: 'FF5A8AC6' }] });
  s.width('A', 'A', 60).width('D', 'E', 150).width('F', 'I', 90);

  s.set('L5', 'Dos números', { bold: true });
  s.set('L6', 'a').set('M6', 84, { tint: 'teal', bold: true });
  s.set('L7', 'b').set('M7', 36, { tint: 'teal', bold: true });
  s.variable('M6', 'a').variable('M7', 'b');
  const facts: [string, string][] = [
    ['M.C.D(a; b)', '=M.C.D(M6;M7)'],
    ['M.C.M(a; b)', '=M.C.M(M6;M7)'],
    ['¿Coprimos?', '=SON.COPRIMOS(M6;M7)'],
    ['a = q·b + r: cociente q', '=COCIENTE(M6;M7)'],
    ['resto r', '=RESIDUO(M6;M7)'],
    ['Factores de a', '=FACTORIZAR(M6)'],
    ['¿b divide a a?', '=ES.DIVISIBLE(M6;M7)'],
    ['Primos hasta 1000', '=CONTAR.PRIMOS(1000)'],
    ['El primo número 100', '=PRIMO.N(100)'],
    ['Fibonacci(30)', '=FIBONACCI(30)'],
    ['7^128 mod 13', '=POTENCIA.MOD(7;128;13)'],
  ];
  facts.forEach(([label, f], i) => s.set(`L${9 + i}`, label).set(`M${9 + i}`, f, { bold: true }));
  s.width('L', 'L', 170);
  return workbook('Teoría de números', s);
}
