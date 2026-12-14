import { expect, it } from 'vitest';
import { STYLES, addRules, conditionalLooks, kindRule, paletteNamed, scaleRule } from '../model/condFormat';
import type { Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';

const book = (cells: Record<string, string>, conditional: unknown[]): Workbook => ({
  id: 'b', name: 'b', updatedAt: '',
  sheets: [{ id: 's', name: 'H', rows: 50, cols: 10, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])), layout: { conditional } }],
});

const B2B6 = { r0: 1, c0: 1, r1: 5, c1: 1 };
const red = STYLES[0].style;

it('las reglas con fórmula se calculan celda por celda, como copiadas', () => {
  const cells = { B2: '3', B3: '8', B4: '3', B5: '10', B6: '=B5-9', C1: '5' };
  let cond = addRules([], B2B6, [{ type: 'expression', formulae: ['B2>$C$1'], style: red }]);
  cond = addRules(cond, B2B6, [kindRule('duplicados', B2B6, STYLES[1].style)]);
  const ev = evaluateWorkbook(book(cells, cond));
  const c = ev.cond!.s;
  expect(c['0.0.B3']).toBe(true);
  expect(c['0.0.B2']).toBe(false);
  expect(c['1.0.B4']).toBe(true);
  const looks = conditionalLooks(cond, ev.values.s, c);
  expect(looks.get('B3')!.background).toBe('#FFC7CE');
  expect(looks.get('B2')!.background).toBe('#FFEB9C');
  expect(looks.has('B6')).toBe(false);
});

it('una regla «Valor» con fórmula en español y una escala con centro por fórmula', () => {
  const cells = { B2: '1', B3: '2', B4: '3', B5: '4', B6: '20', D1: '=PROMEDIO(B2:B6)' };
  let cond = addRules([], B2B6, [{ type: 'cellIs', operator: 'greaterThan', formulae: ['$D$1'], style: red }]);
  cond = addRules(cond, B2B6, [scaleRule(paletteNamed('Azul ↔ rojo')!, { kind: 'min' }, { kind: 'max' }, { kind: 'formula', value: 'MEDIAN($B$2:$B$6)' })]);
  const ev = evaluateWorkbook(book(cells, cond));
  const c = ev.cond!.s;
  expect(c['0.0.B6']).toBe(6);
  expect(c['1.0#1']).toBe(3);
  const looks = conditionalLooks(cond, ev.values.s, c);
  expect(looks.get('B6')!.background).toBe('#FFC7CE');
  // B4 = 3 is the center: neutral gray.
  expect(looks.get('B4')!.background).toBe('rgb(247,247,247)');
});

it('atípicos: lejos del promedio en desvíos estándar, solo números', () => {
  const B2B9 = { r0: 1, c0: 1, r1: 8, c1: 1 };
  const cells = { B2: '10', B3: '11', B4: '9', B5: '10', B6: '12', B7: '10', B8: '40', B9: 'n/d' };
  const cond = addRules([], B2B9, [kindRule('atipicos', B2B9, red, '2')]);
  const ev = evaluateWorkbook(book(cells, cond));
  const looks = conditionalLooks(cond, ev.values.s, ev.cond!.s);
  expect([...looks.keys()]).toEqual(['B8']);
});
