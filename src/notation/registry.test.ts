import { describe, expect, it } from 'vitest';
import { SPANISH_FUNCTIONS } from '../engine/translate';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { EXAMPLES } from '../examples';
import { parseFormula, walk } from '../equations/parse';
import { BOOK, CARDS, MATRIX_FUNCTIONS, SAME_NAME, kindOf } from './registry';
import { formulaTex } from './tex';

// Every function the engine knows: the translated ones, Cells' own and those spelled alike.
const KNOWN = new Set([...Object.values(SPANISH_FUNCTIONS), ...Object.keys(EXTRA_FUNCTIONS), ...SAME_NAME]);

describe('the notation register', () => {
  it('every function has a kind (add a new one to KINDS in registry.ts)', () => {
    expect([...KNOWN].filter((f) => !kindOf(f))).toEqual([]);
  });

  it('names nothing the engine does not know', () => {
    const named = [...Object.keys(BOOK), ...Object.keys(CARDS), ...MATRIX_FUNCTIONS];
    expect(named.filter((f) => !KNOWN.has(f))).toEqual([]);
  });

  it('writes the frequent ones as a textbook does', () => {
    const w = { ref: (n: { key: string }) => n.key, range: (n: { from: string; to: string }) => `${n.from}{:}${n.to}` };
    const tex = (f: string) => formulaTex(parseFormula(f), w as never);
    expect(tex('=AND(A1>0;B1<2)')).toBe('A1 > 0 \\land B1 < 2');
    expect(tex('=SIN(A1)')).toBe('\\operatorname{sen} A1');
    expect(tex('=COS(A1+B1)')).toBe('\\cos\\left(A1 + B1\\right)');
    expect(tex('=ISPRIME(A1)')).toBe('A1 \\in \\mathbb{P}');
    expect(tex('=AVERAGE(A1:A9)')).toBe('\\overline{A1{:}A9}');
    expect(tex('=SUMIF(A1:A9;">=10";B1:B9)')).toBe('\\sum_{A1{:}A9 \\geq 10} B1{:}B9');
    expect(tex('=IFERROR(A1/B1;0)')).toContain('\\text{si da error}');
    expect(tex('=LOG(A1;2)')).toBe('\\log_{2} A1');
  });

  // The calls of the examples written with the Spanish name and no math (SENO(θ), Y(…)): the
  // number may only go down. Lower it when you add notation.
  it('the generic calls in the examples do not go up', async () => {
    let generic = 0;
    const by: Record<string, number> = {};
    for (const ex of EXAMPLES) {
      const wb = await ex.build();
      for (const s of wb.sheets)
        for (const c of Object.values(s.cells)) {
          if (!c?.raw?.startsWith('=')) continue;
          let tree;
          try {
            tree = parseFormula(c.raw);
          } catch {
            continue;
          }
          for (const n of walk(tree))
            if (n.t === 'fn' && !BOOK[n.f]) {
              generic++;
              by[n.f] = (by[n.f] ?? 0) + 1;
            }
        }
    }
    expect(generic, JSON.stringify(Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 12))).toBeLessThanOrEqual(GENERIC_CALLS);
  });
});

const GENERIC_CALLS = 298;
