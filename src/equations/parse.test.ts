import { describe, expect, it } from 'vitest';
import { parseFormula } from './parse';

describe('parseFormula', () => {
  it('reads operators with Excel precedence', () => {
    expect(parseFormula('=1+2*3^2')).toMatchObject({ t: 'op', o: '+', b: { t: 'op', o: '*', b: { t: 'op', o: '^' } } });
    // Excel applies the minus sign before the power: -A1^2 is (-A1)^2.
    expect(parseFormula('=-A1^2')).toMatchObject({ t: 'op', o: '^', a: { t: 'neg' } });
  });
  it('reads references, ranges, other sheets and absolute marks', () => {
    expect(parseFormula('=$B$5*C5')).toMatchObject({ t: 'op', a: { t: 'ref', key: 'B5', absCol: true, absRow: true }, b: { t: 'ref', key: 'C5', absCol: false } });
    expect(parseFormula("=SUM('Ventas 2026'!D2:D4)")).toMatchObject({ t: 'fn', f: 'SUM', args: [{ t: 'range', sheet: 'Ventas 2026', from: 'D2', to: 'D4' }] });
    expect(parseFormula('=viento!S56')).toMatchObject({ t: 'ref', sheet: 'viento', key: 'S56' });
    expect(parseFormula('=[1]viento!S56')).toMatchObject({ t: 'ext' });
  });
  it('reads Spanish functions and separators', () => {
    expect(parseFormula('=SI(A1>0;"sí";SUMA(B1:B3))')).toMatchObject({ t: 'fn', f: 'IF', args: [{ t: 'op', o: '>' }, { t: 'str', v: 'sí' }, { t: 'fn', f: 'SUM' }] });
  });
  it('reads real formulas from a structural workbook', () => {
    for (const f of ['=W4*POWER(X4,3)/12+W4*X4*POWER(AK4-X4/2,2)', '=AM13+V13+AN13+0.001', '=IF(M5=0,0,MAX(M5:M55))', '=+E7', '=0.613*I5*D5*POWER(C5,2)*E5*H5', '=1.5E-3*A1', '=A1%'])
      expect(() => parseFormula(f)).not.toThrow();
  });
  it('rejects broken formulas', () => {
    expect(() => parseFormula('=1+')).toThrow();
    expect(() => parseFormula('=SUM(1,2')).toThrow();
  });
});
