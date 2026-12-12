import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { compareBooks } from './compare';
import { newWorkbook } from './types';

describe('comparing two versions', () => {
  it('lists typed changes and results that moved under the same formula', () => {
    const then = newWorkbook();
    then.sheets[0].cells = { A1: { raw: '2' }, A2: { raw: '3' }, B1: { raw: '=A1*10' }, B2: { raw: '=A2+1' }, C1: { raw: 'x' } };
    const now = structuredClone(then);
    now.sheets[0].cells.A1 = { raw: '5' };
    now.sheets[0].cells.B2 = { raw: '=A2+2' };
    delete now.sheets[0].cells.C1;
    now.sheets[0].cells.D4 = { raw: 'nuevo' };
    const d = compareBooks(then, evaluateWorkbook(then), now, evaluateWorkbook(now));
    expect(d.map((c) => `${c.key}:${c.kind}:${c.before}→${c.after}`)).toEqual([
      'A1:edited:2→5', 'B1:result:20→50', 'C1:removed:x→', 'B2:edited:=A2+1→=A2+2', 'D4:added:→nuevo',
    ]);
  });
});
