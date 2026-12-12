import { describe, expect, it } from 'vitest';
import { newWorkbook, type Sheet } from '../model/types';
import { applyEdit } from '../state/workbook';
import { fillPart, joinParts, splitParts } from './headerFooter';
import { lineSpan, paginate, usedRect } from './pages';
import { printDocument, renderPages } from './render';
import { readSetup, setupPatch } from './setup';

/** A sheet with `rows` × `cols` numbers from A1. */
function grid(rows: number, cols: number, layout?: Sheet['layout']): Sheet {
  let wb = newWorkbook('Libro');
  const id = wb.sheets[0].id;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) wb = applyEdit(wb, { type: 'setCell', sheetId: id, key: `${String.fromCharCode(65 + c)}${r + 1}`, raw: String(r * cols + c) });
  return { ...wb.sheets[0], layout };
}
const valuesOf = (s: Sheet) => Object.fromEntries(Object.entries(s.cells).map(([k, c]) => [k, Number(c.raw)]));

describe('page setup', () => {
  it('fills in Excel defaults and keeps unknown keys when changed', () => {
    const s = readSetup(undefined);
    expect(s.paper.name).toBe('A4');
    expect(s.margins.left).toBe(0.7);
    expect(s.fit).toBeNull();
    const patch = setupPatch({ pageSetup: { horizontalDpi: 300 } }, { orientation: 'landscape', printArea: '' }, { oddFooter: 'Página &P' });
    expect(patch.pageSetup).toEqual({ horizontalDpi: 300, orientation: 'landscape' });
    expect(readSetup(patch).landscape).toBe(true);
    expect(readSetup(patch).footer).toBe('Página &P');
  });

  it('reads title rows and columns', () => {
    expect(lineSpan('$1:$2', 'rows')).toEqual([0, 1]);
    expect(lineSpan('B:C', 'cols')).toEqual([1, 2]);
    expect(lineSpan('x', 'rows')).toEqual([]);
  });
});

describe('pagination', () => {
  it('finds the used block', () => {
    expect(usedRect(grid(3, 2))).toEqual({ r0: 0, c0: 0, r1: 2, c1: 1 });
  });

  it('cuts a long sheet into pages, down then across, repeating the titles', () => {
    // A4 portrait inside normal margins: 6.87 in × 10.19 in → 659 × 978 px; rows of 20 px.
    const s = grid(120, 8);
    const pag = paginate(s, valuesOf(s), readSetup(undefined));
    expect(pag.scale).toBe(1);
    expect(pag.across).toBe(2); // 8 columns of 112 px
    expect(pag.down).toBe(3); // 48 rows per page
    expect(pag.pages).toHaveLength(6);
    expect(pag.pages[1].rows[0]).toBe(48); // the second page goes down
    const titled = paginate(s, valuesOf(s), readSetup({ pageSetup: { printTitlesRow: '1:1' } }));
    expect(titled.pages[1].titleRows).toEqual([0]);
    expect(titled.pages[0].rows[0]).toBe(1);
  });

  it('shrinks to fit the pages asked for', () => {
    const s = grid(120, 8);
    const pag = paginate(s, valuesOf(s), readSetup({ pageSetup: { fitToPage: true, fitToWidth: 1, fitToHeight: 0 } }));
    expect(pag.across).toBe(1);
    expect(pag.scale).toBeLessThan(0.75);
    const one = paginate(s, valuesOf(s), readSetup({ pageSetup: { fitToPage: true, fitToWidth: 1, fitToHeight: 1 } }));
    expect(one.pages).toHaveLength(1);
  });

  it('prints only the print area and leaves hidden rows out', () => {
    const s = grid(10, 4, { hiddenRows: [2] });
    const pag = paginate(s, valuesOf(s), readSetup({ hiddenRows: [2], pageSetup: { printArea: 'B2:C5' } }));
    expect(pag.pages).toHaveLength(1);
    expect(pag.pages[0].cols).toEqual([1, 2]);
    expect(pag.pages[0].rows).toEqual([1, 3, 4]);
  });
});

describe('header and footer', () => {
  it('splits and fills Excel codes', () => {
    const p = splitParts('&L&"Arial,Bold"&12Informe&CPágina &P de &N&R&D');
    expect(p).toEqual({ left: 'Informe', center: 'Página &P de &N', right: '&D' });
    expect(fillPart(p.center, { page: 2, pages: 5, sheet: 'H', book: 'B', now: new Date(2026, 0, 15) })).toBe('Página 2 de 5');
    expect(joinParts({ left: '', center: '&A', right: '' })).toBe('&C&A');
  });
});

describe('rendering', () => {
  it('draws each page with its cells, format and footer', () => {
    let wb = newWorkbook('Ventas');
    const id = wb.sheets[0].id;
    wb = applyEdit(wb, { type: 'setCell', sheetId: id, key: 'A1', raw: 'Total <neto>' });
    wb = applyEdit(wb, { type: 'setCell', sheetId: id, key: 'B1', raw: '1234.5' });
    wb = applyEdit(wb, { type: 'format', sheetId: id, rect: { r0: 0, c0: 1, r1: 0, c1: 1 }, patch: { bold: true, numFmtCode: '#,##0.00' } } as never);
    const sheet = wb.sheets[0];
    const setup = readSetup({ headerFooter: { oddFooter: '&CPágina &P de &N' } });
    const values = { A1: 'Total <neto>', B1: 1234.5 };
    const pag = paginate(sheet, values, setup);
    const html = renderPages({ sheet, values, setup, pag, book: 'Ventas' });
    expect(html).toHaveLength(1);
    expect(html[0]).toContain('Total &lt;neto&gt;');
    expect(html[0]).toContain('Página 1 de 1');
    const doc = printDocument({ sheet, values, setup, pag, book: 'Ventas' }, 'Ventas');
    expect(doc).toContain('@page { size: A4 portrait');
  });
});
