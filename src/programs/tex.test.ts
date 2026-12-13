import { describe, expect, it } from 'vitest';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import { programTex, resultTex, symbolsOf, varTex } from './tex';

const collatz = programFrom(PROGRAM_TEMPLATES.find((t) => t.id === 'collatz')!, []);
const byLabel = (label: string) => collatz.nodes.find((n) => 'label' in n && n.label === label)!;

describe('notación de los programas', () => {
  it('variables: una letra en cursiva, una palabra derecha, con su vuelta', () => {
    expect(varTex('n')).toBe('n');
    expect(varTex('n', 'k')).toBe('n_{k}');
    expect(varTex('condición')).toBe('\\text{condición}');
  });

  it('lo que llega de un Iterar es nₖ; lo que vuelve, nₖ₊₁', () => {
    const paso = byLabel('paso');
    const sym = symbolsOf(collatz, paso);
    expect(sym('n')).toBe('n_{k}');
    expect(sym('b')).toBe('b');
    expect(resultTex(collatz, paso)).toBe('n_{k+1}');
    expect(resultTex(collatz, byLabel('condición'))).toBeNull();
  });

  it('las fórmulas se escriben como matemática', () => {
    const sym = symbolsOf(collatz, byLabel('condición'));
    expect(programTex('RESIDUO(n;b)=0', sym)).toMatch(/n_\{k\}.*\\bmod.*b.*= ?0/);
    expect(programTex('n/b', symbolsOf(collatz, byLabel('paso')))).toMatch(/\\frac\{n_\{k\}\}\{b\}/);
    expect(programTex('(', sym)).toBeNull();
    expect(programTex('', sym)).toBeNull();
  });
});
