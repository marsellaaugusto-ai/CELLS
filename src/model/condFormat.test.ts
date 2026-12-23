import { describe, expect, it } from 'vitest';
import {
  PALETTES, STYLES, addRules, bandRules, conditionalLooks, customScale, describe as say, kindRule, legendFor,
  moveRule, orderedRules, paletteNamed, patchRule, rectsOf, removeRule, scaleRule, scaleStops, toExcelRules, type CfBlock, type CfRule,
} from './condFormat';
import type { Value } from './types';

const col = (xs: Value[], c = 'A', from = 1): Record<string, Value> => Object.fromEntries(xs.map((v, i) => [`${c}${from + i}`, v]));
const A1A5 = { r0: 0, c0: 0, r1: 4, c1: 0 };

describe('formato condicional', () => {
  it('lee rangos, columnas enteras y varias áreas', () => {
    expect(rectsOf('B2:C4')).toEqual([{ r0: 1, c0: 1, r1: 3, c1: 2 }]);
    expect(rectsOf('$A$1:$A$3 C1')).toHaveLength(2);
    expect(rectsOf('B:B')[0]).toMatchObject({ c0: 1, c1: 1, r0: 0, r1: 1048575 });
  });

  it('una escala de 7 colores pinta con la paleta entera y Excel recibe 3 paradas', () => {
    const viridis = paletteNamed('Viridis')!;
    const cond = addRules([], A1A5, [scaleRule(viridis)]);
    const looks = conditionalLooks(cond, col([0, 1, 2, 3, 4]));
    expect(looks.get('A1')!.background).toBe('rgb(68,1,84)');
    expect(looks.get('A5')!.background).toBe('rgb(253,231,37)');
    // The middle (percentile 50 = 2) is the palette's middle color, 21918C.
    expect(looks.get('A3')!.background).toBe('rgb(33,145,140)');
    const xl = toExcelRules(cond)[0] as CfBlock;
    expect(xl.rules[0].cfvo).toHaveLength(3);
    expect(Object.keys(xl.rules[0]).some((k) => k.startsWith('cells'))).toBe(false);
  });

  it('una divergente con centro en 0 deja el 0 neutro aunque los datos no sean simétricos', () => {
    const div = paletteNamed('Azul ↔ rojo')!;
    const cond = addRules([], A1A5, [scaleRule(div, { kind: 'min' }, { kind: 'max' }, { kind: 'num', value: 0 })]);
    const looks = conditionalLooks(cond, col([-1, 0, 2, 5, 10]));
    expect(looks.get('A2')!.background).toBe('rgb(247,247,247)');
    expect(looks.get('A1')!.background).toBe('rgb(33,102,172)');
    const legend = legendFor(cond, A1A5, col([-1, 0, 2, 5, 10]))!;
    expect(legend.at).toEqual([-1, 0, 10]);
  });

  it('una escala propia de 4 paradas con un percentil', () => {
    const cond = addRules([], A1A5, [customScale([
      { at: { kind: 'min' }, color: '000000' }, { at: { kind: 'percentile', value: 25 }, color: 'FF0000' },
      { at: { kind: 'num', value: 3 }, color: '00FF00' }, { at: { kind: 'max' }, color: 'FFFFFF' },
    ])]);
    const looks = conditionalLooks(cond, col([0, 1, 2, 3, 4]));
    expect(looks.get('A2')!.background).toBe('rgb(255,0,0)');
    expect(looks.get('A4')!.background).toBe('rgb(0,255,0)');
  });

  it('bandas: cortes que separan tramos, mostradas como una sola regla', () => {
    const cond = addRules([], A1A5, bandRules([10, 20], ['FFFFFF', 'FF0000'], 'b1'));
    const looks = conditionalLooks(cond, col([5, 10, 15, 20, 25]));
    expect(looks.get('A1')!.background).toBe('#FFFFFF');
    expect(looks.get('A2')!.background).toBe('#FF8080');
    expect(looks.get('A3')!.background).toBe('#FF8080');
    expect(looks.get('A4')!.background).toBe('#FF0000');
    const all = orderedRules(cond);
    expect(say(all[0].rule, all.map((p) => p.rule))).toBe('Bandas: 3 tramos, cortes en 10; 20');
    // Removing one removes the whole group.
    expect(removeRule(cond, { block: 0, index: 1 })).toEqual([]);
  });

  it('la primera regla que se cumple gana, y «parar si se cumple» corta las de abajo', () => {
    const red = STYLES[0].style, bold = STYLES[4].style;
    let cond = addRules([], A1A5, [{ type: 'cellIs', operator: 'greaterThan', formulae: [2], style: red }]);
    cond = addRules(cond, A1A5, [{ type: 'top10', rank: 1, style: bold }]);
    let looks = conditionalLooks(cond, col([1, 2, 3, 4, 5]));
    // A5: background from the first rule, red bold text color from… the first rule's font too.
    expect(looks.get('A5')).toMatchObject({ background: '#FFC7CE', color: '#9C0006', bold: true });
    cond = patchRule(cond, { block: 0, index: 0 }, { stopIfTrue: true });
    looks = conditionalLooks(cond, col([1, 2, 3, 4, 5]));
    expect(looks.get('A5')!.bold).toBeUndefined();
    // Moving the top-10 rule up: now it comes first, and stops nothing.
    cond = moveRule(cond, { block: 1, index: 0 }, -1);
    expect(orderedRules(cond)[0].rule.type).toBe('top10');
    looks = conditionalLooks(cond, col([1, 2, 3, 4, 5]));
    expect(looks.get('A5')).toMatchObject({ color: '#C00000', bold: true, background: '#FFC7CE' });
  });

  it('las reglas de fórmula usan lo que calculó el motor, celda por celda', () => {
    const cond = addRules([], A1A5, [kindRule('duplicados', A1A5, STYLES[1].style)]);
    const rule = orderedRules(cond)[0].rule;
    expect(rule.formulae![0]).toBe('COUNTIF($A$1:$A$5,A1)>1');
    const looks = conditionalLooks(cond, col([1, 2, 1, 3, 4]), { '0.0.A1': true, '0.0.A2': false, '0.0.A3': true, '0.0.A4': false, '0.0.A5': false });
    expect([...looks.keys()].sort()).toEqual(['A1', 'A3']);
    expect(say(rule)).toBe('Valores repetidos');
  });

  it('sobre el promedio, los menores y texto', () => {
    const s = STYLES[2].style;
    const cond = addRules([], A1A5, [{ type: 'aboveAverage', style: s }, { type: 'top10', rank: 40, percent: true, bottom: true, style: STYLES[3].style }]);
    const looks = conditionalLooks(cond, col([1, 2, 3, 4, 10]));
    expect(looks.get('A5')!.background).toBe('#C6EFCE');
    expect(looks.get('A1')!.background).toBe('#DDEBF7');
    expect(looks.get('A2')!.background).toBe('#DDEBF7');
    expect(looks.has('A3')).toBe(false);
    expect(say(orderedRules(cond)[1].rule)).toBe('Los 40 % menores');
    const txt = kindRule('texto', A1A5, s, 'falla "x"');
    expect(txt.formulae![0]).toBe('ISNUMBER(SEARCH("falla ""x""",A1))');
  });

  it('las paletas tienen nombres distintos y al menos 2 colores', () => {
    expect(new Set(PALETTES.map((p) => p.name)).size).toBe(PALETTES.length);
    expect(PALETTES.every((p) => p.colors.length >= 2 && p.colors.every((c) => /^[0-9A-F]{6}$/.test(c)))).toBe(true);
  });
});

