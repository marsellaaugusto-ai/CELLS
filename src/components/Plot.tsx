import { useEffect, useRef, useState, type ReactNode } from 'react';
import { niceTicks, type ChartData, type ChartType } from '../model/charts';
import { maxOf, minOf } from '../model/extremes';
import { FinancePlot } from './FinancePlot';

// One SVG chart for the sheet's charts and the Ecuación panel's function plot: columns, bars,
// lines, areas, X-Y points and pies, with a legend, light grid, and the values on hover.

const series = (i: number) => `var(--series-${(i % 8) + 1})`;
const defaultFmt = new Intl.NumberFormat('es-AR', { maximumSignificantDigits: 4 });
const fmtDefault = (v: number) => (Math.abs(v) >= 1e7 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(2) : defaultFmt.format(v));

interface Props {
  kind: ChartType;
  data: ChartData;
  stacked?: boolean;
  xLabel?: string;
  yLabel?: string;
  /** A vertical guide on a numeric X axis, e.g. the value the sheet has now. */
  marker?: { x: number; label: string };
  fmt?: (v: number) => string;
  height?: number;
  /** Shown when there is nothing to draw. */
  empty?: ReactNode;
}


/** A bar with its free end rounded (4px) and the end on the baseline square. */
function bar(x: number, y: number, w: number, h: number, end: 'top' | 'bottom' | 'right' | 'left') {
  const r = Math.max(0, Math.min(4, (end === 'top' || end === 'bottom' ? w : h) / 2, end === 'top' || end === 'bottom' ? h : w));
  if (w <= 0 || h <= 0) return '';
  switch (end) {
    case 'top': return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
    case 'bottom': return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
    case 'right': return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
    case 'left': return `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w}Z`;
  }
}

