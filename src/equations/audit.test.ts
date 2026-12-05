import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { auditWorkbook, relativeForm } from './audit';
import { parseFormula } from './parse';

describe('relativeForm', () => {
  it('makes a column of the same formula read the same', () => {
    expect(relativeForm(parseFormula('=B4*C4'), 'D4')).toBe(relativeForm(parseFormula('=B5*C5'), 'D5'));
    expect(relativeForm(parseFormula('=$B$1*C4'), 'D4')).toBe(relativeForm(parseFormula('=$B$1*C5'), 'D5'));
    expect(relativeForm(parseFormula('=B4*C4'), 'D4')).not.toBe(relativeForm(parseFormula('=B5*C6'), 'D5'));
  });
});

describe('auditWorkbook', () => {
  it('finds the typical spreadsheet defects', () => {
    const wb = newWorkbook();
    const raw: Record<string, string> = {
      B4: '1', C4: '2', D4: '=B4*C4',
      B5: '3', C5: '4', D5: '=B5*C5+0.001',   // differs from its column, with a fudge constant
      B6: '5', C6: '6', D6: '=B6*C6',
      B7: '7', C7: '8', D7: '56',             // typed by hand
      B8: '9', C8: '1', D8: '=B8*C8',
      B9: '9', C9: '9', D9: '=B9*C9',
      E4: '=0.613*D4', E5: '=0.613*D5',       // the same constant twice: one finding
      F4: '=D4/G4', F5: '=F4*2',              // G4 is empty: #DIV/0! starts in F4
    };
    wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
    const findings = auditWorkbook(wb, evaluateWorkbook(wb));
    const at = (kind: string) => findings.filter((f) => f.kind === kind).map((f) => f.key);
    expect(at('error')).toEqual(['F4']);
    expect(at('inconsistent')).toEqual(['D5']);
    expect(at('manual')).toEqual(['D7']);
    expect(at('constant')).toEqual(expect.arrayContaining(['D5', 'E4']));
    expect(findings.find((f) => f.key === 'E4' && f.kind === 'constant')!.more).toEqual(['E5']);
    expect(at('empty-ref')).toContain('F4');
    expect(findings[0].severity).toBe('error');
  });
});
