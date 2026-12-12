import type { SimSummary } from '../../whatif/montecarlo';

// The Monte Carlo histogram: one bar per bin, below the threshold in one color and above it in the
// other, a line at the threshold. Each bar says its range and count on hover.

const W = 300, H = 110, GAP = 1;

export function Histogram({ summary, threshold, fmt }: { summary: SimSummary; threshold: number; fmt(v: number): string }) {
  const { bins, min, max, n } = summary;
  const top = Math.max(...bins.map((b) => b.count), 1);
  const span = max - min || 1;
  const bw = W / bins.length;
  const tx = ((threshold - min) / span) * W;
  return (
    <figure className="mc-hist" aria-label="Histograma del resultado">
      <div className="chart-legend">
        <span><i className="sw low" /> menor que {fmt(threshold)}</span>
        <span><i className="sw high" /> desde {fmt(threshold)}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 2}`} preserveAspectRatio="none" role="img" aria-label={`${n} corridas entre ${fmt(min)} y ${fmt(max)}`}>
        <line className="axis" x1={0} x2={W} y1={H + 1} y2={H + 1} />
        {bins.map((b, i) => {
          const h = (b.count / top) * H;
          const below = (b.from + b.to) / 2 < threshold;
          return (
            <g key={i} className="bin">
              <rect className="hit" x={i * bw} y={0} width={bw} height={H}>
                <title>{`${fmt(b.from)} a ${fmt(b.to)}: ${b.count} (${((b.count / n) * 100).toFixed(1)} %)`}</title>
              </rect>
              {b.count > 0 && <rect className={below ? 'low' : 'high'} x={i * bw + GAP / 2} y={H - h} width={Math.max(bw - GAP, 0.5)} height={h} rx={1.5} />}
            </g>
          );
        })}
        {threshold > min && threshold < max && <line className="threshold" x1={tx} x2={tx} y1={0} y2={H + 2} />}
      </svg>
      <div className="mc-axis">
        <span>{fmt(min)}</span>
        <span>{fmt(max)}</span>
      </div>
    </figure>
  );
}
