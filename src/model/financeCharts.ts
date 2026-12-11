// The shapes of two finance charts, worked out from the numbers: a waterfall (each value a step
// up or down from the running total, and the total at the end) and a cash-flow diagram (an arrow
// per period, up for money in and down for money out).

export interface Step {
  label: string;
  from: number;
  to: number;
  kind: 'up' | 'down' | 'total';
}

/** The waterfall's bars: each value starts where the last one ended; a last bar shows the total. */
export function waterfallSteps(labels: string[], values: (number | null)[], totalLabel = 'Total'): Step[] {
  const out: Step[] = [];
  let run = 0;
  values.forEach((v, i) => {
    if (v === null) return;
    out.push({ label: labels[i] ?? String(i + 1), from: run, to: run + v, kind: v >= 0 ? 'up' : 'down' });
    run += v;
  });
  if (out.length > 1) out.push({ label: totalLabel, from: 0, to: run, kind: 'total' });
  return out;
}

export interface Flow {
  label: string;
  value: number;
  /** What has come in minus what has gone out up to this period. */
  cumulative: number;
}

export function cashFlows(labels: string[], values: (number | null)[]): Flow[] {
  let cum = 0;
  return values.flatMap((v, i) => {
    if (v === null) return [];
    cum += v;
    return [{ label: labels[i] ?? String(i), value: v, cumulative: cum }];
  });
}
