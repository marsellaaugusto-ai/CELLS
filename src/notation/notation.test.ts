import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook, type Workbook } from '../model/types';
import { copiedBlock } from './blocks';
import { notationOf, type Level, type VarStyle } from './notation';
import { stepVariable } from './patterns';
import { proposeFromHeader } from './naming';
import { formulaTex } from './tex';
import { parseFormula } from '../equations/parse';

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

const notation = (wb: Workbook, key: string, level: Level, vars?: VarStyle) => notationOf(wb, evaluateWorkbook(wb).values, wb.sheets[0], key, level, { vars })!;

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
    expect(copiedBlock(wb.sheets[0], 'E3')).toEqual({ rect: { r0: 1, r1: 3, c0: 4, c1: 4 }, alongRows: true, alongCols: false, breaks: [] });
    expect(copiedBlock(wb.sheets[0], 'E5')).toBeNull();
  });

  it('finds a 2D field', () => {
    const b = copiedBlock(wall().sheets[0], 'C3')!;
    expect(b).toEqual({ rect: { r0: 1, r1: 3, c0: 1, c1: 3 }, alongRows: true, alongCols: true, breaks: [] });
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

describe('copiedBlock breaks', () => {
  it('reports a cell that breaks the pattern of its column', () => {
    const wb = prices();
    wb.sheets[0].cells.E3 = { raw: '=C3*D3*1.21' }; // someone added VAT to just one row
    expect(copiedBlock(wb.sheets[0], 'E2')!.breaks).toEqual(['E3']);
    wb.sheets[0].cells.E3 = { raw: '360' }; // or typed the number by hand
    expect(copiedBlock(wb.sheets[0], 'E4')!.breaks).toEqual(['E3']);
  });
});

describe('variables by name or by cell', () => {
  it('keeps the indices and shows the cells instead of the names', () => {
    expect(plain(notation(prices(), 'E3', 'names', 'cells').tex)).toBe('{\\mathrm{E}}_{i} = {\\mathrm{C}}_{i} \\cdot {\\mathrm{D}}_{i}');
    expect(notation(prices(), 'E3', 'names', 'cells').proposed).toEqual([]);
  });
});

/** A column of formulas from row 2 to 6, the same formula copied down. */
function column(cells: Record<string, string>, copy: Record<string, (r: number) => string>): Workbook {
  const raw: Record<string, string> = { ...cells };
  for (let r = 2; r <= 6; r++) for (const [col, f] of Object.entries(copy)) raw[`${col}${r}`] = f(r);
  return book(raw);
}

describe('recognized patterns (level math)', () => {
  const math = (wb: Workbook, key: string) => notation(wb, key, 'math');

  it('reads the wall as Laplace', () => {
    const n = math(wall(), 'C3');
    expect(n.interpretation!.title).toContain('Laplace');
    expect(plain(n.tex)).toBe('\\nabla^2 \\mathrm{[B2{:}D4]} = \\frac{\\partial^2 \\mathrm{[B2{:}D4]}}{\\partial x^2} + \\frac{\\partial^2 \\mathrm{[B2{:}D4]}}{\\partial y^2} \\approx 0');
    expect(plain(n.discrete!)).toMatch(/_\{i,j\} = \\frac/);
    // Hovering T lights up the whole field.
    expect(n.symbols.find((s) => s.keys.length === 9)).toBeTruthy();
  });

  it('reads a forward difference as a derivative, named after the step', () => {
    const wb = column({ A1: 'Altura h (m)', B1: 'Pendiente', H1: 'Δx', H2: '0.5' }, { A: (r) => String(r * r), B: (r) => `=(A${r + 1}-A${r})/$H$2` });
    wb.vars = { [`${wb.sheets[0].id}!H2`]: { symbol: 'Δx' } };
    const n = math(wb, 'B3');
    expect(n.interpretation!.title).toBe('Derivada · diferencia adelante');
    expect(plain(n.tex)).toBe('{\\mathrm{Pendiente}}_{i} \\approx \\frac{d h}{d x}');
  });

  it('reads a central difference over 2h', () => {
    const wb = column({ H2: '0.1' }, { A: (r) => String(r), B: (r) => `=(A${r + 1}-A${r - 1})/(2*$H$2)` });
    expect(math(wb, 'B3').interpretation!.title).toBe('Derivada · diferencia centrada');
  });

  it('reads a second difference over h²', () => {
    const wb = column({ H2: '0.1' }, { A: (r) => String(r), B: (r) => `=(A${r + 1}-2*A${r}+A${r - 1})/$H$2^2` });
    expect(math(wb, 'B3').interpretation!.kind).toBe('second-derivative');
  });

  it('reads one column over another as dY/dX', () => {
    const wb = column({ A1: 'x', B1: 'y' }, { A: (r) => String(r), B: (r) => String(r * r), C: (r) => `=(B${r + 1}-B${r})/(A${r + 1}-A${r})` });
    const n = math(wb, 'C3');
    expect(n.interpretation!.kind).toBe('derivative-of');
    expect(plain(n.tex)).toContain('\\frac{d y}{d x}');
  });

  it('reads an explicit Euler step', () => {
    const wb = column({ E1: 'dt', E2: '0.1', B1: '20' }, { B: (r) => `=B${r - 1}+$E$2*(-0.5*B${r - 1})` });
    wb.vars = { [`${wb.sheets[0].id}!E2`]: { symbol: 'dt' } };
    const n = math(wb, 'B4');
    expect(n.interpretation!.kind).toBe('euler');
    expect(plain(n.tex)).toBe('\\frac{d \\mathrm{B}}{d t} \\approx -0{,}5 \\cdot {\\mathrm{B}}_{i-1}');
  });

  it('reads trapezoids as an integral', () => {
    const wb = column({ C1: '0' }, { A: (r) => String(r), B: (r) => String(r * 2), C: (r) => `=C${r - 1}+(B${r}+B${r - 1})/2*(A${r}-A${r - 1})` });
    expect(math(wb, 'C4').interpretation!.title).toBe('Integral · regla de los trapecios');
  });

  it('reads a running sum', () => {
    const wb = column({ C1: '0' }, { A: (r) => String(r), C: (r) => `=C${r - 1}+A${r}` });
    expect(math(wb, 'C4').interpretation!.kind).toBe('running-sum');
  });

  it('leaves anything else at the level of names', () => {
    const n = math(prices(), 'E3');
    expect(n.interpretation).toBeNull();
    expect(plain(n.tex)).toBe(plain(notation(prices(), 'E3', 'names').tex));
  });
});

describe('stepVariable', () => {
  it('reads the variable of a step', () => {
    expect(stepVariable('Δx', 'x')).toBe('x');
    expect(stepVariable('dt', 'x')).toBe('t');
    expect(stepVariable('delta_t', 'x')).toBe('t');
    expect(stepVariable('h', 'x')).toBe('x');
  });
});

describe('matrices', () => {
  const M = { A1: '2', B1: '1', A2: '1', B2: '3', D1: '5', D2: '7' };
  const write = (raw: Record<string, string>, key: string, vars?: Workbook['vars'], level: Level = 'names') => {
    const wb = book(raw, vars);
    const ev = evaluateWorkbook(wb);
    const s = wb.sheets[0];
    return plain(notationOf(wb, ev.values, s, key, level, { spill: ev.spills[s.id]?.[key] })!.tex);
  };

  it('writes a named matrix in bold, and the cell that spills it as the whole result', () => {
    const tex = write({ ...M, F1: '=MMULT(MINVERSA(A1:B2);D1:D2)' }, 'F1', { 'blk:A1:B2': { symbol: 'A' }, 'col:D': { symbol: 'b' }, 'blk:F1:F2': { symbol: 'x' } });
    expect(tex).toBe('\\boldsymbol{x} = {\\boldsymbol{A}}^{-1}\\,\\boldsymbol{b}');
  });

  it('a transpose spills into a block named by its address until it gets a name', () => {
    const tex = write({ ...M, F1: '=TRANSPONER(A1:B2)' }, 'F1', { 'blk:A1:B2': { symbol: 'A' } });
    expect(tex).toBe('\\mathbf{[F1{:}G2]} = {\\boldsymbol{A}}^{\\mathsf{T}}');
  });

  it('shows the spilled range at the cells level', () => {
    expect(write({ ...M, F1: '=A1:B2*2' }, 'F1', undefined, 'cells')).toBe('\\mathrm{F1{:}G2} = \\mathrm{A1{:}B2} \\cdot 2');
  });

  it('a row of a named matrix, read by a formula copied down, is B_{i,k} in a sum', () => {
    const raw = { A1: '1', B1: '2', C1: '3', A2: '4', B2: '5', C2: '6', E1: '7', F1: '8', G1: '9', H1: '=SUMAPRODUCTO(A1:C1;$E$1:$G$1)', H2: '=SUMAPRODUCTO(A2:C2;$E$1:$G$1)' };
    const tex = write(raw, 'H2', { 'blk:A1:C2': { symbol: 'B' }, 'blk:E1:G1': { symbol: 'u' }, 'col:H': { symbol: 'y' } });
    expect(tex).toBe('{y}_{i} = \\sum_{k=1}^{3} {B}_{i,k} \\cdot {u}_{k}');
  });
});

describe('«como en la planilla»: functions as the cell writes them', () => {
  const w = { ref: (n: { key: string }) => n.key, range: (n: { from: string; to: string }) => `${n.from}{:}${n.to}` };
  const tex = (f: string, style?: 'libro' | 'planilla') => formulaTex(parseFormula(f), w as never, style);
  it('Spanish names and semicolons, a / b inline', () => {
    expect(tex('=SQRT(A1)/B1', 'planilla')).toBe('\\operatorname{RAIZ}\\left(A1\\right) / B1');
    expect(tex('=IF(A1>0;MINVERSE(B1:C2);0)', 'planilla')).toBe('\\operatorname{SI}\\left(A1 > 0;\\ \\operatorname{MINVERSA}\\left(B1{:}C2\\right);\\ 0\\right)');
  });
  it('the textbook stays the default', () => {
    expect(tex('=SQRT(A1)/B1')).toBe('\\frac{\\sqrt{A1}}{B1}');
  });
});
