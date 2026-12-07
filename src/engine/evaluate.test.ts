import { describe, expect, it } from 'vitest';
import type { Workbook } from '../model/types';
import { evaluateWorkbook, parseLiteral } from './evaluate';
import { formatValue } from './format';
import { translateFormula } from './translate';

function book(...sheets: [string, Record<string, string>][]): Workbook {
  return {
    id: 'wb',
    name: 'Test',
    updatedAt: '',
    sheets: sheets.map(([name, raw], i) => ({
      id: `s${i}`,
      name,
      rows: 100,
      cols: 26,
      cells: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }])),
    })),
  };
}

describe('parseLiteral', () => {
  it('reads numbers in both decimal styles', () => {
    expect(parseLiteral('42')).toBe(42);
    expect(parseLiteral('3,5')).toBe(3.5);
    expect(parseLiteral('3.5')).toBe(3.5);
    expect(parseLiteral('1.540,25')).toBe(1540.25);
    expect(parseLiteral('15%')).toBe(0.15);
    expect(parseLiteral('VERDADERO')).toBe(true);
    expect(parseLiteral('Tornillo M8')).toBe('Tornillo M8');
    expect(parseLiteral('  ')).toBe(null);
  });
});

describe('translateFormula', () => {
  it('maps Spanish names and separators but leaves strings alone', () => {
    expect(translateFormula('SUMA(A1:A3; 2)')).toBe('SUM(A1:A3, 2)');
    expect(translateFormula('SI(A1>0;"SI;NO";0)')).toBe('IF(A1>0,"SI;NO",0)');
    expect(translateFormula("'Hoja 2'!A1+redondear(B1;2)")).toBe("'Hoja 2'!A1+ROUND(B1,2)");
  });
});

describe('evaluateWorkbook', () => {
  it('computes chained formulas and ranges', () => {
    const out = evaluateWorkbook(book(['Hoja 1', { A1: '2', A2: '3', A3: '=A1*A2', A4: '=SUMA(A1:A3)' }])).values;
    expect(out.s0.A3).toBe(6);
    expect(out.s0.A4).toBe(11);
  });

  it('treats blanks in ranges as empty', () => {
    const out = evaluateWorkbook(book(['Hoja 1', { A1: '5', A3: '7', B1: '=SUM(A:A)', B2: '=COUNT(A1:A3)' }])).values;
    expect(out.s0.B1).toBe(12);
    expect(out.s0.B2).toBe(2);
  });

  it('reads other sheets by name', () => {
    const out = evaluateWorkbook(book(['Hoja 1', { A1: "='Hoja 2'!B2*2" }], ['Hoja 2', { B2: '21' }])).values;
    expect(out.s0.A1).toBe(42);
  });

  it('reports errors instead of throwing', () => {
    const out = evaluateWorkbook(book(['Hoja 1', { A1: '=1/0', A2: '=A1+1', A3: '=NOEXISTE(1)', A4: '=1+' }])).values;
    expect(out.s0.A1).toEqual({ error: '#DIV/0!' });
    expect(out.s0.A2).toEqual({ error: '#DIV/0!' });
    expect(out.s0.A3).toHaveProperty('error');
    expect(out.s0.A4).toHaveProperty('error');
  });

  it('detects circular references when iterative calculation is off', () => {
    const wb = book(['Hoja 1', { A1: '=B1', B1: '=A1' }]);
    wb.calc = { on: false };
    const out = evaluateWorkbook(wb).values;
    expect(out.s0.A1).toEqual({ error: '#CIRC!' });
    expect(out.s0.B1).toEqual({ error: '#CIRC!' });
  });
});

