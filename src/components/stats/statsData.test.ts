import { expect, it } from 'vitest';
import { pairs, readTable, summaryFormulas } from './statsData';

it('reads titled columns, pairs and a table of counts', () => {
  const values = { B2: 'Alto', C2: 'Peso', B3: 1, C3: 10, B4: 2, C4: '', B5: 3, C5: 30 };
  const rect = { r0: 1, c0: 1, r1: 4, c1: 2 };
  const t = readTable(values, rect);
  expect(t.header).toBe(true);
  expect(t.vars.map((v) => [v.name, v.values, v.range])).toEqual([['Alto', [1, 2, 3], 'B3:B5'], ['Peso', [10, 30], 'C3:C5']]);
  expect(pairs(values, rect, true, 1, 2)).toEqual({ x: [1, 3], y: [10, 30] });
  expect(t.counts).toBeNull();
  const counts = readTable({ A1: 'x', B1: 4, C1: 5, A2: 'y', B2: 6, C2: 7 }, { r0: 0, c0: 0, r1: 1, c1: 2 });
  expect(counts.counts).toEqual([[4, 5], [6, 7]]);
  const f = summaryFormulas(t.vars);
  expect(f[0]).toEqual(['Resumen', 'Alto', 'Peso']);
  expect(f[2]).toEqual(['Media', '=PROMEDIO(B3:B5)', '=PROMEDIO(C3:C5)']);
});
