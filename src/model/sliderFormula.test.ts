import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import type { Workbook } from './types';
import { cellSlider, parseSliderFormula, sliderFormula, withSliderValue } from './sliderFormula';
import { applyEdit } from '../state/workbook';

describe('=DESLIZADOR as a slider', () => {
  it('reads literal arguments, Spanish or English', () => {
    expect(parseSliderFormula('=DESLIZADOR(5; 0; 10; 1)')).toEqual({ value: 5, spec: { min: 0, max: 10, step: 1, mode: 'once', seconds: 10 } });
    expect(parseSliderFormula('=deslizador(0,5; -1; 1; 0,1; "Ida y vuelta"; 4)')).toEqual({ value: 0.5, spec: { min: -1, max: 1, step: 0.1, mode: 'pingpong', seconds: 4 } });
    expect(parseSliderFormula('=SLIDER(2,0,4,,"repetir")')?.spec).toMatchObject({ min: 0, max: 4, step: 0, mode: 'loop' });
    expect(parseSliderFormula('=DESLIZADOR(5; 0; 10; 1; 2)')?.spec.mode).toBe('loop');
  });
  it('is not a slider with references, a bad range or more around it', () => {
    expect(parseSliderFormula('=DESLIZADOR(A1; 0; 10)')).toBeNull();
    expect(parseSliderFormula('=DESLIZADOR(5; 10; 0)')).toBeNull();
    expect(parseSliderFormula('=DESLIZADOR(5; 0; 10)*2')).toBeNull();
    expect(parseSliderFormula('=DESLIZADOR(5; 0; 10; 1; "a veces")')).toBeNull();
    expect(parseSliderFormula('=SUMA(1; 2)')).toBeNull();
  });
  it('writes back the shortest formula and moves the first argument', () => {
    expect(sliderFormula(3, { min: 0, max: 10, step: 0, mode: 'once', seconds: 10 })).toBe('=DESLIZADOR(3; 0; 10)');
    expect(sliderFormula(0.3, { min: 0, max: 1, step: 0.1, mode: 'pingpong', seconds: 10 })).toBe('=DESLIZADOR(0,3; 0; 1; 0,1; "ida y vuelta")');
    expect(withSliderValue('=DESLIZADOR(5; 0; 10; 1; "repetir"; 6)', 7)).toBe('=DESLIZADOR(7; 0; 10; 1; "repetir"; 6)');
    expect(withSliderValue('4', 7)).toBe('7');
    expect(cellSlider({ raw: '=DESLIZADOR(5; 0; 10)' })).toMatchObject({ min: 0, max: 10 });
    expect(cellSlider({ raw: '5', slider: { min: 1, max: 9, step: 1, mode: 'once', seconds: 3 } })).toMatchObject({ min: 1 });
    expect(cellSlider({ raw: '5' })).toBeUndefined();
  });
});

describe('DESLIZADOR in the sheet', () => {
  const book = (cells: Record<string, string>): Workbook => ({ id: 'b', name: 'b', updatedAt: '', sheets: [{ id: 's', name: 'Hoja 1', rows: 100, cols: 26, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])) }] });
  it('gives its value, and a note when the range is wrong', () => {
    const ev = evaluateWorkbook(book({ A1: '=DESLIZADOR(2,5; 0; 10)', A2: '=A1*2', A3: '=DESLIZADOR(5; 10; 0)', A4: '=DESLIZADOR(5; 0; 10; 1; "a veces")' }));
    expect(ev.values.s.A1).toBe(2.5);
    expect(ev.values.s.A2).toBe(5);
    expect(ev.values.s.A3).toEqual({ error: '#NUM!' });
    expect(ev.notes?.get('s!A3')).toMatch(/mínimo tiene que ser menor/);
    expect(ev.values.s.A4).toEqual({ error: '#VALUE!' });
  });
  it('a new range rewrites the formula; taking it off leaves the number', () => {
    let wb = book({ A1: '=DESLIZADOR(5; 0; 10)' });
    wb = applyEdit(wb, { type: 'slider', sheetId: 's', key: 'A1', spec: { min: 0, max: 20, step: 2, mode: 'loop', seconds: 10 } });
    expect(wb.sheets[0].cells.A1).toEqual({ raw: '=DESLIZADOR(5; 0; 20; 2; "repetir")' });
    wb = applyEdit(wb, { type: 'slider', sheetId: 's', key: 'A1', spec: null });
    expect(wb.sheets[0].cells.A1).toEqual({ raw: '5' });
  });
});