describe('iterative calculation', () => {
  /** A plate 100° on top and 0° elsewhere on the border; inside, each cell averages its neighbours. */
  function plate(n: number) {
    const cells: Record<string, string> = {};
    const col = (c: number) => String.fromCharCode(65 + c);
    for (let r = 1; r <= n; r++)
      for (let c = 0; c < n; c++) {
        const k = col(c) + r;
        if (r === 1) cells[k] = '100';
        else if (r === n || c === 0 || c === n - 1) cells[k] = '0';
        else cells[k] = `=(${col(c - 1)}${r}+${col(c + 1)}${r}+${col(c)}${r - 1}+${col(c)}${r + 1})/4`;
      }
    cells.Z1 = `=PROMEDIO(B2:${col(n - 2)}${n - 1})`; // fed by the loop, not part of it
    return book(['Hoja 1', cells]);
  }

  it('settles a plate with heat (Laplace) and the cells it feeds', () => {
    const ev = evaluateWorkbook(plate(7));
    expect(ev.iteration?.converged).toBe(true);
    const v = ev.values.s0;
    // Symmetric about the middle column, between the borders, and hotter near the top.
    expect(v.B2 as number).toBeCloseTo(v.F2 as number, 2);
    expect(v.D2 as number).toBeGreaterThan(v.D6 as number);
    expect(v.D4 as number).toBeCloseTo(25, 1); // the centre of a square plate is the mean of its four sides
    expect(typeof v.Z1).toBe('number');
  });

  it('goes on from the last result, as pressing F9 in Excel', () => {
    const wb = plate(7);
    wb.calc = { maxIterations: 3 };
    const first = evaluateWorkbook(wb);
    expect(first.iteration?.converged).toBe(false);
    const second = evaluateWorkbook(wb, first.values);
    expect(second.iteration!.change).toBeLessThan(first.iteration!.change);
  });

  it('reports a loop that never settles', () => {
    const ev = evaluateWorkbook(book(['Hoja 1', { A1: '=B1+1', B1: '=A1+1' }]));
    expect(ev.iteration?.converged).toBe(false);
  });

  it('sweeps only the real loop; what reads it is worked out once, after it settles', () => {
    const wb = plate(7);
    wb.sheets[0].cells.Y1 = { raw: '=SI.ERROR(D4;-1)' }; // reads the loop, and would hide a #CIRC!
    const ev = evaluateWorkbook(wb);
    expect(ev.iteration?.cells).toBe(25); // the 5×5 inside of the plate, not Z1 nor Y1
    expect(ev.values.s0.Y1 as number).toBeCloseTo(25, 1);
    expect(ev.values.s0.Z1 as number).toBeGreaterThan(0);
  });

  it('stops when the values are within the tolerance, not when one sweep changes little', () => {
    // A chain held at 1 and 0: each cell is the mean of its neighbours, so the answer is a straight
    // line. Gauss-Seidel creeps towards it: a sweep can change less than 0.001 while the values
    // are still far off.
    const n = 60;
    const cells: Record<string, string> = { A1: '1', [`A${n + 2}`]: '0' };
    for (let r = 2; r <= n + 1; r++) cells[`A${r}`] = `=(A${r - 1}+A${r + 1})/2`;
    const wb = book(['Hoja 1', cells]);
    let prev, ev;
    for (let round = 0; round < 40; round++) {
      ev = evaluateWorkbook(wb, prev);
      prev = ev.values;
      if (ev.iteration?.converged) break;
    }
    expect(ev!.iteration?.converged).toBe(true);
    let err = 0;
    for (let r = 2; r <= n + 1; r++) err = Math.max(err, Math.abs((ev!.values.s0[`A${r}`] as number) - (1 - (r - 1) / (n + 1))));
    expect(err).toBeLessThan(3e-3);
  });

  it('iterates formulas the compiler does not know with the full engine', () => {
    const ev = evaluateWorkbook(book(['Hoja 1', { A1: '=REDONDEAR((B1+10)/2;4)', B1: '=A1' }]));
    expect(ev.values.s0.A1 as number).toBeCloseTo(10, 2);
  });
});

