import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { filteredRows } from '../model/autoFilter';
import { readXlsx, writeXlsx } from './xlsx';
import { parseAutoFilter } from './xlsxFilters';

describe('filtros in .xlsx', () => {
  it('go out with the values each column shows and the rows hidden, and come back', async () => {
    const wb = newWorkbook('Ventas');
    const sheet = wb.sheets[0];
    const rows = [['Zona', 'Ventas'], ['Norte', '1200'], ['Sur', '800'], ['', '300'], ['Este & Oeste', '700']];
    rows.forEach((row, r) => row.forEach((v, c) => v && (sheet.cells[`${'AB'[c]}${r + 1}`] = { raw: v })));
    sheet.layout = { autoFilter: { ref: { r0: 0, c0: 0, r1: 4, c1: 1 }, cols: { 0: { hide: ['Norte'] } } } };
    const buf = await writeXlsx(wb, evaluateWorkbook(wb).values);
    const zip = await JSZip.loadAsync(buf);
    const xml = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
    expect(xml).toContain('<autoFilter ref="A1:B5"><filterColumn colId="0"><filters blank="1"><filter val="Este &amp; Oeste"/><filter val="Sur"/></filters></filterColumn></autoFilter>');
    expect(xml).toMatch(/<row r="2"[^>]*hidden="1"/);

    const { wb: back, report } = await readXlsx(buf, 'ventas.xlsx');
    const s = back.sheets[0];
    expect(s.layout!.autoFilter).toEqual({ ref: { r0: 0, c0: 0, r1: 4, c1: 1 }, cols: { 0: { show: ['Este & Oeste', 'Sur', ''] } } });
    // The row comes back hidden by the filter, not by hand.
    expect(s.layout!.hiddenRows ?? []).toEqual([]);
    expect([...filteredRows(s, evaluateWorkbook(back).values[s.id], s.layout!.autoFilter)]).toEqual([1]);
    expect(report.kept.join(' ')).toContain('1 hoja con filtros');
  });

  it('reads a filter with no columns, and numbers kept by Excel', () => {
    expect(parseAutoFilter('<sheetData/><autoFilter ref="$B$2:$D$9"/>')).toEqual({ ref: { r0: 1, c0: 1, r1: 8, c1: 3 } });
    expect(parseAutoFilter('<autoFilter ref="B2:D9"><filterColumn colId="2"><filters><filter val="1.5"/></filters></filterColumn><filterColumn colId="0"><top10 val="3"/></filterColumn></autoFilter>')).toEqual({
      ref: { r0: 1, c0: 1, r1: 8, c1: 3 },
      cols: { 3: { show: ['1.5'] } },
    });
  });
});
