import { describe, expect, it } from 'vitest';
import { fillCells, seriesOf } from './fill';

const run = (raws: string[], n: number, mode?: Parameters<typeof seriesOf>[1]) => {
  const s = seriesOf(raws, mode);
  return s ? Array.from({ length: n }, (_, i) => s(raws.length + i)) : null;
};

describe('fill series', () => {
  it('numbers: two or more go on; one alone is copied unless a series is asked', () => {
    expect(run(['1', '3'], 2)).toEqual(['5', '7']);
    expect(run(['5'], 2)).toBeNull();
    expect(run(['5'], 2, 'series')).toEqual(['6', '7']);
    expect(run(['1', '2'], 2, 'copy')).toBeNull();
  });

  it('months and days keep their capitals and wrap around', () => {
    expect(run(['Enero'], 2)).toEqual(['Febrero', 'Marzo']);
    expect(run(['NOV'], 3)).toEqual(['DIC', 'ENE', 'FEB']);
    expect(run(['lunes', 'miércoles'], 2)).toEqual(['viernes', 'domingo']);
    expect(run(['sáb'], 2)).toEqual(['dom', 'lun']);
    expect(run(['T3'], 2)).toEqual(['T4', 'T1']);
  });

  it('dates: by days, or by months when two dates share the day', () => {
    expect(run(['30/12/2026'], 3)).toEqual(['31/12/2026', '01/01/2027', '02/01/2027']);
    expect(run(['1/1/26', '8/1/26'], 1)).toEqual(['15/1/26']);
    expect(run(['31/01/2026', '31/03/2026'], 2)).toEqual(['31/05/2026', '31/07/2026']);
    expect(run(['15/01/2026', '15/02/2026'], 2)).toEqual(['15/03/2026', '15/04/2026']);
    expect(run(['2026-01-31'], 1)).toEqual(['2026-02-01']);
  });

  it('text with a number goes on, keeping its zeros', () => {
    expect(run(['Año 1'], 2)).toEqual(['Año 2', 'Año 3']);
    expect(run(['A01', 'A03'], 2)).toEqual(['A05', 'A07']);
    expect(run(['Lote 3 (b)'], 1)).toEqual(['Lote 4 (b)']);
    expect(run(['hola'], 1)).toBeNull();
    expect(run(['=A1'], 1)).toBeNull();
  });
});

describe('fillCells', () => {
  const cells = {
    A1: { raw: 'Enero', fmt: { bold: true, fill: '#ff0' } },
    B1: { raw: '=A1&"!"' },
    A2: { raw: 'viejo', fmt: { italic: true } },
  };
  const src = { r0: 0, c0: 0, r1: 0, c1: 1 }, dest = { r0: 0, c0: 0, r1: 2, c1: 1 };

  it('writes the series and the moved formulas with the source formats', () => {
    const out = fillCells(cells, src, dest);
    expect(out.A2).toEqual({ raw: 'Febrero', fmt: { bold: true, fill: '#ff0' } });
    expect(out.A3.raw).toBe('Marzo');
    expect(out.B3.raw).toBe('=A3&"!"');
  });

  it('only formats, or only contents', () => {
    expect(fillCells(cells, src, dest, 'formats').A2).toEqual({ raw: 'viejo', fmt: { bold: true, fill: '#ff0' } });
    expect(fillCells(cells, src, dest, 'values').A2).toEqual({ raw: 'Febrero', fmt: { italic: true } });
    expect(fillCells(cells, src, dest, 'copy').A2.raw).toBe('Enero');
  });

  it('filling up goes back along the series', () => {
    const out = fillCells({ A3: { raw: '10' }, A4: { raw: '20' } }, { r0: 2, c0: 0, r1: 3, c1: 0 }, { r0: 0, c0: 0, r1: 3, c1: 0 });
    expect([out.A1.raw, out.A2.raw]).toEqual(['-10', '0']);
  });
});
