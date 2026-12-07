import { describe, expect, it } from 'vitest';
import { shiftFormula } from './shift';

describe('moving a formula', () => {
  it('moves relative references and keeps the $ ones', () => {
    expect(shiftFormula('=A1+1', 1, 0)).toBe('=A2+1');
    expect(shiftFormula('=SUMA(A1:B3)*$C$1', 2, 1)).toBe('=SUMA(B3:C5)*$C$1');
    expect(shiftFormula('=$A1+A$1', 3, 3)).toBe('=$A4+D$1');
    expect(shiftFormula('=Hoja2!B2', 0, 1)).toBe('=Hoja2!C2');
    expect(shiftFormula("='Hoja A1'!B2", 1, 0)).toBe("='Hoja A1'!B3");
  });

  it('leaves names, text and numbers alone', () => {
    expect(shiftFormula('=LOG10(A1)+ATAN2(B1;1)', 1, 0)).toBe('=LOG10(A2)+ATAN2(B2;1)');
    expect(shiftFormula('=IM.POT(E6;2)', 1, 0)).toBe('=IM.POT(E7;2)');
    expect(shiftFormula('="A1"&A1', 1, 0)).toBe('="A1"&A2');
    expect(shiftFormula('=1E5*B2', 1, 0)).toBe('=1E5*B3');
    expect(shiftFormula('hola A1', 1, 0)).toBe('hola A1');
  });

  it('writes #REF! for a reference pushed off the sheet', () => {
    expect(shiftFormula('=A1', -1, 0)).toBe('=#REF!');
  });
});
