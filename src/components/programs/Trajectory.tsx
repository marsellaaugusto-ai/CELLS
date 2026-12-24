import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { WheelHint, useWheelHint, wheelZooms } from '../WheelHint';
import { complexLabel as decimalLabel, type Complex } from '../../engine/complex';
import { exactDisplay, onExactDisplay, shownComplex, toggleExactDisplay } from '../../engine/exact';
import { exactComplexLabel, parseExactComplex } from '../../exact/complexText';

/** A value of the path as the Exacto switch says. */
const complexLabel = (z: Complex, digits?: number) => shownComplex(z, (w) => decimalLabel(w, digits));

/** Point i of a path: with fractions on, the exact text if a calculation with fractions wrote it. */
function pointLabel(t: Trajectory, i: number, fractions: boolean): string {
  const text = t.texts?.[i];
  const q = fractions && text ? parseExactComplex(text) : null;
  // Long fractions wrap after a / or before a sign, never inside 2¹⁵¹.
  return q ? exactComplexLabel(q).replace(/\//g, '/\u200b').replace(/(.)([+-])/g, '$1\u200b$2') : complexLabel(t.points[i], 6);
}

/** The switch between fractions and decimals, shared with the top bar's (Ctrl+Mayús+F). */
export function FractionToggle() {
  const on = useSyncExternalStore(onExactDisplay, exactDisplay);
  return (
    <button type="button" className="exact-toggle pg-frac-toggle" aria-pressed={on} onClick={toggleExactDisplay} title="Ver los valores como fracciones o como decimales (Ctrl+Mayús+F)">
      {on ? '½ Fracción' : '0,5 Decimal'}
    </button>
  );
}
import { markScale, niceTicks, panBy, plotView, zoomAt, type Trajectory } from '../../programs/trajectory';
import { varTex } from '../../programs/tex';
import { MathTex } from '../MathTex';

/** The drawing's size follows the panel's width (between these), so it is drawn sharp and large. */
const SIZE = { min: 300, max: 2400, ratio: 0.82, tall: 0.75, minH: 240, around: 120 };
const PAD = 30;
/** With a path chosen, its rounds are numbered when no more than this many points are in view. */
const MAX_LABELS = 80;

/** The rounds to number: every `every`, in view, none closer than `gap` px to one already numbered. */
function spaced(at: [number, number][], every: number, inView: (p: [number, number]) => boolean, gap: number): number[] {
  const kept: number[] = [];
  at.forEach((p, i) => {
    if (!inView(p) || (i % every !== 0 && i !== at.length - 1)) return;
    if (kept.some((j) => Math.hypot(at[j][0] - p[0], at[j][1] - p[1]) < gap)) return;
    kept.push(i);
  });
  return kept;
}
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
 * goes to that round. A path can be chosen (a click on it, or on its name below): the others fade
 * and its rounds are numbered. The wheel zooms (points and arrows grow with it), dragging moves.
 */
export function TrajectoryPlot({ series, state, current, onPick, focus, setFocus, hidden, walked = 0 }: {
  series: Series[];
  /** The state's name (n): points are n₀, n₁… */
  state: string;
  /** The round looked at in Recorrer (point k → k+1 of the first series), or null at the end. */
  current: number | null;
  /** A click on point k of path s (Recorrer goes to that path and that round). */
  onPick(s: number, k: number): void;
  /** The path Recorrer goes through (the round looked at is marked on it); the first if not given. */
  walked?: number;
  /** The path chosen (its index), shown above the others. */
  focus: number | null;
  setFocus(s: number | null): void;
  /** Paths not drawn. */
  hidden: Set<number>;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const figRef = useRef<HTMLElement>(null);
  const [hover, setHover] = useState<{ s: number; i: number; x: number; y: number } | null>(null);
  const fractions = useSyncExternalStore(onExactDisplay, exactDisplay);
  // The drawing as wide as the panel lets it be.
  // Its height: in proportion, up to most of the window. The drawing is exactly the size it is
  // shown at (never scaled to fit and centered), so a wide panel shows more of the plane and the
  // pointer lands on the point under it.
  const [W, setW] = useState(360);
  const [maxH, setMaxH] = useState(() => (typeof window === 'undefined' ? 600 : window.innerHeight * SIZE.tall));
  const H = Math.round(Math.max(SIZE.minH, Math.min(W * SIZE.ratio, maxH)));
  useEffect(() => {
    const el = figRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(Math.min(SIZE.max, Math.max(SIZE.min, el.clientWidth)));
      setW((old) => (Math.abs(old - w) > 2 ? w : old));
      // As tall as the panel it is in shows (less its title and the line under it), so all of it
      // is in view without scrolling; never more than most of the window.
      const box = el.closest<HTMLElement>('.pg-plot-panel');
      // (Only when the panel's height comes from beside it: under the program its height comes from
      // what it holds, and following it would shrink the drawing round after round.)
      const room = box && getComputedStyle(box).maxHeight === 'none' ? box.clientHeight - SIZE.around : Infinity;
      setMaxH(Math.min(window.innerHeight * SIZE.tall, room));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const box = el.closest<HTMLElement>('.pg-plot-panel');
    if (box) ro.observe(box);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  // A drag keeps where it started (the pointer and the view), so each move goes from there:
  // the plane follows the pointer exactly, however many moves arrive between two drawings.
  const drag = useRef<{ x: number; y: number; moved: boolean; from: { x: [number, number]; y: [number, number] } } | null>(null);
  // Two fingers on a touch screen: pinching zooms around the middle of them.
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; from: { x: [number, number]; y: [number, number] } } | null>(null);
  const complex = series.some((s) => s.trajectory.complex);
  const xys = series.map((s) => (complex ? s.trajectory.points.map((z) => [z.re, z.im] as [number, number]) : s.trajectory.points.map((z, k) => [k, z.re] as [number, number])));
  const [range, setRange] = useState<{ x: [number, number]; y: [number, number] } | null>(null);
  const shownXy = xys.filter((_, s) => !hidden.has(s)).flat();
  const all = plotView(shownXy.length ? shownXy : xys.flat(), W, H, PAD, complex);
  const v = range ? plotView([], W, H, PAD, complex, range) : all;
  const m = markScale(all, v);
  const view = useRef({ v, W, H });
  view.current = { v, W, H };
  // Other paths drawn: all of them in view again.
  const shape = series.map((s) => `${s.label}:${s.trajectory.points.length}`).join('|');
  useEffect(() => setRange(null), [shape, complex]);
  // Ctrl (⌘) + wheel zooms around the pointer (a native listener, so the page doesn't scroll);
  // the wheel alone scrolls the panel, with a notice of how to zoom.
  const [hint, pokeHint] = useWheelHint();
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!wheelZooms(e)) return pokeHint();
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const { v, W, H } = view.current;
      const px = ((e.clientX - r.left) * W) / r.width,
        py = ((e.clientY - r.top) * H) / r.height;
      // In proportion to the turn: a mouse notch zooms about 20 %, a trackpad smoothly.
      const step = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      const factor = Math.exp(Math.max(-1, Math.min(1, step * 0.0022)));
      setRange(zoomAt(v, px, py, factor, W, H, PAD));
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
  const main = series[walked] ?? series[0];
  const n = main.trajectory.points.length;

  const nearest = (clientX: number, clientY: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r?.width) return null;
    // The floating label sits in the figure: its place is measured from there.
    const fig = figRef.current?.getBoundingClientRect();
    // The app may be shown scaled (80 %): screen pixels back to the figure's own.
    const k = fig && figRef.current?.offsetWidth ? fig.width / figRef.current.offsetWidth : 1;
    const x = ((clientX - r.left) * W) / r.width,
      y = ((clientY - r.top) * H) / r.height;
    let best: { s: number; i: number; x: number; y: number } | null = null,
      d = (14 * Math.max(1, m)) ** 2;
    // The chosen path's points (or the sample's) win a tie: it is drawn on top.
    const top = focus ?? 0;
    ats.forEach((at, s) => {
      if (hidden.has(s) || (focus !== null && s !== focus && best)) return;
      at.forEach(([px, py], i) => {
        const e = (px - x) ** 2 + (py - y) ** 2;
        if (e < d || (e === d && s === top)) {
          d = e;
          best = { s, i, x: (clientX - (fig?.left ?? r.left)) / k, y: (clientY - (fig?.top ?? r.top)) / k };
        }
      });
    });
    return best as { s: number; i: number; x: number; y: number } | null;
  };

  const shown = hover ?? (current !== null ? { s: walked, i: Math.min(current, n - 1) } : null);
  // The sample last, so it is on top; the chosen one above all.
  const order = series.map((_, s) => s).reverse().filter((s) => !hidden.has(s) && s !== focus);
  if (focus !== null && !hidden.has(focus)) order.push(focus);
  const inView = (p: [number, number]) => p[0] >= PAD && p[0] <= W - PAD && p[1] >= PAD && p[1] <= H - PAD;
  const labelled = focus !== null && ats[focus] ? focus : null;
  // Many rounds in view: every so many is numbered (and the last), so the labels don't pile up.
  const labelEvery = labelled === null ? 1 : Math.max(1, Math.ceil(ats[labelled].filter(inView).length / MAX_LABELS));
  const tipOf = (h: { s: number; i: number }) => {
    const z = series[h.s].trajectory.points[h.i];
    return { z, abs: Math.hypot(z.re, z.im) };
  };
  return (
    <figure className="pg-plot" ref={figRef}>
      <WheelHint shown={hint} />
      <figcaption className="pg-plot-title">
        <MathTex tex={varTex(state, 'k')} display={false} className="pg-inline-tex" />
        {complex ? ' en el plano complejo' : ' en cada vuelta'}
        <span className="pg-plot-count">{series.length > 1 ? `${series.length} recorridos` : `${n} ${n === 1 ? 'valor' : 'valores'}`}</span>
        <span className="pg-plot-zoom" role="group" aria-label="Zoom del gráfico">
          <button type="button" aria-label="Alejar el gráfico" title="Alejar (o Ctrl + rueda sobre el gráfico)" onClick={() => setRange(zoomAt(v, W / 2, H / 2, 1.5, W, H, PAD))}>
            −
          </button>
          <button type="button" aria-label="Acercar el gráfico" title="Acercar (o Ctrl + rueda sobre el gráfico, donde está el puntero)" onClick={() => setRange(zoomAt(v, W / 2, H / 2, 1 / 1.5, W, H, PAD))}>
            +
          </button>
          <button type="button" className="pg-plot-all" disabled={!range} onClick={() => setRange(null)}>
            Ver todo
          </button>
        </span>
      </figcaption>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Recorrido de ${state}: ${n} valores${complex ? ' en el plano complejo' : ''}, de ${complexLabel(main.trajectory.points[0])} a ${complexLabel(main.trajectory.points[n - 1])}${series.length > 1 ? `, y ${series.length - 1} más para comparar` : ''}`}
        style={{ height: 'auto', aspectRatio: `${W} / ${H}` }}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          e.currentTarget.setPointerCapture(e.pointerId);
          if (touches.current.size === 2) {
            const [a, b] = [...touches.current.values()];
            pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), from: { x: v.x, y: v.y } };
            drag.current = null;
            return;
          }
          drag.current = { x: e.clientX, y: e.clientY, moved: false, from: { x: v.x, y: v.y } };
        }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const k = W / (r.width || W);
          if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const p = pinch.current;
          if (p && touches.current.size === 2) {
            const [a, b] = [...touches.current.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d > 0) {
              const from = plotView([], W, H, PAD, complex, p.from);
              setRange(zoomAt(from, (((a.x + b.x) / 2 - r.left) * k), (((a.y + b.y) / 2 - r.top) * k), p.d / d, W, H, PAD));
            }
            return;
          }
          const d = drag.current;
          if (d && e.buttons & 1) {
            const dx = (e.clientX - d.x) * k, dy = (e.clientY - d.y) * k;
            if (!d.moved && Math.hypot(dx, dy) < 4) return;
            d.moved = true;
            setHover(null);
            setRange(panBy(plotView([], W, H, PAD, complex, d.from), dx, dy, W, H, PAD));
            return;
          }
          setHover(nearest(e.clientX, e.clientY));
        }}
        onPointerCancel={(e) => {
          touches.current.delete(e.pointerId);
          pinch.current = null;
          drag.current = null;
        }}
        onDoubleClick={() => setRange(null)}
        onKeyDown={(e) => {
          // The keys move and zoom it too: arrows, + and −, 0 for all of it.
          const step = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
          if (step) setRange(panBy(v, step[0], step[1], W, H, PAD));
          else if (e.key === '+' || e.key === '=') setRange(zoomAt(v, W / 2, H / 2, 1 / 1.4, W, H, PAD));
          else if (e.key === '-') setRange(zoomAt(v, W / 2, H / 2, 1.4, W, H, PAD));
          else if (e.key === '0') setRange(null);
          else return;
          e.preventDefault();
        }}
        onPointerUp={(e) => {
          const wasPinch = touches.current.size === 2 || pinch.current !== null;
          touches.current.delete(e.pointerId);
          if (touches.current.size < 2) pinch.current = null;
          if (wasPinch) {
            drag.current = null;
            return;
          }
          const d = drag.current;
          drag.current = null;
          if (d?.moved) return;
          const h = nearest(e.clientX, e.clientY);
          // A point: its path is chosen (the sample's also goes to that round); the empty plane: none.
          if (!h) return setFocus(null);
          setFocus(h.s);
          onPick(h.s, h.i);
        }}
        onPointerLeave={() => setHover(null)}
        className={`pg-plot-svg${range ? ' pg-plot-moved' : ''}`}
      >
        <title>Arrastrá para moverlo · Ctrl + rueda, + y − o pellizco para acercar · doble clic o 0: ver todo · flechas: mover</title>
        <defs>
          <clipPath id="pg-plot-area">
            <rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} />
          </clipPath>
          {series.map((s, i) => (
            <marker key={s.key} id={`pg-plot-arrow-${i}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth={7 * m} markerHeight={7 * m} orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0 0 L10 5 L0 10 z" style={{ fill: s.color }} />
            </marker>
          ))}
          <marker id="pg-plot-arrow-now" viewBox="0 0 10 10" refX="9" refY="5" markerWidth={9 * m} markerHeight={9 * m} orient="auto" markerUnits="userSpaceOnUse">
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
            <Path
              key={series[s].key}
              at={ats[s]}
              color={series[s].color}
              marker={`pg-plot-arrow-${s}`}
              arrows={arrows}
              current={s === walked ? current : null}
              index={s}
              scale={m}
              faded={focus !== null && s !== focus}
              labels={s === labelled ? labelEvery : 0}
              inView={inView}
            />
          ))}
          {shown !== null && ats[shown.s] && <circle className="pg-plot-hover" cx={ats[shown.s][shown.i][0]} cy={ats[shown.s][shown.i][1]} r={7 * m} />}
        </g>
      </svg>
      {hover && (
        <div className={`pg-plot-tip${hover.x > (figRef.current?.clientWidth ?? 0) / 2 ? ' pg-plot-tip-left' : ''}`} style={{ left: hover.x, top: hover.y }} role="tooltip">
          {series.length > 1 && <i className="pg-swatch" style={{ background: series[hover.s].color }} />}
          <MathTex tex={varTex(state, String(hover.i))} display={false} className="pg-inline-tex" /> = <b>{pointLabel(series[hover.s].trajectory, hover.i, fractions)}</b>
          <span className="pg-muted">
            {complex ? ` · |z| = ${num(tipOf(hover).abs)}` : ''} · vuelta {hover.i}
            {series.length > 1 ? ` · desde ${series[hover.s].label}` : ''}
          </span>
        </div>
      )}
      <div className="pg-plot-read" aria-live="polite">
        {shown !== null ? (
          <>
            {series.length > 1 && <i className="pg-swatch" style={{ background: series[shown.s].color }} />}
            <MathTex tex={varTex(state, String(shown.i))} display={false} className="pg-inline-tex" /> = <b>{pointLabel(series[shown.s].trajectory, shown.i, fractions)}</b>
            {complex && <span className="pg-muted"> · |z| = {num(Math.hypot(series[shown.s].trajectory.points[shown.i].re, series[shown.s].trajectory.points[shown.i].im))}</span>}
            {series.length > 1 && <span className="pg-muted"> · desde {series[shown.s].label}</span>}
          </>
        ) : (
          <span className="pg-muted">
            ○ inicio <MathTex tex={varTex(state, '0')} display={false} className="pg-inline-tex" /> = {pointLabel(main.trajectory, 0, fractions)} · ● final ={' '}
            {pointLabel(main.trajectory, n - 1, fractions)}
          </span>
        )}
        <FractionToggle />
      </div>
      <p className="pg-plot-hint">Ctrl + rueda o dos dedos: acercar o alejar · arrastrar: mover · doble clic: ver todo · clic en un punto: elegir ese recorrido y verlo en Recorrer, en esa vuelta · clic en el vacío: ver todos.</p>
      {main.trajectory.skipped > 0 && <p className="pg-plot-note">{main.trajectory.skipped} valores no son números y no se dibujan.</p>}
      {!arrows && <p className="pg-plot-note">Son muchas vueltas: se dibujan las líneas sin flechas.</p>}
    </figure>
  );
}

