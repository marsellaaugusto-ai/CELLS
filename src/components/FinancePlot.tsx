import { useState, type ReactNode } from 'react';
import { niceTicks, type ChartData } from '../model/charts';
import { cashFlows, waterfallSteps } from '../model/financeCharts';

// The finance charts of the sheet: a waterfall (how a result builds up from its parts) and a
// cash-flow diagram (the classic timeline with arrows: up what comes in, down what goes out).
// They read the first series of the data.

interface Props {
  kind: 'waterfall' | 'cashflow';
  data: ChartData;
  width: number;
  height: number;
  fmt(v: number): string;
}

const UP = 'var(--ok)', DOWN = 'var(--bad)', TOTAL = 'var(--series-1)';

export function FinancePlot({ kind, data, width: W, height: H, fmt }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const s = data.series[0];
  const tip = (body: ReactNode, x: number, y: number) => (
    <div className="plot-tip" style={{ left: Math.min(x + 12, W - 180), top: Math.max(0, y - 10) }}>
      {body}
    </div>
  );

  if (kind === 'waterfall') {
    const steps = waterfallSteps(data.categories, s.values);
    const lo = Math.min(0, ...steps.map((x) => Math.min(x.from, x.to))), hi = Math.max(0, ...steps.map((x) => Math.max(x.from, x.to)));
    const M = { top: 14, right: 20, bottom: 40, left: 64 };
    const iw = W - M.left - M.right, ih = H - M.top - M.bottom;
    const band = iw / Math.max(1, steps.length), w = Math.max(4, band * 0.62);
    // The values on the bars only when they fit side by side (else they show on hover).
    const valueOf = (st: (typeof steps)[number]) => fmt(st.kind === 'total' ? st.to : st.to - st.from);
    const showValues = Math.max(...steps.map((st) => valueOf(st).length)) * 6.4 <= band;
    // Room under the lowest bar for its label, and over the highest for its own: the labels
    // never sit on the zero line or inside a bar where they might not fit.
    const room = showValues ? (hi - lo || 1) * 0.1 : 0;
    const ticks = niceTicks(lo < 0 ? lo - room : lo, hi > 0 ? hi + room : hi);
    const v0 = ticks[0], v1 = ticks[ticks.length - 1];
    const y = (v: number) => M.top + ih - ((v - v0) / (v1 - v0 || 1)) * ih;
    const x = (i: number) => M.left + band * (i + 0.5);
    // Labels that don't fit their bar go on two rows, alternating, before they are cut short.
    const chars = Math.max(3, Math.floor(band / 7));
    const stagger = steps.some((st) => st.label.length > chars);

    return (
      <>
        <svg width={W} height={H} role="img" aria-label={`Cascada de ${s.name}`} onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={M.left + iw} y1={y(t)} y2={y(t)} className={t === 0 ? 'plot-zero' : 'plot-grid'} />
              <text x={M.left - 8} y={y(t) + 4} textAnchor="end" className="plot-tick">{fmt(t)}</text>
            </g>
          ))}
          {steps.map((st, i) => {
            const top = y(Math.max(st.from, st.to)), bottom = y(Math.min(st.from, st.to));
            const color = st.kind === 'total' ? TOTAL : st.kind === 'up' ? UP : DOWN;
            return (
              <g key={i} onMouseMove={() => setHover(i)} opacity={hover !== null && hover !== i ? 0.6 : 1}>
                <rect x={x(i) - w / 2} y={top} width={w} height={Math.max(1, bottom - top)} rx={2} fill={color} />
                {/* The line that carries the running total to the next bar. */}
                {i < steps.length - 1 && st.kind !== 'total' && <line x1={x(i) + w / 2} x2={x(i + 1) - w / 2} y1={y(st.to)} y2={y(st.to)} className="plot-grid" strokeDasharray="3 3" />}
                {/* A fall is labeled under its bar, a rise or a total over it. */}
                {showValues && <text x={x(i)} y={st.kind === 'down' ? bottom + 12 : top - 4} textAnchor="middle" className="plot-tick">{valueOf(st)}</text>}
                <text x={x(i)} y={M.top + ih + 16 + (stagger && i % 2 ? 13 : 0)} textAnchor="middle" className="plot-tick">{fit(st.label, stagger ? 2 * chars : chars)}</text>
              </g>
            );
          })}
        </svg>
        {hover !== null &&
          tip(
            <>
              <b>{steps[hover].label}</b>
              <span>{steps[hover].kind === 'total' ? 'Total' : steps[hover].kind === 'up' ? 'Suma' : 'Resta'}: {fmt(steps[hover].kind === 'total' ? steps[hover].to : steps[hover].to - steps[hover].from)}</span>
              {steps[hover].kind !== 'total' && <span>Acumulado: {fmt(steps[hover].to)}</span>}
            </>,
            x(hover),
            M.top + 20,
          )}
      </>
    );
  }

  // Cash-flow diagram: a time line in the middle, an arrow per period scaled to its amount.
  const flows = cashFlows(data.categories, s.values);
  const M = { top: 22, right: 24, bottom: 22, left: 24 };
  const iw = W - M.left - M.right, ih = H - M.top - M.bottom;
  const maxIn = Math.max(0, ...flows.map((f) => f.value)), maxOut = Math.max(0, ...flows.map((f) => -f.value));
  const span = maxIn + maxOut || 1;
  const axis = M.top + 16 + ((ih - 32) * maxIn) / span;
  const len = (v: number) => ((ih - 32) * Math.abs(v)) / span;
  const step = iw / Math.max(1, flows.length);
  const x = (i: number) => M.left + step * (i + 0.5);
  return (
    <>
      <svg width={W} height={H} role="img" aria-label={`Flujo de fondos de ${s.name}`} onMouseLeave={() => setHover(null)}>
        <defs>
          <marker id="cf-up" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={UP} />
          </marker>
          <marker id="cf-down" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={DOWN} />
          </marker>
        </defs>
        <line x1={M.left - 8} x2={M.left + iw + 8} y1={axis} y2={axis} className="plot-zero" strokeWidth={1.5} />
        {flows.map((f, i) => {
          const up = f.value >= 0, l = Math.max(12, len(f.value));
          const tipY = up ? axis - l : axis + l;
          // The arrowhead is drawn past the line's end (half its 10 units × 0.7 × the stroke):
          // the line stops short, so the head's point lands on tipY and not on the amount.
          const HEAD = 5 * 0.7 * 2.5;
          const lineEnd = up ? tipY + HEAD : tipY - HEAD;
          return (
            <g key={i} onMouseMove={() => setHover(i)} opacity={hover !== null && hover !== i ? 0.55 : 1}>
              <rect x={x(i) - step / 2} y={M.top} width={step} height={ih} fill="transparent" />
              {f.value !== 0 && <line x1={x(i)} x2={x(i)} y1={axis} y2={lineEnd} stroke={up ? UP : DOWN} strokeWidth={2.5} markerEnd={`url(#cf-${up ? 'up' : 'down'})`} />}
              <circle cx={x(i)} cy={axis} r={2.5} fill="var(--text)" />
              <text x={x(i)} y={up ? tipY - 5 : tipY + 14} textAnchor="middle" className="plot-tick">{fmt(f.value)}</text>
              <text x={x(i) + 4} y={up ? axis + 14 : axis - 6} textAnchor="start" className="plot-tick" opacity={0.75}>{f.label}</text>
            </g>
          );
        })}
      </svg>
      {hover !== null &&
        tip(
          <>
            <b>Período {flows[hover].label}</b>
            <span>{flows[hover].value >= 0 ? 'Entra' : 'Sale'}: {fmt(Math.abs(flows[hover].value))}</span>
            <span>Acumulado: {fmt(flows[hover].cumulative)}</span>
          </>,
          x(hover),
          axis - 30,
        )}
    </>
  );
}

/** A label cut to `n` characters, with an ellipsis when it was longer. */
function fit(label: string, n: number): string {
  return label.length > n ? `${label.slice(0, Math.max(1, n - 1))}…` : label;
}
