import { useEffect, useRef, useState } from 'react';
import { complexLabel } from '../../engine/complex';
import { niceTicks, plotView, trajectoryOf, zoomAt, type Trajectory } from '../../programs/trajectory';
import type { FrameTrace } from '../../programs/run';
import type { IterateNode, Program, PValue } from '../../programs/types';
import type { Scrub } from './Recorrer';
import { varTex } from '../../programs/tex';
import { MathTex } from '../MathTex';

const W = 360,
  H = 320,
  PAD = 30;
/** More arrows than this are drawn as a plain line (still a point per value under the pointer). */
const MAX_ARROWS = 1500;

const num = (v: number) =>
  String(Number(v.toPrecision(4)))
    .replace('.', ',')
    .replace('-', '−');

/**
 * The path of a frame's state: each value a point and an arrow to the next one. Complex values
 * on the complex plane (with the unit circle), real ones against the round. The round looked at
 * in Recorrer is marked; a click on a point goes to its round.
 */
export function TrajectoryPlot({
  trajectory,
  state,
  current,
  onPick,
}: {
  trajectory: Trajectory;
  /** The state's name (n): points are n₀, n₁… */
  state: string;
  /** The round looked at in Recorrer (point k → k+1), or null at the end. */
  current: number | null;
  onPick(k: number): void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { points, complex } = trajectory;
  const xy: [number, number][] = complex ? points.map((z) => [z.re, z.im]) : points.map((z, k) => [k, z.re]);
  const [range, setRange] = useState<{ x: [number, number]; y: [number, number] } | null>(null);
  const v = plotView(xy, W, H, PAD, complex, range ?? undefined);
  const view = useRef(v);
  view.current = v;
  // Another path drawn: all of it in view again.
  const first = points[0];
  useEffect(() => setRange(null), [first?.re, first?.im, points.length, complex]);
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
  const at = xy.map(([x, y]) => [v.px(x), v.py(y)] as [number, number]);
  const xt = niceTicks(v.x[0], v.x[1], 5);
  const yt = niceTicks(v.y[0], v.y[1], 5);
  const n = points.length;
  const arrows = n - 1 <= MAX_ARROWS;
  // Older steps lighter, newer darker: the order reads without numbers.
  const shade = (i: number) => 0.3 + 0.7 * (n <= 2 ? 1 : i / (n - 2));
  const ox = v.px(0),
    oy = v.py(0);
  const unit = complex ? { cx: ox, cy: oy, r: v.px(1) - ox } : null;

  const nearest = (clientX: number, clientY: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r?.width) return null;
    const x = ((clientX - r.left) * W) / r.width,
      y = ((clientY - r.top) * H) / r.height;
    let best: number | null = null,
      d = 14 * 14;
    at.forEach(([px, py], i) => {
      const e = (px - x) ** 2 + (py - y) ** 2;
      if (e <= d) {
        d = e;
        best = i;
      }
    });
    return best;
  };

  const shown = hover ?? (current !== null ? Math.min(current, n - 1) : null);
  return (
    <figure className="pg-plot">
      <figcaption className="pg-plot-title">
        <MathTex tex={varTex(state, 'k')} display={false} className="pg-inline-tex" />
        {complex ? ' en el plano complejo' : ' en cada vuelta'}
        <span className="pg-plot-count">
          {n} {n === 1 ? 'valor' : 'valores'}
        </span>
        {range && (
          <button type="button" className="pg-plot-all" onClick={() => setRange(null)}>
            Ver todo
          </button>
        )}
      </figcaption>
      <svg
        ref={svgRef}
        className="pg-plot-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Recorrido de ${state}: ${n} valores${complex ? ' en el plano complejo' : ''}, de ${complexLabel(points[0])} a ${complexLabel(points[n - 1])}`}
        onPointerMove={(e) => setHover(nearest(e.clientX, e.clientY))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const i = nearest(e.clientX, e.clientY);
          if (i !== null) onPick(i);
        }}
      >
        <defs>
          <clipPath id="pg-plot-area">
            <rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} />
          </clipPath>
          <marker id="pg-plot-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0 0 L10 5 L0 10 z" className="pg-plot-head" />
          </marker>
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
                  markerEnd={now ? 'url(#pg-plot-arrow-now)' : 'url(#pg-plot-arrow)'}
                />
              );
            })
          ) : (
            <polyline className="pg-plot-step" points={at.map((p) => p.join(',')).join(' ')} />
          )}
          {n <= 400 && at.map(([x, y], i) => <circle key={i} className="pg-plot-point" cx={x} cy={y} r={2.6} />)}
          <circle className="pg-plot-start" cx={at[0][0]} cy={at[0][1]} r={5} />
          <circle className="pg-plot-end" cx={at[n - 1][0]} cy={at[n - 1][1]} r={4.5} />
          {shown !== null && <circle className="pg-plot-hover" cx={at[shown][0]} cy={at[shown][1]} r={7} />}
        </g>
      </svg>
      <div className="pg-plot-read" aria-live="polite">
        {shown !== null ? (
          <>
            <MathTex tex={varTex(state, String(shown))} display={false} className="pg-inline-tex" /> = <b>{complexLabel(points[shown], 6)}</b>
            {complex && <span className="pg-muted"> · |z| = {num(Math.hypot(points[shown].re, points[shown].im))}</span>}
          </>
        ) : (
          <span className="pg-muted">
            ○ inicio <MathTex tex={varTex(state, '0')} display={false} className="pg-inline-tex" /> = {complexLabel(points[0], 6)} · ● final ={' '}
            {complexLabel(points[n - 1], 6)}
          </span>
        )}
      </div>
      <p className="pg-plot-hint">Rueda del mouse: acercar o alejar · clic en un punto: ir a esa vuelta en Recorrer.</p>
      {trajectory.skipped > 0 && <p className="pg-plot-note">{trajectory.skipped} valores no son números y no se dibujan.</p>}
      {!arrows && <p className="pg-plot-note">Son muchas vueltas: se dibuja la línea sin flechas.</p>}
    </figure>
  );
}

