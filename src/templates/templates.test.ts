import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { isError, type Value, type Workbook } from '../model/types';
import { sparkCells } from '../model/sparklines';
import { TEMPLATES } from '.';
import { fromTemplate, withoutNumbers } from './own';

async function build(id: string): Promise<{ wb: Workbook; v: Record<string, Value> }> {
  const wb = await TEMPLATES.find((t) => t.id === id)!.build();
  return { wb, v: evaluateWorkbook(wb).values[wb.sheets[0].id] };
}

describe('plantillas', () => {
  it('each one calculates without errors', async () => {
    for (const t of TEMPLATES) {
      const wb = await t.build();
      const values = evaluateWorkbook(wb).values;
      for (const s of wb.sheets) {
        const bad = Object.entries(values[s.id]).filter(([, x]) => isError(x));
        expect(bad, `${t.title} / ${s.name}`).toEqual([]);
        for (const g of s.layout?.sparklines ?? []) expect(sparkCells(g).length, t.title).toBeGreaterThan(0);
      }
    }
  });

  it('works out the numbers', async () => {
    const budget = await build('presupuesto');
    expect(budget.v.C24).toBe(1030000 - 894000);
    const log = await build('gastos');
    expect(log.v.H5).toBe(84500 + 12600);
    expect(log.v.H13).toBe(206900);
    expect(log.wb.sheets[0].cells.A5.fmt?.numFmtCode).toBe('dd/mm/yyyy');
    const shared = await build('compartidos');
    expect(shared.v.G5).toBe(490000 / 4);
    expect(shared.v.I5).toBe('Le devuelven');
    expect(shared.v.I8).toBe('Tiene que poner');
    const inv = await build('factura');
    expect(inv.v.E11).toBeCloseTo(40 * 950 * 0.9, 6);
    expect(inv.v.E23).toBeCloseTo((180000 + 34200 + 25200) * 1.21, 6);
    const stock = await build('inventario');
    expect(stock.v.K6).toBe(3);
    const hours = await build('horas');
    expect(hours.v.E7).toBe(8);
    expect(hours.v.E39).toBeCloseTo(8 + 8.5 + 7.25, 6);
    const notes = await build('notas');
    expect(notes.v.E6).toBeCloseTo(8 * 0.35 + 9 * 0.35 + 10 * 0.3, 6);
    expect(notes.v.F9).toBe('Regular');
    expect(notes.v.F11).toBe('Libre');
    const cash = await build('flujo');
    expect(cash.v.N8 as number).toBeGreaterThan(14_000_000);
    expect(cash.v.N22).toBeCloseTo(500000 + (cash.v.N21 as number), 6);
    expect(cash.v.N21).toBeCloseTo((cash.v.N11 as number) - (cash.v.N19 as number), 6);
  });

  it('a template of my own: without the typed numbers, and a new book each time', async () => {
    const { wb } = await build('presupuesto');
    const blank = withoutNumbers(wb);
    const cells = blank.sheets[0].cells;
    expect(cells.B5).toEqual({ raw: '', fmt: wb.sheets[0].cells.B5.fmt });
    expect(cells.A5.raw).toBe('Sueldo');
    expect(cells.D5.raw).toBe('=C5-B5');
    const a = fromTemplate(blank, 'Enero'), b = fromTemplate(blank, 'Febrero');
    expect(a.id).not.toBe(b.id);
    expect(a.name).toBe('Enero');
    expect(evaluateWorkbook(a).values[a.sheets[0].id].D8).toBe(0);
  });
});
