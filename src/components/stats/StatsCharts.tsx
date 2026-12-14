import type { Bin, Box } from '../../stats/describe';

// The Estadística card's small charts, in SVG: a histogram with the fitted density over it, a box
// plot, a normal Q-Q plot and a scatter with its fitted curve. One hue for the data, the fitted
// curve in the text color; axes recessive; each mark says its value on hover.

const W = 300, H = 120, PAD = 4;

export type Fmt = (v: number) => string;

const scale = (lo: number, hi: number, a: number, b: number) => (v: number) => (hi === lo ? (a + b) / 2 : a + ((v - lo) / (hi - lo)) * (b - a));

function Axis({ lo, hi, fmt, label }: { lo: number; hi: number; fmt: Fmt; label?: string }) {
  return (
    <div className="st-axis">
      <span>{fmt(lo)}</span>
      {label && <span className="st-axis-label">{label}</span>}
      <span>{fmt(hi)}</span>
    </div>
  );
}

/** Histogram (counts) with the fitted density scaled to the same area. */
export function HistogramChart({ bins, n, density, fmt, label }: { bins: Bin[]; n: number; density?: (x: number) => number; fmt: Fmt; label: string }) {
  const lo = bins[0].from, hi = bins[bins.length - 1].to, w = (hi - lo) / bins.length || 1;
  const curve = density ? Array.from({ length: 81 }, (_, i) => lo + ((hi - lo) * i) / 80).map((x) => [x, density(x) * n * w] as const) : [];
  const top = Math.max(...bins.map((b) => b.count), ...curve.map(([, y]) => (Number.isFinite(y) ? y : 0)), 1);
  const sx = scale(lo, hi, 0, W), sy = scale(0, top, H, PAD);
  const bw = W / bins.length;
  const path = curve.filter(([, y]) => Number.isFinite(y)).map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(Math.min(y, top)).toFixed(1)}`).join('');
  return (
    <figure className="st-chart" aria-label={`Histograma de ${label}`}>
      <svg viewBox={`0 0 ${W} ${H + 1}`} role="img" aria-label={`${n} datos entre ${fmt(lo)} y ${fmt(hi)}`}>
        <line className="st-baseline" x1={0} x2={W} y1={H + 0.5} y2={H + 0.5} />
        {bins.map((b, i) => (
          <g key={i} className="st-bin">
            <rect className="st-hit" x={i * bw} y={0} width={bw} height={H}>
              <title>{`${fmt(b.from)} a ${fmt(b.to)}: ${b.count} (${((b.count / n) * 100).toFixed(1).replace('.', ',')} %)`}</title>
            </rect>
            {b.count > 0 && <rect className="st-bar" x={i * bw + 1} y={sy(b.count)} width={Math.max(bw - 2, 0.5)} height={H - sy(b.count)} rx={1.5} />}
          </g>
        ))}
        {path && <path className="st-fit" d={path} />}
      </svg>
      <Axis lo={lo} hi={hi} fmt={fmt} label={label} />
    </figure>
  );
}

export function BoxChart({ box, min, max, fmt }: { box: Box; min: number; max: number; fmt: Fmt }) {
  const sx = scale(min, max, PAD, W - PAD), y = 18;
  const tip = `Mediana ${fmt(box.median)} · cuartiles ${fmt(box.q1)} y ${fmt(box.q3)} · bigotes ${fmt(box.low)} a ${fmt(box.high)}${box.outliers.length ? ` · ${box.outliers.length} atípico${box.outliers.length > 1 ? 's' : ''}` : ''}`;
  return (
    <figure className="st-chart st-box" aria-label="Diagrama de caja">
      <svg viewBox={`0 0 ${W} 36`} role="img" aria-label={tip}>
        <title>{tip}</title>
        <line className="st-whisker" x1={sx(box.low)} x2={sx(box.q1)} y1={y} y2={y} />
        <line className="st-whisker" x1={sx(box.q3)} x2={sx(box.high)} y1={y} y2={y} />
        <line className="st-whisker" x1={sx(box.low)} x2={sx(box.low)} y1={y - 6} y2={y + 6} />
        <line className="st-whisker" x1={sx(box.high)} x2={sx(box.high)} y1={y - 6} y2={y + 6} />
        <rect className="st-boxrect" x={sx(box.q1)} y={y - 11} width={Math.max(sx(box.q3) - sx(box.q1), 1)} height={22} rx={3} />
        <line className="st-median" x1={sx(box.median)} x2={sx(box.median)} y1={y - 11} y2={y + 11} />
        {box.outliers.map((o, i) => (
          <circle key={i} className="st-outlier" cx={sx(o)} cy={y} r={3}>
            <title>{`Atípico: ${fmt(o)}`}</title>
          </circle>
        ))}
      </svg>
    </figure>
  );
}

/** Points against a reference line (Q-Q: theory vs data; scatter: x vs y with a fitted curve). */
export function PointsChart({ points, line, fmt, xLabel, yLabel, title }: { points: { x: number; y: number }[]; line?: (x: number) => number; fmt: Fmt; xLabel: string; yLabel: string; title: string }) {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const curve = line ? Array.from({ length: 61 }, (_, i) => x0 + ((x1 - x0) * i) / 60).map((x) => [x, line(x)] as const).filter(([, y]) => Number.isFinite(y)) : [];
  const yAll = [...ys, ...curve.map(([, y]) => y)];
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  // The curve may run a little past the data, not off to infinity.
  const span = y1 - y0 || 1;
  y0 = Math.max(Math.min(...yAll), y0 - span * 0.25);
  y1 = Math.min(Math.max(...yAll), y1 + span * 0.25);
  const sx = scale(x0, x1, PAD + 2, W - PAD - 2), sy = scale(y0, y1, H - PAD, PAD);
  // The curve is drawn only where it stays inside the chart: a new stroke each time it comes back.
  let path = '', inside = false;
  for (const [x, y] of curve) {
    const ok = y >= y0 && y <= y1;
    if (ok) path += `${inside ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`;
    inside = ok;
  }
  return (
    <figure className="st-chart" aria-label={title}>
      <div className="st-ylabel">{yLabel}: {fmt(y0)} a {fmt(y1)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${points.length} puntos`}>
        <rect className="st-frame" x={0.5} y={0.5} width={W - 1} height={H - 1} />
        {path && <path className="st-fit" d={path} />}
        {points.map((p, i) => (
          <circle key={i} className="st-pt" cx={sx(p.x)} cy={sy(p.y)} r={3}>
            <title>{`${xLabel} ${fmt(p.x)} · ${yLabel} ${fmt(p.y)}`}</title>
          </circle>
        ))}
      </svg>
      <Axis lo={x0} hi={x1} fmt={fmt} label={xLabel} />
    </figure>
  );
}
