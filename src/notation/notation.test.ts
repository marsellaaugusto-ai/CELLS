import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook, type Workbook } from '../model/types';
import { copiedBlock } from './blocks';
import { notationOf } from './notation';
import { proposeFromHeader } from './naming';

function book(raw: Record<string, string>, vars?: Workbook['vars']): Workbook {
  const wb = newWorkbook('Prueba');
  wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
  if (vars) wb.vars = Object.fromEntries(Object.entries(vars).map(([k, v]) => [`${wb.sheets[0].id}!${k}`, v]));
  return wb;
}

/** The LaTeX without the hover/right-click wrappers (\\htmlData{…}{X} → X), to compare by eye. */
function plain(tex: string): string {
  const out: string[] = [];
  let i = 0;
  const group = (from: number) => {
    // The index just past the {…} group that starts at `from`.
    let depth = 0, k = from;
    do {
      if (tex[k] === '{') depth++;
      else if (tex[k] === '}') depth--;
      k++;
    } while (depth > 0);
    return k;
  };
  while (i < tex.length) {
    const m = /^\\html(Data|Class)\{/.exec(tex.slice(i));
    if (m) {
      const afterKey = group(i + m[0].length - 1);
      const end = group(afterKey);
      out.push(plain(tex.slice(afterKey + 1, end - 1)));
      i = end;
    } else out.push(tex[i++]);
  }
  return out.join('');
}

const notation = (wb: Workbook, key: string, level: 'cells' | 'names') => notationOf(wb, evaluateWorkbook(wb).values, wb.sheets[0], key, level)!;

/** A price list: quantity × price copied down E2:E4, and a total. */
const prices = () =>
  book({
    C1: 'Cantidad', D1: 'Precio unitario ($)', E1: 'Total',
    C2: '2', D2: '10', E2: '=C2*D2',
    C3: '3', D3: '20', E3: '=C3*D3',
    C4: '1', D4: '50', E4: '=C4*D4',
    E5: '=SUM(E2:E4)',
  });

/** The chimney wall: interior temperatures are the mean of their four neighbours. */
function wall(): Workbook {
  const raw: Record<string, string> = {};
  for (let r = 1; r <= 5; r++) for (const c of 'ABCDE') raw[`${c}${r}`] = r === 1 || c === 'A' ? '300' : '20';
  for (let r = 2; r <= 4; r++)
    for (const [i, c] of ['B', 'C', 'D'].entries()) {
      const prev = 'ABCDE'[i], next = 'ABCDE'[i + 2];
      raw[`${c}${r}`] = `=(${prev}${r}+${next}${r}+${c}${r - 1}+${c}${r + 1})/4`;
    }
  return book(raw);
}

describe('copiedBlock', () => {
  it('finds a formula copied down a column', () => {
    const wb = prices();
    expect(copiedBlock(wb.sheets[0], 'E3')).toEqual({ rect: { r0: 1, r1: 3, c0: 4, c1: 4 }, alongRows: true, alongCols: false });
    expect(copiedBlock(wb.sheets[0], 'E5')).toBeNull();
  });

  it('finds a 2D field', () => {
    const b = copiedBlock(wall().sheets[0], 'C3')!;
    expect(b).toEqual({ rect: { r0: 1, r1: 3, c0: 1, c1: 3 }, alongRows: true, alongCols: true });
  });
});

describe('notationOf', () => {
  it('writes the formula with addresses at the cells level', () => {
    expect(plain(notation(prices(), 'E3', 'cells').tex)).toBe('\\mathrm{E3} = \\mathrm{C3} \\cdot \\mathrm{D3}');
  });

  it('writes a copied formula with names and an index i over the rows', () => {
    const n = notation(prices(), 'E3', 'names');
    expect(plain(n.tex)).toBe('{\\mathrm{Total}}_{i} = {\\mathrm{Cantidad}}_{i} \\cdot {\\mathrm{Precio}}_{i}');
    expect(n.indexNote).toContain('i = 2 … 4');
    // Read from the headers: shown, but waiting for the person to confirm them.
    expect(n.proposed.map((p) => p.symbol)).toEqual(['Total', 'Cantidad', 'Precio']);
    // Hovering a symbol lights up its cell.
    expect(n.symbols.find((s) => s.name?.symbol === 'Precio')!.keys).toEqual(['D3']);
  });

  it('uses confirmed names from the dictionary', () => {
    const wb = prices();
    wb.vars = { [`${wb.sheets[0].id}!col:D`]: { symbol: 'p' } };
    const n = notation(wb, 'E2', 'names');
    expect(plain(n.tex)).toContain('{p}_{i}');
    expect(n.proposed.map((p) => p.symbol)).not.toContain('p');
  });

  it('writes a sum over a column with Σ', () => {
    // The sum cell and the column share the header "Total": the single cell carries its address.
    expect(plain(notation(prices(), 'E5', 'names').tex)).toBe('{\\mathrm{Total}}_{\\mathrm{E5}} = \\sum_{k=2}^{4} {\\mathrm{Total}}_{k}');
  });

  it('writes the wall as a field with indices i (rows) and j (columns)', () => {
    const n = notation(wall(), 'C3', 'names');
    const T = '\\mathrm{[B2{:}D4]}';
    expect(plain(n.tex)).toBe(`{${T}}_{i,j} = \\frac{{${T}}_{i,j-1} + {${T}}_{i,j+1} + {${T}}_{i-1,j} + {${T}}_{i+1,j}}{4}`);
    expect(n.indexNote).toBe('i = 2 … 4 (filas) · j = B … D (columnas) · fórmula copiada en B2:D4 (9 celdas)');
  });

  it('uses the name given to the field', () => {
    const wb = wall();
    wb.vars = { [`${wb.sheets[0].id}!blk:B2:D4`]: { symbol: 'T' } };
    expect(plain(notation(wb, 'B2', 'names').tex)).toMatch(/^\{T\}_\{i,j\} = /);
  });
});

describe('proposeFromHeader', () => {
  it('reads a short name from a header', () => {
    expect(proposeFromHeader('b (m)')).toBe('b');
    expect(proposeFromHeader('Precio unitario ($)')).toBe('Precio');
    expect(proposeFromHeader('de la')).toBeNull();
  });
});
