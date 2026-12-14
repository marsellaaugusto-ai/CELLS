import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { formatValue } from '../engine/format';
import { newWorkbook } from '../model/types';
import { calcSettings, formatWithUnit, readXlsx, unitFromFormat, writeXlsx } from './xlsx';
import JSZip from 'jszip';
import { PROGRAM_TEMPLATES, programFrom } from '../programs/templates';

const fixture = async (name: string) => {
  const buf = await readFile(new URL(`../../test/fixtures/${name}`, import.meta.url));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
};

describe('readXlsx', () => {
  it('opens a file with charts, styles, merges and validations', async () => {
    const { wb, report } = await readXlsx(await fixture('completo.xlsx'), 'completo.xlsx');
    const [ventas, resumen] = wb.sheets;
    expect(wb.name).toBe('completo');
    expect(ventas.name).toBe('Ventas 2026');
    const c = ventas.cells;

    expect(c.D2.raw).toBe('=B2*C2');
    expect(c.A7.raw).toBe("'00123"); // text that looks like a number stays text
    expect(c.A1.fmt).toMatchObject({ bold: true, color: '#FFFFFF', fill: '#1F4E78', align: 'center', valign: 'middle' });
    expect(c.C2.fmt?.numFmtCode).toBe('"$"#,##0.00');
    expect(c.D5.fmt).toMatchObject({ bold: true, italic: true, underline: true, fontSize: 14 });
    expect(c.D5.fmt?.border?.top).toEqual({ style: 'thin', color: '#FF0000' });
    expect(c.D5.fmt?.border?.bottom?.style).toBe('double');
    expect(c.A8.note).toContain('Revisar antes del cierre');
    expect(c.A9.link).toBe('https://example.com');
    expect(c.F2.validation?.list).toEqual(['Activo', 'Pedido', 'Baja']);
    expect(c.A10.fmt).toMatchObject({ wrap: true, valign: 'top' });

    expect(ventas.layout?.merges).toEqual([{ r0: 11, c0: 0, r1: 12, c1: 2 }]);
    expect(ventas.layout?.frozen).toEqual({ rows: 1, cols: 1 });
    expect(ventas.layout?.colWidths?.[0]).toBeGreaterThan(150);
    expect(ventas.layout?.rowHeights?.[0]).toBeCloseTo(40);
    expect(ventas.layout?.hiddenCols).toContain(6);
    expect(ventas.layout?.conditional).toHaveLength(1);
    expect(wb.names).toEqual({ Totales: "'Ventas 2026'!$D$2:$D$4" });

    // Formulas calculate, across sheets and through the named range.
    const out = evaluateWorkbook(wb).values;
    expect(out[ventas.id].D5).toBeCloseTo(1200 * 0.15 + 1500 * 0.08 + 40 * 38.5);
    expect(out[resumen.id].B1).toBeCloseTo(1840);
    expect(out[resumen.id].B2).toBe(2400);
    expect(formatValue(out[ventas.id].E2, c.E2.fmt)).toBe('15/01/2026');

    expect(report.lost.join(' ')).toMatch(/1 gráfico/);
    // Its UNIQUE formula is calculated now: it isn't listed as one Cells can't run.
    expect(report.preserved.join(' ')).not.toMatch(/UNIQUE/);
    expect(report.preserved.join(' ')).toMatch(/formato condicional/);
  });

  it('shows the result Excel saved for formulas Cells cannot run', async () => {
    const x = new ExcelJS.Workbook();
    const ws = x.addWorksheet('Datos');
    ws.getCell('A1').value = { formula: '_xlfn.TRANSLATE(B1:B3,"es")', result: 'Tornillo' } as ExcelJS.CellFormulaValue;
    const buf = (await x.xlsx.writeBuffer()) as ArrayBuffer;
    const { wb } = await readXlsx(buf, 'dinamico.xlsx');
    const { values, approx } = evaluateWorkbook(wb);
    expect(values[wb.sheets[0].id].A1).toBe('Tornillo');
    expect(approx.size).toBe(1);
  });
});

