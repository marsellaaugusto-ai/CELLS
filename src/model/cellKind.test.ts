import { describe, expect, it } from 'vitest';
import { cellKind } from './cellKind';

describe('cellKind', () => {
  it('tells typed values apart', () => {
    expect(cellKind({ raw: '12' }, 12)).toBe('num');
    expect(cellKind({ raw: 'hola' }, 'hola')).toBe('txt');
    expect(cellKind({ raw: '15/01/2026', fmt: { numFmtCode: 'dd/mm/yyyy' } }, 46037)).toBe('date');
    expect(cellKind(undefined, null)).toBe('empty');
    expect(cellKind({ raw: '' }, '')).toBe('empty');
  });
  it('tells calculated values apart', () => {
    expect(cellKind({ raw: '=A1*2' }, 24)).toBe('fx');
    expect(cellKind({ raw: '=COTIZACION("dolar")' }, 1045.5)).toBe('ext');
    expect(cellKind({ raw: '=enlace("libro";"A1")' }, 3)).toBe('ext');
    expect(cellKind(undefined, 2, { spilled: true })).toBe('spill');
  });
  it('puts errors first, then protection', () => {
    expect(cellKind({ raw: '=1/0' }, { error: '#DIV/0!' })).toBe('err');
    expect(cellKind({ raw: '0,21' }, 0.21, { locked: true })).toBe('lock');
    expect(cellKind({ raw: '=1/0' }, { error: '#DIV/0!' }, { locked: true })).toBe('err');
  });
});
