import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from './evaluate';
import { factorize, isPrime } from './numberTheory';
import { newWorkbook } from '../model/types';

/** Calculates one formula in an otherwise empty sheet (plus optional cells). */
function calc(formula: string, cells: Record<string, string> = {}) {
  const wb = newWorkbook();
  wb.sheets[0].cells = Object.fromEntries(Object.entries({ ...cells, Z99: formula }).map(([k, v]) => [k, { raw: v }]));
  return evaluateWorkbook(wb).values[wb.sheets[0].id].Z99;
}

describe('arithmetic and number theory', () => {
  it('tells even from odd, Spanish or English', () => {
    expect(calc('=ES.PAR(4)')).toBe(true);
    expect(calc('=ES.IMPAR(4)')).toBe(false);
    expect(calc('=ISODD(-7)')).toBe(true);
    expect(calc('=ES.PAR(A1)', { A1: '10' })).toBe(true);
  });

  it('recognizes primes, small and large', () => {
    expect([0, 1, 2, 3, 4, 17, 21, 97].map(isPrime)).toEqual([false, false, true, true, false, true, false, true]);
    expect(isPrime(1_000_000_007)).toBe(true);
    expect(isPrime(1_000_000_007 * 3)).toBe(false);
    expect(isPrime(2 ** 53 - 111)).toBe(true); // the largest prime below 2^53
    expect(calc('=ES.PRIMO(13)')).toBe(true);
    expect(calc('=PRIMO.SIGUIENTE(13)')).toBe(17);
    expect(calc('=PRIMO.N(10)')).toBe(29);
    expect(calc('=CONTAR.PRIMOS(100)')).toBe(25);
  });

  it('divides, factorizes and counts divisors', () => {
    expect(calc('=ES.DIVISIBLE(21;7)')).toBe(true);
    expect(calc('=ES.DIVISIBLE(21;0)')).toEqual({ error: '#DIV/0!' });
    expect(calc('=DIVISORES(12)')).toBe('1, 2, 3, 4, 6, 12');
    expect(calc('=NUM.DIVISORES(12)')).toBe(6);
    expect(calc('=SUMA.DIVISORES(12)')).toBe(28);
    expect(calc('=FACTORIZAR(360)')).toBe('2³ · 3² · 5');
    expect(factorize(1_000_000_007 * 2)).toEqual([[2, 1], [1_000_000_007, 1]]);
    expect(calc('=ES.PERFECTO(28)')).toBe(true);
    expect(calc('=M.C.D(12;18)')).toBe(6);
    expect(calc('=M.C.M(4;6)')).toBe(12);
    expect(calc('=COCIENTE(17;5)')).toBe(3);
    expect(calc('=RESIDUO(17;5)')).toBe(2);
    expect(calc('=SON.COPRIMOS(8;15)')).toBe(true);
    expect(calc('=PHI.EULER(36)')).toBe(12);
  });

  it('does exact modular powers, Fibonacci and digit sums', () => {
    expect(calc('=POTENCIA.MOD(7;128;13)')).toBe(3);
    expect(calc('=FIBONACCI(10)')).toBe(55);
    expect(calc('=SUMA.DIGITOS(-1234)')).toBe(10);
  });
});
