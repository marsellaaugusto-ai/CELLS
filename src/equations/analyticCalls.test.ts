import { describe, expect, it } from 'vitest';
import { nodoDesdeCells, simboloCells, type Nodo } from '../vendor/motor-esquemas';
import { cellsOfTexts, readFunction } from './analyticCalls';
import { parseFormula } from './parse';

/** What a tree of the engine writes, in reading order: rows inside rows and the kind of product sign aside. */
const flat = (n: unknown): string => {
  if (Array.isArray(n)) return n.map(flat).join(' ');
  if (!n || typeof n !== 'object') return String(n ?? '');
  const x = n as Nodo & { h?: unknown };
  if (x.t === 'fila') return flat(x.h);
  if (x.t === 'op' && x.s === '·') return '';
  return `${x.t}(${Object.entries(x).filter(([k, v]) => k !== 't' && v !== undefined && !(typeof v === 'object' && !Object.keys(v as object).length)).map(([, v]) => (typeof v === 'object' && !('t' in (v as object)) && !Array.isArray(v) ? JSON.stringify(v) : flat(v))).join(' ')})`;
};
/** The formula as the engine writes it. */
const drawn = (raw: string, cells: Record<string, string> = {}) =>
  flat(nodoDesdeCells(parseFormula(raw), { ref: (r) => simboloCells(r.key), rango: () => ({ celdas: [] }), texto: (r) => cells[r.key], arbol: readFunction }, { separador: ';' })).replace(/ +/g, ' ');

describe('the calculus calls, as the engine writes them', () => {
  it('each function, with its variable and without', () => {
    // no variable: the one the function uses; the number is the point, not the variable
    for (const [without, withIt] of [
      ['=DERIVAR("t^3"; 2; 2)', '=DERIVAR("t^3"; 2; 2; "t")'],
      ['=DERIVADA("t^3")', '=DERIVADA("t^3"; "t")'],
      ['=INTEGRAR("t^3"; 0; 1)', '=INTEGRAR("t^3"; 0; 1; "t")'],
      ['=EVALUAR("t^3"; 2)', '=EVALUAR("t^3"; 2; "t")'],
    ]) expect(drawn(without)).toBe(drawn(withIt));
  });
  it('the second derivative says its order', () => {
    expect(drawn('=DERIVADA("x^3"; 2)')).toContain('"orden":2');
    expect(drawn('=DERIVAR("x^3"; 5; 2)')).toContain('"orden":2');
    expect(drawn('=DERIVAR("x^3"; 5; 2)')).not.toBe(drawn('=DERIVAR("x^3"; 5)'));
  });
  it('infinite limits', () => {
    const text = drawn('=INTEGRAR("e^(-x^2)"; "-inf"; "inf")');
    expect(text.match(/∞/g)).toHaveLength(2);
  });
  it('the function from a cell reads the same as typed', () => {
    for (const f of ['DERIVAR(B4; 2)', 'DERIVADA(B4; 2)', 'INTEGRAR(B4; 0; 1)', 'EVALUAR(B4; 3)'])
      expect(drawn(`=${f}`, { B4: 'x^2' })).toBe(drawn(`=${f.replace('B4', '"x^2"')}`));
  });
  it('what only Cells reads goes as a tree', () => {
    expect(drawn('=EVALUAR("SENO(x)"; 1)')).toBe(drawn('=EVALUAR("sen(x)"; 1)'));
    expect(drawn('=INTEGRAR("RAIZ(x)*(x+1)"; 0; 1)')).toBe(drawn('=INTEGRAR("raiz(x)·(x+1)"; 0; 1)'));
    expect(drawn('=DERIVADA(B4)', { B4: 'x²' })).toBe(drawn('=DERIVADA("x^2")'));
    expect(readFunction('x²')).toMatchObject({ t: 'op', o: '^', a: { t: 'name', name: 'x' } });
  });
  it('what the engine reads is left to it, and what neither reads too', () => {
    for (const text of ['x sen(x)', 'SENO(x)+LOG10(x)', 'Senh(x)*RAIZ(B4)', '2x*$B$4', 'x^(', 'Hoja2!B4*x']) expect(readFunction(text), text).toBeNull();
    // with a variable that isn't x, t, y or z
    expect(readFunction('cbrt(u)')).toMatchObject({ t: 'op', o: '^', a: { t: 'name', name: 'u' } });
  });
});

it('cellsOfTexts: the cells named in the texts, typed or in a cell; other texts name none', () => {
  expect(cellsOfTexts(parseFormula('=INTEGRAR(B4; 0; "A2")+EVALUAR("C1*x"; 1)'), (r) => (r.key === 'B4' ? 'x*$D$5' : null))).toEqual(['D5', 'A2', 'C1']);
  expect(cellsOfTexts(parseFormula('=DERIVADA("LOG10(x)*A2")'), () => null)).toEqual(['A2']);
  expect(cellsOfTexts(parseFormula('=A1&"B7"'), () => null)).toEqual([]);
});
