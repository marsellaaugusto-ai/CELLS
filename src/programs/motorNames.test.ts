import { describe, expect, it } from 'vitest';
import { casesText, cellsText, complexTyped, fractionOf, sampleOf, splitNamed, typedFormula } from './motorNames';

describe('what is typed in the engine’s editor, for Cells', () => {
  it('a name and its formula; a comparison isn’t a name', () => {
    expect(splitNamed('y = 2*x')).toEqual({ name: 'y', formula: '2*x' });
    expect(splitNamed('n==1')).toEqual({ name: null, formula: 'n==1' });
  });
  it('its signs and lists go to the sheet’s; what is quoted stays', () => {
    expect(cellsText('2·x − 1 ≤ 3')).toBe('2*x - 1 <= 3');
    expect(cellsText('SUMA([6; 7,5])')).toBe('SUMA({6;7.5})');
    expect(cellsText('[1 2; 3 4]')).toBe('{1,2;3,4}');
    expect(cellsText('SI(t="a·b"; 1; 2)')).toBe('SI(t="a·b"; 1; 2)');
  });
  it('complex numbers are kept between quotes', () => {
    expect(complexTyped('3 + 4i')).toEqual({ re: 3, im: 4 });
    expect(complexTyped('i')).toBeNull();
    expect(typedFormula('3+4i')).toBe('"3+4i"');
  });
  it('the parts of tramos(…), at its own semicolons', () => {
    expect(casesText('tramos(SI(a;1;2); a>";"; 0)')).toEqual(['SI(a;1;2)', 'a>";"', '0']);
    expect(casesText('a+1')).toBeNull();
  });
  it('fractions there and back, and trial values as a sample is written', () => {
    expect(fractionOf('-37/32')).toEqual({ num: '-37', den: '32' });
    expect(fractionOf('3,5')).toBeNull();
    expect([1.5, true, 'hola', [1, 2], { num: '1', den: '3' }].map((v) => sampleOf(v as never))).toEqual(['1,5', 'VERDADERO', 'hola', '{1;2}', '=1/3']);
  });
});