describe('atípicos', () => {
  it('se describe con su cantidad de desvíos', () => {
    const r = kindRule('atipicos', { r0: 0, c0: 0, r1: 4, c1: 0 }, STYLES[0].style, '3');
    expect(r.formulae![0]).toBe('AND(ISNUMBER(A1),ABS(A1-AVERAGE($A$1:$A$5))>3*STDEV($A$1:$A$5))');
    expect(say({ ...r, priority: 1 })).toBe('Atípicos: a más de 3 desvíos del promedio');
  });
});

describe('a color scale with every stop at the same value', () => {
  it('paints every cell with the middle color, not a leftover as the top', () => {
    const rule = { type: 'colorScale', cfvo: [{ type: 'formula', value: 'MIN(B5:B8)' }, { type: 'formula', value: '0' }, { type: 'formula', value: 'MAX(B5:B8)' }], color: [{ argb: 'FF2C7BB6' }, { argb: 'FFFFFFBF' }, { argb: 'FFD7191C' }] } as CfRule;
    const s = scaleStops(rule, [0, 0.0005, 0.00096], () => 0)!;
    const yellow = s.paint(0);
    expect(s.paint(0.00096)).toEqual(yellow);
    expect(s.paint(0)).toEqual(yellow);
    expect(yellow).toEqual([0xff, 0xff, 0xbf]);
  });
});