describe('COTIZACION in Excel', () => {
  it('goes as its value with a note that keeps the formula, and comes back as the formula', async () => {
    const wb = newWorkbook();
    const id = wb.sheets[0].id;
    wb.sheets[0].cells.A1 = { raw: '=COTIZACION("dolar"; "blue")', note: 'Para el cierre' };
    wb.sheets[0].cells.A2 = { raw: '=ENLACE("Dólar"; "dolar_blue")' };
    const buf = await writeXlsx(wb, { [id]: { A1: 1670, A2: { error: '#CARGANDO' } } });
    const x = new ExcelJS.Workbook();
    await x.xlsx.load(buf);
    const a1 = x.worksheets[0].getCell('A1');
    expect(a1.value).toBe(1670);
    expect(String(a1.note)).toMatch(/^=COTIZACION\("dolar"; "blue"\)\nValor traído/);
    expect(x.worksheets[0].getCell('A2').value).toEqual({ error: '#N/A' });
    const back = (await readXlsx(buf, 'cotizacion.xlsx')).wb.sheets[0].cells;
    expect(back.A1).toMatchObject({ raw: '=COTIZACION("dolar"; "blue")', note: 'Para el cierre' });
    expect(back.A2.raw).toBe('=ENLACE("Dólar"; "dolar_blue")');
  });
});

describe('Programas in Excel', () => {
  it('go as values with the formula in a note and the programs in a hidden sheet, and come back', async () => {
    const wb = newWorkbook();
    wb.programs = [programFrom(PROGRAM_TEMPLATES.find((t) => t.id === 'collatz')!, [])];
    wb.sheets[0].cells = { A1: { raw: '7' }, B1: { raw: '=COLLATZ(A1)' }, C1: { raw: '=COLLATZ(A1;"pasos")', fmt: { bold: true } } };
    const ev = evaluateWorkbook(wb);
    const buf = await writeXlsx(wb, ev.values, false, ev.spills);
    const x = new ExcelJS.Workbook();
    await x.xlsx.load(buf);
    const ws = x.worksheets[0];
    expect(ws.getCell('B1').value).toBe(7);
    expect(ws.getCell('B17').value).toBe(1);
    expect(ws.getCell('C1').value).toBe(16);
    expect(String(ws.getCell('B1').note)).toMatch(/^=COLLATZ\(A1\)\nValor calculado por un programa/);
    expect(x.getWorksheet('_CellsProgramas')?.state).toBe('veryHidden');
    const { wb: back, report } = await readXlsx(buf, 'programas.xlsx');
    expect(back.sheets.map((s) => s.name)).toEqual([wb.sheets[0].name]);
    expect(back.programs?.[0].name).toBe('COLLATZ');
    const cells = back.sheets[0].cells;
    expect(cells.B1.raw).toBe('=COLLATZ(A1)');
    expect(cells.B2).toBeUndefined();
    expect(report.kept.join(' ')).toMatch(/1 programa/);
    const again = evaluateWorkbook(back).values[back.sheets[0].id];
    expect(again.B17).toBe(1);
    expect(again.C1).toBe(16);
  });
});

describe('files from other programs', () => {
  it('opens a file saved by LibreOffice, using its saved results', async () => {
    const { wb, report } = await readXlsx(await fixture('libreoffice.xlsx'), 'libreoffice.xlsx');
    const ventas = wb.sheets[0];
    const { values } = evaluateWorkbook(wb);
    expect(values[ventas.id].D5).toBeCloseTo(1840);
    expect(ventas.cells.A8.note).toContain('Revisar antes del cierre');
    expect(ventas.layout?.merges).toEqual([{ r0: 11, c0: 0, r1: 12, c1: 2 }]);
    expect(report.lost.join(' ')).toMatch(/gráfico/);
  });
});