/** The states of the Iterar frames that have something to draw, as «frame · state». */
export function plottable(program: Program, values: Map<string, PValue>): { frame: IterateNode; state: string; trajectory: Trajectory }[] {
  return program.nodes.flatMap((f) =>
    f.kind === 'iterate'
      ? f.states.flatMap((s) => {
          const t = trajectoryOf(values.get(`${f.id}:hist:${s}`));
          return t ? [{ frame: f, state: s, trajectory: t }] : [];
        })
      : [],
  );
}

/** Gráfico: the panel beside the canvas, with the state to draw chosen when there are several. */
export function TrajectoryPanel({
  program,
  values,
  traces,
  scrub,
  setScrub,
  onClose,
}: {
  program: Program;
  values: Map<string, PValue>;
  traces: Map<string, FrameTrace>;
  scrub: Scrub | null;
  setScrub(s: Scrub | null): void;
  onClose(): void;
}) {
  const all = plottable(program, values);
  const [pick, setPick] = useState(0);
  // The frame Recorrer looks at goes first.
  const fromScrub = scrub ? all.findIndex((a) => a.frame.id === scrub.frame) : -1;
  const chosen = all[pick] && (fromScrub < 0 || all[pick].frame.id === scrub?.frame) ? all[pick] : all[Math.max(0, fromScrub)];
  return (
    <aside className="pg-plot-panel" aria-label="Gráfico del recorrido">
      <div className="pg-plot-bar">
        <strong>Gráfico</strong>
        {all.length > 1 && (
          <select className="pg-select" aria-label="Qué dibujar" value={all.indexOf(chosen)} onChange={(e) => setPick(Number(e.target.value))}>
            {all.map((a, i) => (
              <option key={`${a.frame.id}:${a.state}`} value={i}>
                {(a.frame.label || 'Iterar') + ' · ' + a.state}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="pg-tool" aria-label="Cerrar el gráfico" title="Cerrar" onClick={onClose}>
          ×
        </button>
      </div>
      {chosen ? (
        <TrajectoryPlot
          trajectory={chosen.trajectory}
          state={chosen.state}
          current={scrub?.frame === chosen.frame.id ? scrub.k : null}
          onPick={(k) =>
            setScrub({
              frame: chosen.frame.id,
              k: Math.max(0, Math.min(k, (traces.get(chosen.frame.id)?.rounds.length ?? 1) - 1)),
            })
          }
        />
      ) : (
        <p className="pg-muted pg-plot-empty">
          Cuando el programa tenga un marco Iterar, acá se dibuja el recorrido de sus valores: cada valor un punto y una flecha al siguiente.
        </p>
      )}
    </aside>
  );
}