export function Plot({ kind, data, stacked, xLabel, yLabel, marker, fmt = fmtDefault, height = 260, empty }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(240, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = data.categories.length;
  // Horizontal bars carry their names on the left: make room for them (up to 12 characters).
  const longest = Math.max(0, ...data.categories.map((c) => Math.min(12, c.length)));
  const M = { top: 14, right: 28, bottom: 40, left: kind === 'bar' ? Math.max(58, 16 + longest * 7) : 58 };
  const hasData = data.series.some((s) => s.values.some((v) => v !== null));
  if (!hasData) return <div ref={box} className="plot"><p className="empty">{empty ?? 'No hay números para graficar en estos datos.'}</p></div>;

  if (kind === 'waterfall' || kind === 'cashflow')
    return (
      <div ref={box} className="plot">
        <FinancePlot kind={kind} data={data} width={width} height={height} fmt={fmt} />
      </div>
    );

  const legendItems = kind === 'pie' ? data.categories.slice(0, 8).concat(n > 8 ? ['Otros'] : []) : data.series.map((s) => s.name);
  const legend = (kind === 'pie' || data.series.length > 1) && (
    <div className="plot-legend">
      {legendItems.map((name, i) => (
        <span key={i}>
          <i style={{ background: series(i) }} />
          {name}
        </span>
      ))}
    </div>
  );

  const W = width, H = height;
  const iw = W - M.left - M.right, ih = H - M.top - M.bottom;
  const tip = (body: ReactNode) =>
    hover && (
      <div className="plot-tip" style={{ left: Math.min(hover.x + 12, W - 180), top: Math.max(0, hover.y - 10) }}>
        {body}
      </div>
    );

  // ---- Pie -------------------------------------------------------------------
  if (kind === 'pie') {
    const vals = data.series[0].values.map((v) => Math.max(0, v ?? 0));
    const slices = vals.slice(0, 8).concat(n > 8 ? [vals.slice(8).reduce((a, b) => a + b, 0)] : []);
    const total = slices.reduce((a, b) => a + b, 0) || 1;
    const R = Math.min(iw, ih + M.bottom) / 2 - 4, cx = W / 2, cy = (H - 10) / 2;
    let a0 = -Math.PI / 2;
    return (
      <div ref={box} className="plot">
        {legend}
        <svg width={W} height={H} role="img" aria-label={`Torta de ${data.series[0].name}`} onMouseLeave={() => setHover(null)}>
          {slices.map((v, i) => {
            const a1 = a0 + (v / total) * Math.PI * 2;
            const large = a1 - a0 > Math.PI ? 1 : 0;
            const p = (a: number) => `${cx + R * Math.cos(a)},${cy + R * Math.sin(a)}`;
            const d = v >= total ? `M${cx - R},${cy}a${R},${R} 0 1,0 ${2 * R},0a${R},${R} 0 1,0 ${-2 * R},0` : `M${cx},${cy}L${p(a0)}A${R},${R} 0 ${large},1 ${p(a1)}Z`;
            a0 = a1;
            return (
              <path key={i} d={d} fill={series(i)} stroke="var(--well)" strokeWidth={2} opacity={hover && hover.i !== i ? 0.55 : 1}
                onMouseMove={(e) => setHover({ i, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })} />
            );
          })}
        </svg>
        {tip(hover && <><b>{legendItems[hover.i]}</b><span>{fmt(slices[hover.i])} · {((slices[hover.i] / total) * 100).toFixed(1)} %</span></>)}
      </div>
    );
  }

  // ---- Axes ----------------------------------------------------------------------
  const numericX = kind === 'scatter' || data.numericX;
  const horizontal = kind === 'bar';
  const stack = stacked && (kind === 'column' || kind === 'bar' || kind === 'area');
  const all: number[] = [];
  if (stack) {
    for (let j = 0; j < n; j++) {
      let up = 0, down = 0;
      for (const s of data.series) {
        const v = s.values[j] ?? 0;
        if (v >= 0) up += v; else down += v;
      }
      all.push(up, down);
    }
  } else for (const s of data.series) for (const v of s.values) if (v !== null) all.push(v);
  const baseZero = kind === 'column' || kind === 'bar' || kind === 'area';
  const lo = minOf(all, baseZero ? 0 : Infinity), hi = maxOf(all, baseZero ? 0 : -Infinity);
  const vTicks = niceTicks(lo, hi);
  const vMin = vTicks[0], vMax = vTicks[vTicks.length - 1];
  const xsNum = data.xs.filter((x): x is number => x !== null);
  const xTicks = numericX ? niceTicks(minOf(xsNum, marker?.x ?? Infinity), maxOf(xsNum, marker?.x ?? -Infinity)) : [];
  const xMin = xTicks[0], xMax = xTicks[xTicks.length - 1];

  // value → pixel along the value axis; category or x → pixel along the other.
  const vPix = (v: number) => (horizontal ? M.left + ((v - vMin) / (vMax - vMin)) * iw : M.top + ih - ((v - vMin) / (vMax - vMin)) * ih);
  const band = (horizontal ? ih : iw) / Math.max(1, n);
  const cPix = (j: number) => (horizontal ? M.top + band * (j + 0.5) : M.left + band * (j + 0.5));
  const xPix = (x: number) => M.left + ((x - xMin) / (xMax - xMin || 1)) * iw;
  const posOf = (j: number) => (numericX ? xPix(data.xs[j] ?? xMin) : cPix(j));

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const { offsetX: mx, offsetY: my } = e.nativeEvent;
    let best = 0, dist = Infinity;
    for (let j = 0; j < n; j++) {
      if (numericX && data.xs[j] === null) continue;
      const d = Math.abs((horizontal ? my : mx) - posOf(j));
      if (d < dist) [best, dist] = [j, d];
    }
    setHover({ i: best, x: mx, y: my });
  };

  const grid = vTicks.map((t) => (
    <g key={t}>
      {horizontal ? (
        <line x1={vPix(t)} x2={vPix(t)} y1={M.top} y2={M.top + ih} className={t === 0 ? 'plot-zero' : 'plot-grid'} />
      ) : (
        <line x1={M.left} x2={M.left + iw} y1={vPix(t)} y2={vPix(t)} className={t === 0 ? 'plot-zero' : 'plot-grid'} />
      )}
      {horizontal ? (
        <text x={vPix(t)} y={M.top + ih + 16} textAnchor="middle" className="plot-tick">{fmt(t)}</text>
      ) : (
        <text x={M.left - 8} y={vPix(t) + 4} textAnchor="end" className="plot-tick">{fmt(t)}</text>
      )}
    </g>
  ));
  const every = Math.ceil(n / Math.max(1, Math.floor((horizontal ? ih / 18 : iw / 70))));
  const catLabels = numericX
    ? xTicks.map((t) => <text key={t} x={xPix(t)} y={M.top + ih + 16} textAnchor="middle" className="plot-tick">{fmt(t)}</text>)
    : data.categories.map((c, j) =>
        j % every ? null : horizontal ? (
          <text key={j} x={M.left - 8} y={cPix(j) + 4} textAnchor="end" className="plot-tick">{c.length > 12 ? `${c.slice(0, 11)}…` : c}</text>
        ) : (
          <text key={j} x={cPix(j)} y={M.top + ih + 16} textAnchor="middle" className="plot-tick">{c.length > 12 ? `${c.slice(0, 11)}…` : c}</text>
        ),
      );

  const marks: ReactNode[] = [];
  const S = data.series.length;
  if (kind === 'column' || kind === 'bar') {
    const groupW = band * 0.78, w = stack ? groupW : Math.max(1, groupW / S - 2);
    for (let j = 0; j < n; j++) {
      let up = 0, down = 0;
      data.series.forEach((s, i) => {
        const v = s.values[j];
        if (v === null) return;
        const from = stack ? (v >= 0 ? up : down) : 0, to = from + v;
        if (stack) v >= 0 ? (up = to) : (down = to);
        const off = stack ? -groupW / 2 : -groupW / 2 + i * (w + 2);
        const a = vPix(Math.min(from, to)), b = vPix(Math.max(from, to));
        const topOfStack = !stack || i === S - 1 || data.series.slice(i + 1).every((t) => (t.values[j] ?? 0) === 0 || Math.sign(t.values[j]!) !== Math.sign(v));
        const d = horizontal
          ? bar(a, cPix(j) + off, b - a, w, v >= 0 ? (topOfStack ? 'right' : 'right') : 'left')
          : bar(cPix(j) + off, b, w, a - b, v >= 0 ? 'top' : 'bottom');
        marks.push(<path key={`${i}-${j}`} d={d} fill={series(i)} stroke={stack ? 'var(--well)' : 'none'} strokeWidth={stack ? 1 : 0} opacity={hover && hover.i !== j ? 0.6 : 1} />);
      });
    }
  } else {
    let base = data.series[0].values.map(() => 0);
    data.series.forEach((s, i) => {
      const pts = s.values.map((v, j) => (v === null || (numericX && data.xs[j] === null) ? null : { x: posOf(j), y: vPix(stack ? base[j] + v : v), y0: vPix(stack ? base[j] : Math.max(vMin, Math.min(0, vMax))) }));
      if (kind !== 'scatter') {
        // Runs of points without gaps; a missing value breaks the line.
        const runs: { x: number; y: number; y0: number }[][] = [[]];
        for (const p of pts) p ? runs[runs.length - 1].push(p) : runs[runs.length - 1].length && runs.push([]);
        runs.filter((r) => r.length).forEach((r, k) => {
          const line = r.map((p, q) => `${q ? 'L' : 'M'}${p.x},${p.y}`).join('');
          if (kind === 'area') {
            const back = r.slice().reverse().map((p) => `L${p.x},${p.y0}`).join('');
            marks.push(<path key={`a${i}-${k}`} d={`${line}${back}Z`} fill={series(i)} opacity={0.22} />);
          }
          marks.push(<path key={`l${i}-${k}`} d={line} fill="none" stroke={series(i)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />);
          if (r.length === 1) marks.push(<circle key={`p${i}-${k}`} cx={r[0].x} cy={r[0].y} r={3} fill={series(i)} />);
        });
      } else {
        pts.forEach((p, j) => p && marks.push(<circle key={`s${i}-${j}`} cx={p.x} cy={p.y} r={4} fill={series(i)} stroke="var(--well)" strokeWidth={2} />));
      }
      if (stack) base = base.map((b, j) => b + (s.values[j] ?? 0));
    });
  }

  const hi2 = hover ? hover.i : -1;
  const guide = hover && !horizontal && kind !== 'column' && (
    <line x1={posOf(hi2)} x2={posOf(hi2)} y1={M.top} y2={M.top + ih} className="plot-cross" />
  );
  const dots = hover && kind !== 'column' && kind !== 'bar'
    ? data.series.map((s, i) => {
        const v = s.values[hi2];
        if (v === null) return null;
        const y = stack ? data.series.slice(0, i + 1).reduce((a, t) => a + (t.values[hi2] ?? 0), 0) : v;
        return <circle key={`h${i}`} cx={posOf(hi2)} cy={vPix(y)} r={4.5} fill={series(i)} stroke="var(--well)" strokeWidth={2} />;
      })
    : null;

  return (
    <div ref={box} className="plot">
      {legend}
      <svg width={W} height={H} role="img" aria-label={`Gráfico de ${data.series.map((s) => s.name).join(', ')}`} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {grid}
        {catLabels}
        {marker && numericX && (
          <g>
            <line x1={xPix(marker.x)} x2={xPix(marker.x)} y1={M.top} y2={M.top + ih} className="plot-marker" />
            <text x={xPix(marker.x) + 4} y={M.top + 10} className="plot-tick plot-marker-label">{marker.label}</text>
          </g>
        )}
        {marks}
        {guide}
        {dots}
        {yLabel && <text transform={`translate(12 ${M.top + ih / 2}) rotate(-90)`} textAnchor="middle" className="plot-axis">{yLabel}</text>}
        {xLabel && <text x={M.left + iw / 2} y={H - 4} textAnchor="middle" className="plot-axis">{xLabel}</text>}
      </svg>
      {tip(
        hover && (
          <>
            <b>{numericX ? `${xLabel ?? 'x'} = ${fmt(data.xs[hi2] ?? 0)}` : data.categories[hi2]}</b>
            {data.series.map((s, i) => (
              <span key={i}>
                <i style={{ background: series(i) }} />
                {S > 1 ? `${s.name}: ` : ''}
                {s.values[hi2] === null ? '—' : fmt(s.values[hi2]!)}
              </span>
            ))}
          </>
        ),
      )}
    </div>
  );
}
