import { describe, expect, it } from 'vitest';
import { newWorkbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';
import { complexValue, polyText } from './matrixFunctions';

/** Calculates `formula` in Z1 next to `cells`; returns the sheet's values (a spill fills Z1, AA1…). */
function sheet(formula: string, cells: Record<string, string> = {}) {
  const wb = newWorkbook();
  wb.sheets[0].cells = Object.fromEntries(Object.entries({ ...cells, Z1: formula }).map(([k, v]) => [k, { raw: v }]));
  return evaluateWorkbook(wb).values[wb.sheets[0].id];
}
const calc = (formula: string, cells?: Record<string, string>) => sheet(formula, cells).Z1;

// A = [[2,1],[1,2]] (symmetric, eigenvalues 3 and 1); R = a 90° rotation; J = a Jordan block.
const A = { A1: '2', B1: '1', A2: '1', B2: '2' };
const R = { A1: '0', B1: '-1', A2: '1', B2: '0' };
const J = { A1: '2', B1: '1', C1: '0', A2: '0', B2: '2', C2: '1', A3: '0', B3: '0', C3: '2' };

describe('matrix properties in the sheet', () => {
  it('rank, nullity, trace, norm', () => {
    const S = { A1: '1', B1: '2', A2: '2', B2: '4' };
    expect(calc('=RANGO.MATRIZ(A1:B2)', S)).toBe(1);
    expect(calc('=NULIDAD(A1:B2)', S)).toBe(1);
    expect(calc('=TRAZA(A1:B2)', A)).toBe(4);
    expect(calc('=NORMA.MATRIZ(A1:B2)', A)).toBeCloseTo(Math.sqrt(10));
    expect(calc('=MDETERM(A1:B2)', A)).toBeCloseTo(3);
  });

  it('eigenvalues spill down a column; complex ones read like Excel (i, -i)', () => {
    const v = sheet('=AUTOVALORES(A1:B2)', A);
    expect([v.Z1, v.Z2]).toEqual([3, 1]);
    const w = sheet('=AUTOVALORES(A1:B2)', R);
    expect([w.Z1, w.Z2]).toEqual(['i', '-i']);
  });

  it('characteristic and minimal polynomials, as coefficients or as text', () => {
    const p = sheet('=POLI.CARACTERISTICO(A1:B2)', A);
    expect([p.Z1, p.AA1, p.AB1]).toEqual([1, -4, 3]); // det(A − λI) = λ² − 4λ + 3
    expect(calc('=POLI.CARACTERÍSTICO(A1:C3;VERDADERO)', J)).toBe('-λ³ + 6λ² - 12λ + 8');
    expect(calc('=POLI.MINIMAL(A1:B2;VERDADERO)', A)).toBe('λ² - 4λ + 3');
    expect(calc('=POLI.MINIMAL(A1:C3;VERDADERO)', J)).toBe('λ³ - 6λ² + 12λ - 8');
  });

  it('Jordan form, signature, kernel, echelon form, identity, powers', () => {
    const j = sheet('=FORMA.JORDAN(A1:B2)', A);
    expect([j.Z1, j.AA1, j.Z2, j.AA2]).toEqual([3, 0, 0, 1]);
    const s = sheet('=SIGNATURA(A1:B2)', { A1: '1', B1: '0', A2: '0', B2: '-1' });
    expect([s.Z1, s.AA1, s.AB1]).toEqual([1, 1, 0]);
    expect(calc('=SIGNATURA(A1:B2)', { A1: '1', B1: '2', A2: '3', B2: '4' })).toEqual({ error: '#VALUE!' });
    const k = sheet('=NUCLEO(A1:B2)', { A1: '1', B1: '2', A2: '2', B2: '4' });
    expect([k.Z1, k.Z2]).toEqual([-2, 1]);
    const e = sheet('=ESCALONADA(A1:C2)', { A1: '1', B1: '2', C1: '3', A2: '4', B2: '5', C2: '6' });
    expect([e.Z1, e.AA1, e.AB1, e.Z2, e.AA2, e.AB2]).toEqual([1, 0, -1, 0, 1, 2]);
    const i = sheet('=MATRIZ.UNIDAD(2)');
    expect([i.Z1, i.AA1, i.Z2, i.AA2]).toEqual([1, 0, 0, 1]);
    const f = sheet('=MPOTENCIA(A1:B2;10)', { A1: '1', B1: '1', A2: '1', B2: '0' });
    expect(f.AA1).toBe(55);
  });

  it('yes/no properties', () => {
    expect(calc('=ES.SIMETRICA(A1:B2)', A)).toBe(true);
    expect(calc('=ES.DEF.POSITIVA(A1:B2)', A)).toBe(true);
    expect(calc('=ES.ORTOGONAL(A1:B2)', R)).toBe(true);
    expect(calc('=ES.INVERTIBLE(A1:B2)', { A1: '1', B1: '2', A2: '2', B2: '4' })).toBe(false);
    expect(calc('=ES.DIAGONALIZABLE(A1:C3)', J)).toBe(false);
    expect(calc('=ES.DIAGONALIZABLE(A1:B2)', R)).toBe(true);
  });

  it('solves K·u = F in the sheet, one unknown per cell', () => {
    // 2x + y = 5, x + 3y = 10 → x = 1, y = 3
    const cells = { A1: '2', B1: '1', A2: '1', B2: '3', C1: '5', C2: '10' };
    expect(calc('=INDICE(MMULT(MINVERSA(A1:B2);C1:C2);1;1)', cells)).toBeCloseTo(1);
    expect(calc('=INDICE(MMULT(MINVERSA(A1:B2);C1:C2);2;1)', cells)).toBeCloseTo(3);
    expect(calc('=MINVERSA(A1:B2)', { A1: '1', B1: '2', A2: '2', B2: '4' })).toEqual({ error: '#NUM!' });
  });

  it('a non-square matrix where a square one is needed is #VALUE!', () => {
    expect(calc('=TRAZA(A1:C2)', { A1: '1', B1: '2', C1: '3', A2: '4', B2: '5', C2: '6' })).toEqual({ error: '#VALUE!' });
  });
});

describe('conics and linear systems in the sheet', () => {
  // 5x² − 6xy + 5y² = 8: an ellipse turned 45°, centre (0; 0), semi-axes 2 and 1.
  const E = { A1: '5', B1: '-3', C1: '0', A2: '-3', B2: '5', C2: '0', A3: '0', B3: '0', C3: '-8' };
  it('type, centre and reduced equation of a conic', () => {
    expect(calc('=TIPO.CONICA(A1:C3)', E)).toBe('Elipse');
    const c = sheet('=CENTRO.CÓNICA(A1:C3)', E);
    expect([c.Z1, c.AA1]).toEqual([0, 0]);
    expect(calc('=CONICA.REDUCIDA(A1:C3)', E)).toBe("8x'² + 2y'² − 8 = 0");
    // y = x² has no centre.
    const P = { A1: '1', B1: '0', C1: '0', A2: '0', B2: '0', C2: '-0.5', A3: '0', B3: '-0.5', C3: '0' };
    expect(calc('=TIPO.CONICA(A1:C3)', P)).toBe('Parábola');
    expect(calc('=CENTRO.CONICA(A1:C3)', P)).toEqual({ error: '#NUM!' });
    expect(calc('=TIPO.CONICA(A1:B2)', A)).toEqual({ error: '#VALUE!' });
  });

  it('Rouché–Frobenius: one solution, infinitely many, none', () => {
    // 2x + y = 5, x − y = 1 → (2; 1)
    const one = { A1: '2', B1: '1', A2: '1', B2: '-1', C1: '5', C2: '1' };
    expect(calc('=CLASIFICAR.SISTEMA(A1:B2;C1:C2)', one)).toBe('Compatible determinado: una única solución (rg A = 2, rg [A|b] = 2, 2 incógnitas)');
    const x = sheet('=RESOLVER.SISTEMA(A1:B2;C1:C2)', one);
    expect([x.Z1, x.Z2]).toEqual([2, 1]);
    // The augmented matrix alone works too.
    expect(calc('=CLASIFICAR.SISTEMA(A1:C2)', one)).toMatch(/^Compatible determinado/);
    const many = { A1: '1', B1: '1', A2: '2', B2: '2', C1: '3', C2: '6' };
    expect(calc('=CLASIFICAR.SISTEMA(A1:B2;C1:C2)', many)).toMatch(/^Compatible indeterminado: 1 parámetro libre/);
    const none = { A1: '1', B1: '1', A2: '1', B2: '1', C1: '3', C2: '4' };
    expect(calc('=CLASIFICAR.SISTEMA(A1:B2;C1:C2)', none)).toMatch(/^Incompatible/);
    expect(calc('=RESOLVER.SISTEMA(A1:B2;C1:C2)', none)).toEqual({ error: '#NUM!' });
  });
});

describe('text forms', () => {
  it('writes complex numbers and polynomials', () => {
    expect(complexValue({ re: 3, im: 2 })).toBe('3+2i');
    expect(complexValue({ re: 0.5, im: -1 })).toBe('0.5-i');
    expect(complexValue({ re: 4, im: 0 })).toBe(4);
    expect(polyText([1, 0, -1])).toBe('λ² - 1');
    expect(polyText([-1, 6, -11, 6])).toBe('-λ³ + 6λ² - 11λ + 6');
  });
});
