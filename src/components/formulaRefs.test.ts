import { describe, expect, it } from 'vitest';
import { formulaRefs, onSheet, refText } from './formulaRefs';

describe('formulaRefs', () => {
  it('finds cells, ranges, whole columns and rows, with their place in the text', () => {
    const refs = formulaRefs('=C2*$D$2+SUMA(E2:E4)+SUMA(B:B)+SUMA(3:5)');
    expect(refs.map((r) => '=C2*$D$2+SUMA(E2:E4)+SUMA(B:B)+SUMA(3:5)'.slice(r.from, r.to))).toEqual(['C2', '$D$2', 'E2:E4', 'B:B', '3:5']);
    expect(refs[2].rect).toEqual({ r0: 1, c0: 4, r1: 3, c1: 4 });
    expect(refs[3].rect.r1).toBe(1048575);
  });
  it('gives the same color to the same reference and skips text and functions', () => {
    const refs = formulaRefs('=A1+"B2"+LOG10(A1)+ATAN2(1;2)+b3');
    expect(refs.map((r) => r.color)).toEqual([0, 0, 1]);
    expect(refs).toHaveLength(3);
  });
  it('reads sheet names and defined names', () => {
    const refs = formulaRefs("='Hoja 2'!B2:C3+Datos!A1+dolar", { dolar: "'Hoja 1'!$B$2" });
    expect(refs.map((r) => r.sheet)).toEqual(['Hoja 2', 'Datos', 'Hoja 1']);
    expect(onSheet(refs, 'hoja 1', false)).toHaveLength(1);
    expect(onSheet(formulaRefs('=A1+Datos!A1'), 'Hoja 1', true)).toHaveLength(1);
  });
  it('writes the address of a pointed block', () => {
    expect(refText({ r0: 1, c0: 2, r1: 1, c1: 2 })).toBe('C2');
    expect(refText({ r0: 1, c0: 2, r1: 4, c1: 3 })).toBe('C2:D5');
  });
});
