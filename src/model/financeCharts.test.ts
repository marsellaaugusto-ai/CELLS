import { describe, expect, it } from 'vitest';
import { cashFlows, waterfallSteps } from './financeCharts';

describe('finance charts', () => {
  it('a waterfall climbs and falls from the running total, and ends with the total', () => {
    const s = waterfallSteps(['Ventas', 'Costos', 'Impuestos'], [100, -40, -15]);
    expect(s.map((x) => [x.from, x.to, x.kind])).toEqual([[0, 100, 'up'], [100, 60, 'down'], [60, 45, 'down'], [0, 45, 'total']]);
    expect(s[3].label).toBe('Total');
  });
  it('a cash flow keeps what has come in so far', () => {
    expect(cashFlows(['0', '1', '2'], [-100, 60, null]).map((f) => f.cumulative)).toEqual([-100, -40]);
  });
});
