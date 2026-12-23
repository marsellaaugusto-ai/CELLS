import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { continuousBeam } from './beam';

describe('continuous beam (stiffness method, matrices cell by cell)', () => {
  const wb = continuousBeam();
  const v = evaluateWorkbook(wb).values[wb.sheets[0].id];
  const n = (k: string) => v[k] as number;

  it('K adds k₁ and k₂ where the spans share node 2', () => {
    expect(n('G22')).toBeCloseTo(n('G15') + n('J13'));
    expect(n('E20')).toBeCloseTo(n('E13'));
    expect(n('J25')).toBeCloseTo(n('M16'));
    expect(v.E24).toBe(0); // node 1 and node 3 don't touch
  });

  it('the reactions carry the whole load and the middle moment matches the three-moment equation', () => {
    expect(v.E43).toBe('verifica');
    expect(v.E44).toBe('verifica');
    // q₁ = 10 on 6 m, q₂ = 15 on 4 m: M₂ = −(10·216 + 15·64) / (8·10) = −39
    expect(n('D44')).toBeCloseTo(-39);
    // where the beam turns freely, nothing is left over
    expect(Math.abs(n('H36'))).toBeLessThan(1e-6);
  });
});
