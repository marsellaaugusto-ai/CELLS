import { useEffect, useRef, useState } from 'react';
import { complexLabel } from '../../engine/complex';
import { niceTicks, plotView, zoomAt, type Trajectory } from '../../programs/trajectory';
import { varTex } from '../../programs/tex';
import { MathTex } from '../MathTex';

const W = 360,
  H = 320,
  PAD = 30;
/** More arrows than this, in all, are drawn as plain lines (still a point per value under the pointer). */
const MAX_ARROWS = 1500;

const num = (v: number) =>
  String(Number(v.toPrecision(4)))
    .replace('.', ',')
    .replace('-', '−');

/** One path to draw: the sample's, or one from another starting value to compare. */
export interface Series {
  key: string;
  /** The starting value as written (3+4i). */
  label: string;
  /** Its color: the mode's for the sample, the palette's for the others. */
  color: string;
  trajectory: Trajectory;
}

/**
 * The paths of a frame's state: each value a point and an arrow to the next one. Complex values
 * on the complex plane (with the unit circle), real ones against the round. The first series is
 * the sample's: the round looked at in Recorrer is marked on it, and a click on one of its points
 * goes to that round.
 */
export function TrajectoryPlot({ series, state, current, onPick }: {
  series: Series[];
  /** The state's name (n): points are n₀, n₁… */
  state: string;
  /** The round looked at in Recorrer (point k → k+1 of the first series), or null at the end. */
  current: number | null;
  onPick(k: number): void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<{ s: number; i: number } | null>(null);
  const complex = series.some((s) => s.trajectory.complex);
  const xys = series.map((s) => (complex ? s.trajectory.points.map((z) => [z.re, z.im] as [number, number]) : s.trajectory.points.map((z, k) => [k, z.re] as [number, number])));
  const [range, setRange] = useState<{ x: [number, number]; y: [number, number] } | null>(null);
  const v = plotView(xys.flat(), W, H, PAD, complex, range ?? undefined);
  const view = useRef(v);
  view.current = v;
  // Other paths drawn: all of them in view again.
  const shape = series.map((s) => `${s.label}:${s.trajectory.points.length}`).join('|');
  useEffect(() => setRange(null), [shape, complex]);
  // The wheel zooms around the pointer (a native listener, so the page doesn't scroll).
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const px = ((e.clientX - r.left) * W) / r.width,
        py = ((e.clientY - r.top) * H) / r.height;
      setRange(zoomAt(view.current, px, py, e.deltaY > 0 ? 1.25 : 0.8, W, H, PAD));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const ats = xys.map((xy) => xy.map(([x, y]) => [v.px(x), v.py(y)] as [number, number]));
  const xt = niceTicks(v.x[0], v.x[1], 5);
  const yt = niceTicks(v.y[0], v.y[1], 5);
  const total = ats.reduce((t, a) => t + a.length - 1, 0);
  const arrows = total <= MAX_ARROWS;
  const ox = v.px(0),
    oy = v.py(0);
  const unit = complex ? { cx: ox, cy: oy, r: v.px(1) - ox } : null;
  const main = series[0];
  const n = main.trajectory.points.length;

  const nearest = (clientX: number, clientY: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r?.width) return null;
    const x = ((clientX - r.left) * W) / r.width,
      y = ((clientY - r.top) * H) / r.height;
    let best: { s: number; i: number } | null = null,
      d = 14 * 14;
    // The sample's points win a tie: it is drawn on top.
    ats.forEach((at, s) =>
      at.forEach(([px, py], i) => {
        const e = (px - x) ** 2 + (py - y) ** 2;
        if (e < d || (e === d && s === 0)) {
          d = e;
          best = { s, i };
        }
      }),
    );
    return best as { s: number; i: number } | null;
  };

  const shown = hover ?? (current !== null ? { s: 0, i: Math.min(current, n - 1) } : null);
  // The sample last, so it is on top.
  const order = series.map((_, s) => s).reverse();
  return (
    <figure className="pg-plot">
      <figcaption className="pg-plot-title">
        <MathTex tex={varTex(state, 'k')} display={false} className="pg-inline-tex" />
        {complex ? ' en el plano complejo' : ' en cada vuelta'}
        <span className="pg-plot-count">{series.length > 1 ? `${series.length} recorridos` : `${n} ${n === 1 ? 'valor' : 'valores'}`}</span>
        <span className="pg-plot-zoom" role="group" aria-label="Zoom del gráfico">
          <button type="button" aria-label="Alejar el gráfico" title="Alejar (o la rueda sobre el gráfico)" onClick={() => setRange(zoomAt(v, W / 2, H / 2, 1.5, W, H, PAD))}>
            −
          </button>
          <button type="button" aria-label="Acercar el gráfico" title="Acercar (o la rueda sobre el gráfico, donde está el puntero)" onClick={() => setRange(zoomAt(v, W / 2, H / 2, 1 / 1.5, W, H, PAD))}>
            +
          </button>
          <button type="button" className="pg-plot-all" disabled={!range} onClick={() => setRange(null)}>
            Ver todo
          </button>
        </span>
      </figcaption>
      <svg
        ref={svgRef}
        className="pg-plot-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Recorrido de ${state}: ${n} valores${complex ? ' en el plano complejo' : ''}, de ${complexLabel(main.trajectory.points[0])} a ${complexLabel(main.trajectory.points[n - 1])}${series.length > 1 ? `, y ${series.length - 1} más para comparar` : ''}`}
        onPointerMove={(e) => setHover(nearest(e.clientX, e.clientY))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const h = nearest(e.clientX, e.clientY);
          if (h && h.s === 0) onPick(h.i);
        }}
      >
        <defs>
          <clipPath id="pg-plot-area">
            <rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} />
          </clipPath>
          {series.map((s, i) => (
            <marker key={s.key} id={`pg-plot-arrow-${i}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0 0 L10 5 L0 10 z" style={{ fill: s.color }} />
            </marker>
          ))}
          <marker id="pg-plot-arrow-now" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0 0 L10 5 L0 10 z" className="pg-plot-head-now" />
          </marker>
        </defs>
        <g className="pg-plot-grid">
          {xt.map((t) => (
            <line key={`x${t}`} x1={v.px(t)} x2={v.px(t)} y1={PAD} y2={H - PAD} />
          ))}
          {yt.map((t) => (
            <line key={`y${t}`} x1={PAD} x2={W - PAD} y1={v.py(t)} y2={v.py(t)} />
          ))}
        </g>
        <g className="pg-plot-axes">
          {oy >= PAD && oy <= H - PAD && <line x1={PAD} x2={W - PAD} y1={oy} y2={oy} />}
          {complex && ox >= PAD && ox <= W - PAD && <line x1={ox} x2={ox} y1={PAD} y2={H - PAD} />}
        </g>
        <g className="pg-plot-ticks">
          {xt.map((t) => (
            <text key={`xl${t}`} x={v.px(t)} y={H - PAD + 13} textAnchor="middle">
              {num(t)}
            </text>
          ))}
          {yt.map((t) => (
            <text key={`yl${t}`} x={PAD - 5} y={v.py(t) + 3} textAnchor="end">
              {complex && t !== 0 ? `${num(t)}i` : num(t)}
            </text>
          ))}
          <text x={W - PAD} y={H - 6} textAnchor="end" className="pg-plot-axis-name">
            {complex ? 'Re' : 'vuelta k'}
          </text>
          <text x={6} y={PAD - 12} className="pg-plot-axis-name">
            {complex ? 'Im' : state}
          </text>
        </g>
        <g clipPath="url(#pg-plot-area)">
          {unit && unit.r > 4 && (
            <circle className="pg-plot-unit" cx={unit.cx} cy={unit.cy} r={unit.r}>
              <title>|z| = 1</title>
            </circle>
          )}
          {order.map((s) => (
            <Path key={series[s].key} at={ats[s]} color={series[s].color} marker={`pg-plot-arrow-${s}`} arrows={arrows} current={s === 0 ? current : null} index={s} />
          ))}
          {shown !== null && <circle className="pg-plot-hover" cx={ats[shown.s][shown.i][0]} cy={ats[shown.s][shown.i][1]} r={7} />}
        </g>
      </svg>
      <div className="pg-plot-read" aria-live="polite">
        {shown !== null ? (
          <>
            {series.length > 1 && <i className="pg-swatch" style={{ background: series[shown.s].color }} />}
            <MathTex tex={varTex(state, String(shown.i))} display={false} className="pg-inline-tex" /> = <b>{complexLabel(series[shown.s].trajectory.points[shown.i], 6)}</b>
            {complex && <span className="pg-muted"> · |z| = {num(Math.hypot(series[shown.s].trajectory.points[shown.i].re, series[shown.s].trajectory.points[shown.i].im))}</span>}
            {series.length > 1 && <span className="pg-muted"> · desde {series[shown.s].label}</span>}
          </>
        ) : (
          <span className="pg-muted">
            ○ inicio <MathTex tex={varTex(state, '0')} display={false} className="pg-inline-tex" /> = {complexLabel(main.trajectory.points[0], 6)} · ● final ={' '}
            {complexLabel(main.trajectory.points[n - 1], 6)}
          </span>
        )}
      </div>
      <p className="pg-plot-hint">Rueda del mouse: acercar o alejar · clic en un punto: ir a esa vuelta en Recorrer.</p>
      {main.trajectory.skipped > 0 && <p className="pg-plot-note">{main.trajectory.skipped} valores no son números y no se dibujan.</p>}
      {!arrows && <p className="pg-plot-note">Son muchas vueltas: se dibujan las líneas sin flechas.</p>}
    </figure>
  );
}

/** One series: its steps as arrows (older lighter, newer darker), its points, its start and its end. */
function Path({ at, color, marker, arrows, current, index }: { at: [number, number][]; color: string; marker: string; arrows: boolean; current: number | null; index: number }) {
  const n = at.length;
  // Older steps lighter, newer darker: the order reads without numbers.
  const shade = (i: number) => 0.3 + 0.7 * (n <= 2 ? 1 : i / (n - 2));
  return (
    <g className={`pg-plot-series pg-plot-series-${index}`} style={{ color }}>
      {arrows ? (
        at.slice(1).map(([x2, y2], i) => {
          const [x1, y1] = at[i];
          const len = Math.hypot(x2 - x1, y2 - y1);
          if (len < 1) return null;
          // From the edge of one point to the edge of the next.
          const cut = Math.min(5, len / 3),
            ux = (x2 - x1) / len,
            uy = (y2 - y1) / len;
          const now = current === i;
          return (
            <line
              key={i}
              className={now ? 'pg-plot-step pg-plot-now' : 'pg-plot-step'}
              x1={x1 + ux * cut}
              y1={y1 + uy * cut}
              x2={x2 - ux * cut}
              y2={y2 - uy * cut}
              style={now ? undefined : { opacity: shade(i) }}
              markerEnd={now ? 'url(#pg-plot-arrow-now)' : `url(#${marker})`}
            />
          );
        })
      ) : (
        <polyline className="pg-plot-step" points={at.map((p) => p.join(',')).join(' ')} />
      )}
      {n <= 400 && at.map(([x, y], i) => <circle key={i} className="pg-plot-point" cx={x} cy={y} r={2.6} />)}
      <circle className="pg-plot-start" cx={at[0][0]} cy={at[0][1]} r={5} />
      <circle className="pg-plot-end" cx={at[n - 1][0]} cy={at[n - 1][1]} r={4.5} />
    </g>
  );
}