describe('writeXlsx', () => {
  it('round-trips everything Cells understands', async () => {
    const { wb } = await readXlsx(await fixture('completo.xlsx'), 'completo.xlsx');
    const buf = await writeXlsx(wb, evaluateWorkbook(wb).values);
    const { wb: again } = await readXlsx(buf, 'completo.xlsx');

    const a = wb.sheets[0];
    const b = again.sheets[0];
    expect(b.name).toBe(a.name);
    for (const key of Object.keys(a.cells)) {
      // Validation rules travel as Excel wrote them; ExcelJS may drop default flags, so compare the list.
      const strip = (c: typeof a.cells[string] | undefined) => c && { ...c, cached: undefined, validation: c.validation?.list };
      expect({ key, ...strip(b.cells[key]) }).toEqual({ key, ...strip(a.cells[key]) });
    }
    expect(b.layout?.merges).toEqual(a.layout?.merges);
    expect(b.layout?.frozen).toEqual(a.layout?.frozen);
    expect(b.layout?.colWidths).toEqual(a.layout?.colWidths);
    expect(b.layout?.rowHeights).toEqual(a.layout?.rowHeights);
    expect(b.layout?.hiddenCols).toEqual(a.layout?.hiddenCols);
    expect(b.layout?.conditional).toHaveLength(1);
    expect(again.names).toEqual(wb.names);
    // Excel gets the calculated results too, so it shows numbers before recalculating.
    expect(b.cells.D5.cached).toBeCloseTo(1840);
  });

  it('writes Spanish formulas the way Excel stores them', async () => {
    const { wb } = await readXlsx(await fixture('completo.xlsx'), 'x.xlsx');
    wb.sheets[0].cells.H1 = { raw: '=SUMA(B2:B4; 1)', fmt: { tint: 'green', numFmt: 'currency' } };
    const buf = await writeXlsx(wb, evaluateWorkbook(wb).values);
    const x = new ExcelJS.Workbook();
    await x.xlsx.load(buf);
    const h1 = x.worksheets[0].getCell('H1');
    expect(h1.formula).toBe('SUM(B2:B4, 1)');
    expect(h1.result).toBe(2741);
    expect(h1.numFmt).toBe('"$ "#,##0.00');
    expect((h1.fill as { fgColor?: { argb?: string } }).fgColor?.argb).toBe('FFE2EFDA');
  });

  it("keeps Excel's iterative calculation settings, both ways", async () => {
    expect(calcSettings('<workbook><calcPr calcId="191029" iterate="1" iterateCount="10000" iterateDelta="1E-10"/></workbook>')).toEqual({ on: true, maxIterations: 10000, maxChange: 1e-10 });
    expect(calcSettings('<workbook><calcPr calcId="191029"/></workbook>')).toBeUndefined();
    const { wb } = await readXlsx(await fixture('completo.xlsx'), 'x.xlsx');
    wb.calc = { on: true, maxIterations: 500, maxChange: 1e-6 };
    const buf = await writeXlsx(wb, evaluateWorkbook(wb).values);
    const xml = await (await JSZip.loadAsync(buf)).file('xl/workbook.xml')!.async('string');
    expect(calcSettings(xml)).toEqual({ on: true, maxIterations: 500, maxChange: 1e-6 });
    expect((await readXlsx(buf, 'y.xlsx')).wb.calc).toEqual({ on: true, maxIterations: 500, maxChange: 1e-6 });
  });

  it('carries units as the number format suffix, both ways', async () => {
    expect(formatWithUnit('0.00', 'kN')).toBe('0.00 "kN"');
    expect(unitFromFormat('#,##0.00 "kN·m"')).toEqual({ unit: 'kN·m', rest: '#,##0.00' });
    expect(unitFromFormat('0 "manzanas"')).toBeNull();
    const { wb } = await readXlsx(await fixture('completo.xlsx'), 'x.xlsx');
    wb.sheets[0].cells.H1 = { raw: '12', fmt: { unit: 'kN' } };
    wb.sheets[0].cells.H2 = { raw: '2.5', fmt: { unit: 'm', numFmtCode: '0.00' } };
    const buf = await writeXlsx(wb, evaluateWorkbook(wb).values);
    const x = new ExcelJS.Workbook();
    await x.xlsx.load(buf);
    expect(x.worksheets[0].getCell('H1').numFmt).toBe('General "kN"');
    const back = (await readXlsx(buf, 'y.xlsx')).wb.sheets[0].cells;
    expect(back.H1.fmt?.unit).toBe('kN');
    expect(back.H1.fmt?.numFmtCode).toBeUndefined();
    expect(back.H2.fmt).toMatchObject({ unit: 'm', numFmtCode: '0.00' });
  });
});