describe('Excel compatibility', () => {
  it('knows the Spanish names of the functions the engine has (PAGO, BUSCARX, SUMAR.SI.CONJUNTO, DÍAS.LAB…)', () => {
    const v = evaluateWorkbook(
      book(['Hoja 1', {
        A1: '1', A2: '2', A3: '3',
        B1: '=PAGO(0,01;12;-1000)', B2: '=BUSCARX(2;A1:A3;A1:A3)', B3: '=SUMAR.SI.CONJUNTO(A1:A3;A1:A3;">1")',
        B4: '=DÍAS.LAB(FECHA(2026;1;1);FECHA(2026;1;31))', B5: '=PENDIENTE(A1:A3;A1:A3)', B6: '=DISTR.NORM.N(0;0;1;VERDADERO)',
      }]),
    ).values.s0;
    expect(v.B1 as number).toBeCloseTo(88.8488, 3);
    expect([v.B2, v.B3, v.B4, v.B5, v.B6]).toEqual([2, 5, 22, 1, 0.5]);
  });

  it('keeps apostrophe text and reads scientific notation', () => {
    expect(parseLiteral("'00123")).toBe('00123');
    expect(parseLiteral("'=no es fórmula")).toBe('=no es fórmula');
    expect(parseLiteral('1.5e-7')).toBe(1.5e-7);
  });

  it('resolves named ranges', () => {
    const wb = book(['Hoja 1', { A1: '2', A2: '3', B1: '=SUM(Datos)', B2: '=Primero*10' }]);
    wb.names = { Datos: "'Hoja 1'!$A$1:$A$2", Primero: 'Hoja 1!A1' };
    const out = evaluateWorkbook(wb).values;
    expect(out.s0.B1).toBe(5);
    expect(out.s0.B2).toBe(20);
  });

  it('runs the added functions', () => {
    const out = evaluateWorkbook(
      book([
        'Hoja 1',
        {
          A1: 'Tornillo', A2: 'Tuerca', A3: 'Arandela', A4: '',
          B1: '10', B2: '20', B3: '30',
          C1: '=XLOOKUP("Tuerca",A1:A3,B1:B3)',
          C2: '=XLOOKUP("Clavo",A1:A3,B1:B3,"no hay")',
          C3: '=COUNTA(A1:A4)',
          C4: '=COUNTIFS(A1:A3,"T*",B1:B3,">15")',
          C5: '=UPPER("hola")',
          C6: '=ROUND(PMT(0.01,12,1000),2)',
          C7: '=XMATCH(30,B1:B3)',
        },
      ]),
    ).values;
    expect(out.s0.C1).toBe(20);
    expect(out.s0.C2).toBe('no hay');
    expect(out.s0.C3).toBe(3);
    expect(out.s0.C4).toBe(1);
    expect(out.s0.C5).toBe('HOLA');
    expect(out.s0.C6).toBe(-88.85);
    expect(out.s0.C7).toBe(3);
  });

  it('shows the cached result for formulas it cannot run, and #NAME? otherwise', () => {
    const wb = book(['Hoja 1', { A1: '=UNIQUE(B1:B3)', A2: '=UNIQUE(B1:B3)', A3: '=1/0' }]);
    wb.sheets[0].cells.A1.cached = 'Tornillo';
    wb.sheets[0].cells.A3.cached = 99;
    const { values, approx } = evaluateWorkbook(wb);
    expect(values.s0.A1).toBe('Tornillo');
    expect(approx.has('s0!A1')).toBe(true);
    expect(values.s0.A2).toEqual({ error: '#NAME?' });
    expect(values.s0.A3).toEqual({ error: '#DIV/0!' });
  });
});

describe('formatValue', () => {
  it('uses Spanish number formatting', () => {
    expect(formatValue(1540.5)).toBe('1.540,5');
    expect(formatValue(1540.5, { numFmt: 'currency' })).toBe('$ 1.540,50');
    expect(formatValue(0.15, { numFmt: 'percent' })).toMatch(/^15\s?%$/);
  });
});