/** One series: its steps as arrows (older lighter, newer darker), its points, its start and its end. */
function Path({ at, color, marker, arrows, current, index, scale, faded, labels, inView }: {
  at: [number, number][];
  color: string;
  marker: string;
  arrows: boolean;
  current: number | null;
  index: number;
  /** Points, arrows and lines grow with the zoom. */
  scale: number;
  /** Another path is chosen: this one stays behind, faint. */
  faded: boolean;
  /** The rounds numbered beside the points in view, every so many (0: none). */
  labels: number;
  inView(p: [number, number]): boolean;
}) {
  const n = at.length;
  const m = scale;
  // Older steps lighter, newer darker: the order reads without numbers.
  const shade = (i: number) => 0.3 + 0.7 * (n <= 2 ? 1 : i / (n - 2));
  return (
    <g className={`pg-plot-series pg-plot-series-${index}${faded ? ' pg-plot-faded' : ''}`} style={{ color, strokeWidth: 1.5 * m }}>
      {arrows ? (
        at.slice(1).map(([x2, y2], i) => {
          const [x1, y1] = at[i];
          const len = Math.hypot(x2 - x1, y2 - y1);
          if (len < 1) return null;
          // From the edge of one point to the edge of the next.
          const cut = Math.min(5 * m, len / 3),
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
      {n <= 400 && at.map(([x, y], i) => <circle key={i} className="pg-plot-point" cx={x} cy={y} r={2.6 * m} />)}
      <circle className="pg-plot-start" cx={at[0][0]} cy={at[0][1]} r={5 * m} />
      <circle className="pg-plot-end" cx={at[n - 1][0]} cy={at[n - 1][1]} r={4.5 * m} />
      {labels > 0 &&
        spaced(at, labels, inView, 14 * Math.max(1, m)).map((i) => {
          const p = at[i];
          return (
            <text key={`k${i}`} className="pg-plot-k" x={p[0] + 4 + 2 * m} y={p[1] - 3 - m} style={{ fontSize: 9 + m }}>
              {i}
            </text>
          );
        })}
    </g>
  );
}