describe('pivot formulas in Excel', () => {
  it('AGRUPARPOR goes as _xlfn.GROUPBY with _xleta.SUM and comes back calculating', async () => {
    const wb = newWorkbook();
    const s = wb.sheets[0];
    Object.assign(s.cells, { A1: { raw: 'Zona' }, B1: { raw: 'Ventas' }, A2: { raw: 'Norte' }, B2: { raw: '3' }, A3: { raw: 'Sur' }, B3: { raw: '4' }, A4: { raw: 'Norte' }, B4: { raw: '5' }, D1: { raw: '=AGRUPARPOR(A1:A4; B1:B4; SUMA)' } });
    const ev = evaluateWorkbook(wb);
    const buf = await writeXlsx(wb, ev.values, false, ev.spills);
    const x = new ExcelJS.Workbook();
    await x.xlsx.load(buf);
    expect(x.worksheets[0].getCell('E2').value).toBe(8);
    expect((x.worksheets[0].getCell('D1').value as ExcelJS.CellFormulaValue).formula.replace(/ /g, '')).toBe('_xlfn.GROUPBY(A1:A4,B1:B4,_xleta.SUM)');
    const back = await readXlsx(buf, 'pivote.xlsx');
    const v = evaluateWorkbook(back.wb).values[back.wb.sheets[0].id];
    expect(v.E2).toBe(8);
    expect(v.D4).toBe('Total');
  });
});

describe('Sliders in Excel', () => {
  it('go as their number with the range in a note, and come back as sliders', async () => {
    const wb = newWorkbook();
    wb.sheets[0].cells.A1 = { raw: '=DESLIZADOR(2,5; 0; 10; 0,5; "ida y vuelta")', note: 'Carga' };
    wb.sheets[0].cells.A2 = { raw: '4', slider: { min: 0, max: 8, step: 1, mode: 'loop', seconds: 6 } };
    const buf = await writeXlsx(wb, evaluateWorkbook(wb).values);
    const x = new ExcelJS.Workbook();
    await x.xlsx.load(buf);
    const a1 = x.worksheets[0].getCell('A1');
    expect(a1.value).toBe(2.5);
    expect(String(a1.note)).toMatch(/^=DESLIZADOR\(2,5; 0; 10; 0,5; "ida y vuelta"\)\nDeslizador de Cells/);
    expect(x.worksheets[0].getCell('A2').value).toBe(4);
    // Changed in Excel: the number Excel has now is the slider's value.
    x.worksheets[0].getCell('A2').value = 7;
    const back = (await readXlsx(await x.xlsx.writeBuffer(), 'deslizador.xlsx')).wb.sheets[0].cells;
    expect(back.A1).toMatchObject({ raw: '=DESLIZADOR(2,5; 0; 10; 0,5; "ida y vuelta")', note: 'Carga' });
    expect(back.A2).toMatchObject({ raw: '7', slider: { min: 0, max: 8, step: 1, mode: 'loop', seconds: 6 } });
  });
});