describe('Excel parity', () => {
  it('reads empty cells as 0 in numeric functions', () => {
    const out = evaluateWorkbook(book(['Hoja 1', { A1: '=POWER(B1,2)+1', A2: '=B1*POWER(C1,3)/12' }])).values;
    expect(out.s0.A1).toBe(1);
    expect(out.s0.A2).toBe(0);
  });

  it('passes errors on through ranges, like Excel', () => {
    const out = evaluateWorkbook(
      book(['Hoja 1', { A1: '1', A2: '=1/0', A3: '3', B1: '=SUM(A1:A3)', B2: '=AVERAGE(A1:A3)', B3: '=COUNT(A1:A3)', B4: '=SUMPRODUCT(A1:A3,A1:A3)', B5: '=AND(A1:A3)', B6: '=IFERROR(SUM(A1:A3),0)', B7: '=SUM(A1,A3)' }]),
    ).values;
    expect(out.s0.B1).toEqual({ error: '#DIV/0!' });
    expect(out.s0.B2).toEqual({ error: '#DIV/0!' });
    expect(out.s0.B3).toBe(2);
    expect(out.s0.B4).toEqual({ error: '#DIV/0!' });
    expect(out.s0.B5).toEqual({ error: '#DIV/0!' });
    expect(out.s0.B6).toBe(0);
    expect(out.s0.B7).toBe(4);
  });

  it('calculates long chains of formulas', () => {
    const cells: Record<string, string> = { A1: '1' };
    for (let r = 2; r <= 3000; r++) cells[`A${r}`] = `=A${r - 1}+1`;
    cells.B1 = '=MAX(A1:A3000)';
    const out = evaluateWorkbook(book(['Hoja 1', cells])).values;
    expect(out.s0.A3000).toBe(3000);
    expect(out.s0.B1).toBe(3000);
  });

  it('implements the functions the engine left empty', () => {
    const out = evaluateWorkbook(
      book([
        'Hoja 1',
        {
          A1: '3', A2: '1', A3: 'texto', A4: '7', A5: '',
          B1: '=MAX(A1:A5)', B2: '=MIN(A1:A5)', B3: '=MEDIAN(A1:A4)', B4: '=LARGE(A1:A4,2)',
          B5: '=MATCH(7,A1:A4,0)', B6: '=CHOOSE(2,"a","b","c")', B7: '=SUMIFS(A1:A4,A1:A4,">1")',
          B8: '=ROUND(STDEV.S(A1:A4),6)', B9: '=PERCENTILE.INC(A1:A4,0.5)', B10: '=SUBTOTAL(9,A1:A4)',
          B11: '=SUBSTITUTE("a-b-c","-","/")', B12: '=TEXTJOIN(",",TRUE,"x","","y")', B13: '=MAX(2,TRUE,"5")',
          B14: '=SWITCH(2,1,"uno",2,"dos","otro")', B15: '=MAXIFS(A1:A4,A1:A4,"<5")',
        },
      ]),
    ).values;
    expect(out.s0.B1).toBe(7);
    expect(out.s0.B2).toBe(1);
    expect(out.s0.B3).toBe(3);
    expect(out.s0.B4).toBe(3);
    expect(out.s0.B5).toBe(4);
    expect(out.s0.B6).toBe('b');
    expect(out.s0.B7).toBe(10);
    expect(out.s0.B8).toBe(3.05505);
    expect(out.s0.B9).toBe(3);
    expect(out.s0.B10).toBe(11);
    expect(out.s0.B11).toBe('a/b/c');
    expect(out.s0.B12).toBe('x,y');
    expect(out.s0.B13).toBe(5);
    expect(out.s0.B14).toBe('dos');
    expect(out.s0.B15).toBe(3);
  });

  it('leaves no empty placeholder function uncovered, except the rare ones listed', async () => {
    const { default: FormulaParser } = await import('fast-formula-parser');
    const { EXTRA_FUNCTIONS } = await import('./functions');
    const p = new FormulaParser({});
    const stubs = Object.entries(p.functions as Record<string, () => unknown>)
      .filter(([, f]) => /^\(?[^)]*\)?\s*=>\s*\{\s*\}$/.test(f.toString().trim()))
      .map(([k]) => k)
      .filter((k) => !EXTRA_FUNCTIONS[k]);
    expect(stubs.sort()).toEqual(
      ['INFO', 'LINEST', 'LOGEST', 'MODE.MULT', 'PERCENTRANK.EXC', 'PERCENTRANK.INC', 'PERMUTATIONA', 'PHONETIC', 'PROB', 'SKEW.P', 'STDEVA', 'STDEVPA', 'STEYX', 'T.TEST', 'TREND', 'VARA', 'VARPA', 'Z.TEST'].sort(),
    );
  });
});

describe('format codes', () => {
  it('renders Excel codes with Spanish separators and month names', async () => {
    const { formatWithCode, codeColor } = await import('./format');
    expect(formatWithCode(1234.5, '#,##0.00')).toBe('1.234,50');
    expect(formatWithCode(46313, 'dd/mm/yyyy')).toBe('18/10/2026');
    expect(formatWithCode(46313, 'd mmmm yyyy')).toBe('18 octubre 2026');
    expect(formatWithCode(0.153, '0.0%')).toBe('15,3%');
    expect(codeColor(-5, '#,##0;[Red]-#,##0')).toBe('#ff8f87');
    expect(codeColor(5, '#,##0;[Red]-#,##0')).toBeUndefined();
  });
});

describe('Spanish formulas', () => {
  it('read a decimal comma inside formulas, and keep English commas as separators', () => {
    const wb = book(['Hoja 1', {
      A1: '10', B1: '=1,5+1', B2: '=REDONDEAR(2,345;2)', B3: '=ENTERO(-2,5)', B4: '=A1*2,5', B5: '=TEXTO(0,5;"0%")',
      B6: '=ROUND(2.345,2)', B7: '=MAX(1,5)', B8: '=SI(A1>5;"1,5";0)',
    }]);
    const v = evaluateWorkbook(wb).values.s0;
    expect([v.B1, v.B2, v.B3, v.B4, v.B5]).toEqual([2.5, 2.35, -3, 25, '50%']);
    expect([v.B6, v.B7, v.B8]).toEqual([2.35, 5, '1,5']);
    expect(translateFormula('ROUND(A1,2)')).toBe('ROUND(A1,2)');
  });

  it('count with criteria as Excel does: ">15" counts numbers, not text', () => {
    const wb = book(['Hoja 1', { A1: '10', A2: '20', A3: '30', A4: 'texto', B1: '=CONTAR.SI(A1:A4;">15")', B2: '=CONTAR.SI(A1:A4;"texto")', B3: '=SUMAR.SI(A1:A3;">10")' }]);
    const v = evaluateWorkbook(wb).values.s0;
    expect([v.B1, v.B2, v.B3]).toEqual([2, 1, 50]);
  });
});
