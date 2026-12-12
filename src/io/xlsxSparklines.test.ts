import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { readXlsx, writeXlsx } from './xlsx';
import { parseSparklines } from './xlsxSparklines';

describe('minigráficos in .xlsx', () => {
  it('go out as Excel sparklines and come back', async () => {
    const wb = newWorkbook('Ventas');
    const sheet = wb.sheets[0];
    for (let r = 1; r <= 3; r++) for (let c = 1; c <= 6; c++) sheet.cells[`${'ABCDEFG'[c]}${r}`] = { raw: String(r * c - 4) };
    sheet.layout = {
      sparklines: [
        { id: 'a', type: 'column', data: 'B1:G3', at: 'H1:H3', color: '#2a9d55', marks: { negative: true } },
        { id: 'b', type: 'line', data: 'B1:G1', at: 'I1', marks: { high: true, low: true } },
      ],
    };
    const buf = await writeXlsx(wb, evaluateWorkbook(wb).values);
    const zip = await JSZip.loadAsync(buf);
    const xml = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
    expect(xml).toContain('<x14:sparklineGroup type="column" displayEmptyCellsAs="gap" negative="1">');
    expect(xml).toContain("<xm:f>&apos;Hoja 1&apos;!B2:G2</xm:f><xm:sqref>H2</xm:sqref>".replace(/&apos;/g, "'"));
    expect(xml.indexOf('<extLst>')).toBeGreaterThan(xml.lastIndexOf('</sheetData>'));

    const { wb: back, report } = await readXlsx(buf, 'ventas.xlsx');
    const groups = back.sheets[0].layout!.sparklines!;
    expect(groups.map(({ id: _id, ...g }) => g)).toEqual([ // eslint-disable-line @typescript-eslint/no-unused-vars
      { type: 'column', color: '#2a9d55', marks: { negative: true }, data: 'B1:G3', at: 'H1:H3' },
      { type: 'line', color: '#1f77d0', marks: { high: true, low: true }, data: 'B1:G1', at: 'I1' },
    ]);
    expect(report.kept.join(' ')).toContain('2 grupos de minigráficos');
  });

  it('splits an Excel group whose sparklines do not line up', () => {
    const xml = `<x14:sparklineGroup type="stacked"><x14:colorSeries rgb="FF376092"/><x14:sparklines>
      <x14:sparkline><xm:f>Hoja1!$A$1:$C$1</xm:f><xm:sqref>E5</xm:sqref></x14:sparkline>
      <x14:sparkline><xm:f>Hoja1!A9:C9</xm:f><xm:sqref>F2</xm:sqref></x14:sparkline>
    </x14:sparklines></x14:sparklineGroup>`;
    const groups = parseSparklines(xml);
    expect(groups.map((g) => [g.type, g.data, g.at, g.color])).toEqual([
      ['winloss', 'A1:C1', 'E5', '#376092'],
      ['winloss', 'A9:C9', 'F2', '#376092'],
    ]);
  });
});
