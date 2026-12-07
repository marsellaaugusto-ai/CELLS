import { describe, expect, it } from 'vitest';
import { accept, argParts, callAt, suggestions, wordAt } from './formulaAssist';

describe('the formula assistant', () => {
  it('knows when a function name is being typed', () => {
    expect(wordAt('=SU', 3)).toEqual({ word: 'SU', start: 1 });
    expect(wordAt('=A1+pro', 7)).toEqual({ word: 'pro', start: 4 });
    expect(wordAt('=SI(A1>0;ab', 11)).toEqual({ word: 'ab', start: 9 });
    expect(wordAt('SU', 2)).toBeNull(); // not a formula
    expect(wordAt('="SU', 4)).toBeNull(); // inside a text
    expect(wordAt('=A12', 4)).toBeNull(); // a cell
    expect(wordAt('=A1:B', 5)).toBeNull(); // the end of a range
    expect(wordAt('=SUMA(', 5)).toBeNull();
  });

  it('suggests by prefix, accents and case aside, the common ones first', () => {
    const names = suggestions('su').map((f) => f.name);
    expect(names[0]).toBe('SUMA');
    expect(names).toContain('SUMAR.SI');
    expect(suggestions('nucl').map((f) => f.name)).toEqual(['NUCLEO']);
    expect(suggestions('si').map((f) => f.name)).toEqual(expect.arrayContaining(['SI', 'SI.ERROR', 'SI.CONJUNTO']));
    expect(suggestions('SUMAPRODUCTO')).toEqual([]);
    expect(suggestions('zzz')).toEqual([]);
    expect(suggestions('su')[0].args).toBe('número1; [número2]; …');
  });

  it('finds the call and the argument the caret is in', () => {
    expect(callAt('=SI(A1>0;', 9)).toMatchObject({ name: 'SI', arg: 1 });
    expect(callAt('=SUMA(A1;MAX(B1;', 16)).toMatchObject({ name: 'MAX', arg: 1 });
    expect(callAt('=SUMA(A1;MAX(B1;2);', 19)).toMatchObject({ name: 'SUMA', arg: 2 });
    expect(callAt('=SI((A1+1)>0;', 13)).toMatchObject({ name: 'SI', arg: 1 });
    expect(callAt('=SI("a;b', 8)).toMatchObject({ name: 'SI', arg: 0 });
    expect(callAt('=SUM(A1,', 8)).toMatchObject({ name: 'SUM', arg: 1, info: { name: 'SUMA' } });
    expect(callAt('=A1+1', 5)).toBeNull();
  });

  it('completes the name with its parenthesis', () => {
    expect(accept('=1+su', 5, 'SUMA')).toEqual({ text: '=1+SUMA(', caret: 8 });
    expect(accept('=ho', 3, 'HOY')).toEqual({ text: '=HOY()', caret: 6 });
    expect(accept('=su+1', 3, 'SUMA')).toEqual({ text: '=SUMA(+1', caret: 6 });
  });

  it('marks the current argument, staying on the last before a "…"', () => {
    expect(argParts('número1; [número2]; …', 5).map((p) => p.on)).toEqual([false, true, false]);
    expect(argParts('prueba_lógica; valor_si_verdadero; [valor_si_falso]', 0)[0]).toEqual({ text: 'prueba_lógica', on: true });
  });
});
