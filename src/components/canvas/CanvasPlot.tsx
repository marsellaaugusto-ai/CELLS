import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { WheelHint, useWheelHint, wheelZooms } from '../WheelHint';
import type { Axes } from '../../canvas/types';
import { layerColor } from '../../canvas/types';
import type { Ready } from '../../canvas/layers';
import { bounds, curveLines, functionLines, gridStep, implicitSegments, ppuY, linePath, pathOf, projectLine, tickLabel, toPx, toWorld, zoomAt, type Box, type View } from '../../canvas/plane';
import { gridLines, gridNodes, type PlaneFn, type Pt } from '../../canvas/maps';
import { pointText } from '../../canvas/layers';
import { smallestStretch, transform2 } from '../../canvas/transform';
import type { Mark } from '../../canvas/facts';
import { css } from '../../uiScale';

// The canvas's drawing: a grid (cartesian or polar), the layers, and the marks (roots, highs and
// lows, crossings). Drag the background to move, the wheel or the buttons to zoom, and drag a
// point or a vector's tip to change the cells it comes from.

interface Props {
  ready: Ready[];
  axes: Axes;
  view: View;
  setView(v: View): void;
  marks: Mark[];
  /** How far each map layer has carried the plane, 0 (not yet) to 1 (all the way); 1 when missing. */
  morph?: Record<string, number>;
  /** A point was dragged: write its coordinates in these cells. */
  onMovePoint?(kx: string, ky: string, x: number, y: number): void;
  /** Called once with the canvas's size, to fit the view. */
  onBox?(b: Box): void;
  onContextMenu?(e: ReactMouseEvent): void;
  onFit?(): void;
  svgRef?: React.Ref<SVGSVGElement>;
}

const fmt = (v: number, step: number) => tickLabel(+v.toPrecision(12), step / 100);

function Grid({ view, box, axes, argand }: { view: View; box: Box; axes: Axes; /** Name the axes Re and Im. */ argand?: boolean }) {
  const step = gridStep(view.ppu), stepY = gridStep(ppuY(view));
  const { x0, x1, y0, y1 } = bounds(view, box);
  const [ox, oy] = toPx(view, box, 0, 0);
  // Labels stay on screen when the axis itself is out of view.
  const lx = Math.min(box.w - 4, Math.max(30, ox)), ly = Math.min(box.h - 16, Math.max(14, oy));
  const lines: ReactNode[] = [];
  const labels: ReactNode[] = [];
  if (axes === 'cartesian') {
    for (let k = Math.ceil(x0 / step); k * step <= x1; k++) {
      const [px] = toPx(view, box, k * step, 0);
      lines.push(<line key={`x${k}`} x1={px} x2={px} y1={0} y2={box.h} className={k === 0 ? 'cv-axis' : k % 5 === 0 ? 'cv-grid strong' : 'cv-grid'} />);
      if (k !== 0) labels.push(<text key={`tx${k}`} x={px} y={ly + 13} textAnchor="middle">{tickLabel(k * step, step)}</text>);
    }
    for (let k = Math.ceil(y0 / stepY); k * stepY <= y1; k++) {
      const [, py] = toPx(view, box, 0, k * stepY);
      lines.push(<line key={`y${k}`} y1={py} y2={py} x1={0} x2={box.w} className={k === 0 ? 'cv-axis' : k % 5 === 0 ? 'cv-grid strong' : 'cv-grid'} />);
      if (k !== 0) labels.push(<text key={`ty${k}`} x={lx - 5} y={py + 4} textAnchor="end">{tickLabel(k * stepY, stepY)}</text>);
    }
  } else {
    // Polar: circles every step around the pole and rays every 15° or 30°.
    const far = Math.max(...[[x0, y0], [x0, y1], [x1, y0], [x1, y1]].map(([x, y]) => Math.hypot(x, y)));
    const near = ox >= 0 && ox <= box.w && oy >= 0 && oy <= box.h ? 0 : Math.hypot(Math.max(x0, Math.min(0, x1)), Math.max(y0, Math.min(0, y1)));
    for (let k = Math.max(1, Math.floor(near / step)); k * step <= far && k < 400; k++) {
      const r = k * step * view.ppu;
      lines.push(<circle key={`r${k}`} cx={ox} cy={oy} r={r} className={k % 5 === 0 ? 'cv-grid strong' : 'cv-grid'} fill="none" />);
      labels.push(<text key={`tr${k}`} x={ox + r + 3} y={oy + 13}>{tickLabel(k * step, step)}</text>);
    }
    const every = far * view.ppu > 500 ? 15 : 30;
    for (let a = 0; a < 360; a += every) {
      const t = (a * Math.PI) / 180;
      const R = far * view.ppu;
      lines.push(<line key={`a${a}`} x1={ox} y1={oy} x2={ox + R * Math.cos(t)} y2={oy - R * Math.sin(t)} className={a % 90 === 0 ? 'cv-axis' : 'cv-grid'} />);
      const L = Math.min(Math.max(0, Math.min(box.w, box.h) / 2 - 24), R);
      if (a % 30 === 0 && a !== 0 && L > 40) labels.push(<text key={`ta${a}`} x={ox + (L + 10) * Math.cos(t)} y={oy - (L + 10) * Math.sin(t) + 4} textAnchor="middle">{a}°</text>);
    }
  }
  if (argand) {
    // On the Argand plane the axes are the real and the imaginary parts.
    labels.push(<text key="re" x={box.w - 8} y={Math.min(box.h - 6, Math.max(14, oy - 6))} textAnchor="end" className="cv-axis-name">Re</text>);
    labels.push(<text key="im" x={Math.min(box.w - 20, Math.max(8, ox + 6))} y={14} className="cv-axis-name">Im</text>);
  }
  return (
    <g>
      {lines}
      <g className="cv-labels">{labels}</g>
    </g>
  );
}

/** An arrow from (ax, ay) to (bx, by) in pixels, its head drawn as a small triangle. */
function Arrow({ a, b, color }: { a: [number, number]; b: [number, number]; color: string }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 1) return null;
  const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const head = Math.min(12, len * 0.4), wide = head * 0.5;
  const base: [number, number] = [b[0] - ux * head, b[1] - uy * head];
  return (
    <g>
      <line x1={a[0]} y1={a[1]} x2={base[0]} y2={base[1]} stroke={color} strokeWidth={2.5} />
      <polygon points={`${b[0]},${b[1]} ${base[0] - uy * wide},${base[1] + ux * wide} ${base[0] + uy * wide},${base[1] - ux * wide}`} fill={color} />
    </g>
  );
}

const DASHES = ['', '7 4', '2 4', '10 3 2 3'];

/** A label beside a point, flipped to the other side near the right or top edge so it stays in view. */
function Tag({ at, box, color, text }: { at: [number, number]; box: Box; color: string; text: string }) {
  const left = at[0] > box.w - 8 - text.length * 7.5;
  const below = at[1] < 22;
  return (
    <text x={at[0] + (left ? -8 : 8)} y={at[1] + (below ? 20 : -8)} textAnchor={left ? 'end' : 'start'} className="cv-tag" fill={color}>
      {text}
    </text>
  );
}

/**
 * A 2×2 matrix acting on the plane: the image of the unit grid, of the unit square (its area is
 * |det A|) and of the unit circle, the eigenvector directions, and Aî, Aĵ (the matrix's columns),
 * which can be dragged to change the matrix.
 */
function TransformLayer({ r, view, box, onDragStart }: { r: Extract<Ready, { kind: 'transform' }>; view: View; box: Box; onDragStart(e: React.PointerEvent, kx: string, ky: string): void }) {
  const color = layerColor(r.layer.color);
  const [[a, b], [c, d]] = r.m;
  const T = (x: number, y: number) => toPx(view, box, a * x + b * y, c * x + d * y).map((v) => v.toFixed(1)).join(',');
  const { x0, x1, y0, y1 } = bounds(view, box);
  const R = Math.max(...[[x0, y0], [x0, y1], [x1, y0], [x1, y1]].map(([x, y]) => Math.hypot(x, y)));
  const s = smallestStretch(r.m);
  // Grid lines of the original plane far enough out that their images cover the view. When A
  // squeezes the plane, neighbouring images crowd together: then only every m-th line is drawn,
  // keeping them at least 8 px apart (the gap between images of x = k and x = k+1 is |det|/|Aĵ|).
  const det = Math.abs(a * d - b * c);
  const K = s > 1e-9 ? Math.min(4000, Math.ceil(R / s) + 1) : 0;
  const every = (side: number) => Math.max(1, Math.ceil(8 / Math.max(1e-12, (det / Math.max(side, 1e-12)) * view.ppu)));
  const mx = every(Math.hypot(b, d)), my = every(Math.hypot(a, c));
  let grid = '';
  if (K / Math.min(mx, my) <= 200) {
    for (let k = -K - (K % mx); k <= K; k += mx) grid += `M${T(k, -K)}L${T(k, K)}`;
    for (let k = -K - (K % my); k <= K; k += my) grid += `M${T(-K, k)}L${T(K, k)}`;
  }
  const circle = pathOf(curveLines((t) => a * Math.cos(t) + b * Math.sin(t), (t) => c * Math.cos(t) + d * Math.sin(t), 0, 2 * Math.PI, view, box, 240));
  const unit = pathOf(curveLines(Math.cos, Math.sin, 0, 2 * Math.PI, view, box, 240));
  const o = toPx(view, box, 0, 0);
  const t = transform2(r.m);
  const tips = r.columns.map((p, i) => ({ ...p, px: toPx(view, box, p.x, p.y), name: i ? 'Aĵ' : 'Aî' }));
  return (
    <g>
      <path d={grid} className="cv-tgrid" stroke={color} />
      <path d={unit} className="cv-unit" />
      <polygon points={[T(0, 0), T(1, 0), T(1, 1), T(0, 1)].join(' ')} fill={color} opacity={0.18} />
      <path d={circle} stroke={color} className="cv-curve" strokeDasharray="6 4" />
      {t.eigen.map((e, i) => (
        <path key={i} d={linePath(-e.vector[1], e.vector[0], 0, view, box)} className="cv-eigen">
          <title>Autovector de λ = {+e.value.toPrecision(5)}: esta dirección no gira, solo se estira {+e.value.toPrecision(5)} veces</title>
        </path>
      ))}
      {tips.map((p) => (
        <g key={p.kx}>
          <Arrow a={o} b={p.px} color={color} />
          <Tag at={p.px} box={box} color={color} text={p.name} />
          <circle cx={p.px[0]} cy={p.px[1]} r={8} fill="transparent" className="cv-handle" onPointerDown={(e) => onDragStart(e, p.kx, p.ky)}>
            <title>{p.name} = ({+p.x.toPrecision(5)}; {+p.y.toPrecision(5)}) · columna {p.kx}:{p.ky} · arrastrá para cambiar la matriz</title>
          </circle>
        </g>
      ))}
    </g>
  );
}

const short = (v: number) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : (+v.toPrecision(4)).toString().replace('.', ','));

/**
 * A map of the plane: the image of the (u, v) grid (u = const in the layer's colour, v = const in
 * the next one), its nodes, and the sheet's points with an arc from where they start to where
 * they land. `t` carries the plane part of the way, for the animation.
 */
function MapLayer({ r, view, box, t, onDragStart }: { r: Extract<Ready, { kind: 'map' }>; view: View; box: Box; t: number; onDragStart(e: React.PointerEvent, kx: string, ky: string): void }) {
  const color = layerColor(r.layer.color), color2 = layerColor(r.layer.color + 1);
  const complex = r.mode === 'complex';
  const pos: PlaneFn = useMemo(
    () => (t >= 1 ? r.F : (u, v) => {
      const [x, y] = r.F(u, v);
      return [u + (x - u) * t, v + (y - v) * t];
    }),
    [r, t],
  );
  const lines = useMemo(() => gridLines(pos, r.grid), [pos, r.grid]);
  const nodes = useMemo(() => (r.layer.nodes === false ? [] : gridNodes(pos, r.grid, 1200).map((n) => n.img)), [pos, r.grid, r.layer.nodes]);
  const draw = (ls: Pt[][]) => pathOf(ls.flatMap((l) => projectLine(l, view, box)));
  const lerp = (a: Pt, b: Pt): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // In reverse, the u and v curves through each point found: its coordinates, drawn.
  const through = r.layer.inverse
    ? r.points.flatMap((p) => {
        if (!p.src) return [];
        const [u, v] = p.src, n = 160;
        const along = (f: (s: number) => Pt, a: number, b: number) => Array.from({ length: n + 1 }, (_, i) => f(a + ((b - a) * i) / n));
        return [along((s) => pos(u, s), r.grid.v0, r.grid.v1), along((s) => pos(s, v), r.grid.u0, r.grid.u1)];
      })
    : [];
  const o = toPx(view, box, 0, 0);
  return (
    <g>
      <path d={draw(lines.u)} stroke={color} className="cv-mapline" />
      <path d={draw(lines.v)} stroke={color2} className="cv-mapline" />
      {nodes.length > 0 && (
        <path
          d={nodes.map((p) => {
            if (!p.every(Number.isFinite)) return '';
            const [x, y] = toPx(view, box, p[0], p[1]);
            return x < -4 || y < -4 || x > box.w + 4 || y > box.h + 4 ? '' : `M${(x - 2.5).toFixed(1)},${y.toFixed(1)}a2.5,2.5 0 1,0 5,0a2.5,2.5 0 1,0 -5,0`;
          }).join('')}
          fill={color}
          className="cv-nodes"
        />
      )}
      {through.length > 0 && <path d={draw(through)} stroke={color} className="cv-curve cv-through" />}
      {r.points.map((p) => {
        if (!p.src || !p.img) return null;
        const start = toPx(view, box, ...p.src);
        const end = toPx(view, box, ...lerp(p.src, p.img));
        const shown = lerp(p.src, p.img);
        const tri = complex && r.layer.triangles && t >= 1;
        const len = Math.hypot(end[0] - start[0], end[1] - start[1]);
        // A gentle arc, bent to the left of the way, with its head at the end.
        const ctrl: Pt = [(start[0] + end[0]) / 2 - ((end[1] - start[1]) * 0.25), (start[1] + end[1]) / 2 + ((end[0] - start[0]) * 0.25)];
        const tx = end[0] - ctrl[0], ty = end[1] - ctrl[1], tl = Math.hypot(tx, ty) || 1;
        const ux = tx / tl, uy = ty / tl, head = Math.min(11, len * 0.3), wide = head * 0.5;
        const base: Pt = [end[0] - ux * head, end[1] - uy * head];
        const drag = r.layer.inverse ? end : start;
        const corner = toPx(view, box, shown[0], 0);
        return (
          <g key={`${p.kx}${p.ky}`}>
            {tri && (
              <g className="cv-triangle">
                <polygon points={[o, corner, end].map((q) => q.join(',')).join(' ')} fill={color} opacity={0.2} stroke={color} />
                <text x={(o[0] + corner[0]) / 2} y={corner[1] + (shown[1] >= 0 ? 15 : -6)} textAnchor="middle">{short(Math.abs(shown[0]))}</text>
                <text x={corner[0] + (shown[0] >= 0 ? 6 : -6)} y={(corner[1] + end[1]) / 2 + 4} textAnchor={shown[0] >= 0 ? 'start' : 'end'}>{short(Math.abs(shown[1]))}</text>
                <text x={(o[0] + end[0]) / 2 - (shown[0] >= 0 ? 8 : -8)} y={(o[1] + end[1]) / 2 - 6} textAnchor={shown[0] >= 0 ? 'end' : 'start'}>{short(Math.hypot(...shown))}</text>
              </g>
            )}
            {len > 2 && (
              <g className="cv-maparrow">
                <path d={`M${start[0].toFixed(1)},${start[1].toFixed(1)}Q${ctrl[0].toFixed(1)},${ctrl[1].toFixed(1)} ${base[0].toFixed(1)},${base[1].toFixed(1)}`} fill="none" />
                <polygon points={`${end[0]},${end[1]} ${base[0] - uy * wide},${base[1] + ux * wide} ${base[0] + uy * wide},${base[1] - ux * wide}`} />
              </g>
            )}
            <circle cx={start[0]} cy={start[1]} r={5} className="cv-mapsrc" />
            <circle cx={end[0]} cy={end[1]} r={5} fill={color2} stroke="var(--well)" strokeWidth={1.5} />
            {!tri && <Tag at={end} box={box} color={color2} text={pointText(shown, complex)} />}
            <circle cx={drag[0]} cy={drag[1]} r={9} fill="transparent" className="cv-handle" onPointerDown={(e) => onDragStart(e, p.kx, p.ky)}>
              <title>
                {pointText(p.src, complex)} → {pointText(p.img, complex)} · {p.kx === p.ky ? p.kx : `${p.kx}, ${p.ky}`} · arrastrá para cambiarlo
              </title>
            </circle>
          </g>
        );
      })}
    </g>
  );
}

/**
 * A calculus tool: its shaded pieces (rectangles, trapezoids, sectors), the function and Taylor's
 * polynomial across the view, the slope field, lines across the view, paths and labelled points.
 */
function CalcLayer({ r, view, box }: { r: Extract<Ready, { kind: 'calc' }>; view: View; box: Box }) {
  const color = layerColor(r.layer.color), other = layerColor(r.layer.color + 1);
  const d = r.draw;
  const px = (p: Pt) => toPx(view, box, p[0], p[1]);
  const poly = (pts: Pt[]) => pts.map((p) => px(p).map((v) => v.toFixed(1)).join(',')).join(' ');
  // Many thin pieces become one shape, so 200 rectangles don't each draw an outline.
  const many = d.fills.length > 60;
  let field = '';
  if (d.field) {
    // A short segment every ~30 px with the slope F(x, y) there, all the same length on screen.
    const gap = 30, half = 9;
    for (let sx = gap / 2; sx < box.w; sx += gap)
      for (let sy = gap / 2; sy < box.h; sy += gap) {
        const [x, y] = toWorld(view, box, sx, sy);
        const m = d.field(x, y);
        if (!Number.isFinite(m)) continue;
        const ang = Math.atan(m);
        const dx = half * Math.cos(ang), dy = -half * Math.sin(ang);
        field += `M${(sx - dx).toFixed(1)},${(sy - dy).toFixed(1)}L${(sx + dx).toFixed(1)},${(sy + dy).toFixed(1)}`;
      }
  }
  return (
    <g className="cv-calc">
      {field && <path d={field} stroke={color} className="cv-field" />}
      {d.mesh && <path d={d.mesh.map((pts) => pathOf(projectLine(pts, view, box))).join('')} stroke={color} className="cv-mesh" />}
      {d.fills.map((pts, i) => (
        <polygon key={i} points={poly(pts)} fill={color} stroke={many ? 'none' : color} className="cv-piece" />
      ))}
      {d.graph && <path d={pathOf(functionLines(({ x }) => d.graph!(x), view, box))} stroke={d.approx ? 'var(--muted)' : color} strokeDasharray={d.graphDashed ? '6 4' : undefined} className="cv-curve" />}
      {d.approx && <path d={pathOf(functionLines(({ x }) => d.approx!(x), view, box))} stroke={color} className="cv-curve" />}
      {d.more?.map((m, i) => (
        <path key={`more${i}`} d={pathOf(functionLines(({ x }) => m.f(x), view, box))} stroke={m.tone === 'other' ? other : 'var(--muted)'} strokeDasharray={m.dash ? '7 4' : undefined} className="cv-curve" />
      ))}
      {d.curve && <path d={pathOf(curveLines(d.curve.fx, d.curve.fy, d.curve.t0, d.curve.t1, view, box))} stroke={color} className="cv-curve" />}
      {d.lines.map((l, i) => (
        <path key={i} d={linePath(l.a, l.b, l.c, view, box)} stroke={l.dash ? other : color} strokeDasharray={l.dash ? '7 4' : undefined} className="cv-curve thin" />
      ))}
      {d.paths.map((p, i) => (
        <path key={i} d={pathOf(projectLine(p.pts, view, box))} stroke={p.dash ? 'var(--muted)' : color} strokeDasharray={p.dash ? '5 4' : undefined} className="cv-curve thin" />
      ))}
      {d.arrows?.map((a, i) => {
        const to = px(a.to);
        return (
          <g key={`a${i}`}>
            <Arrow a={px(a.from)} b={to} color={a.alt ? other : color} />
            {a.label && <Tag at={to} box={box} color={a.alt ? other : color} text={a.label} />}
          </g>
        );
      })}
      {d.dots.map((dot, i) => {
        const [x, y] = px(dot.p);
        if (x < -20 || y < -20 || x > box.w + 20 || y > box.h + 20) return null;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={dot.label ? 5 : 3.5} fill={dot.hollow ? 'var(--well)' : color} stroke={color} strokeWidth={2} />
            {dot.label && <Tag at={[x, y]} box={box} color={color} text={dot.label} />}
          </g>
        );
      })}
    </g>
  );
}

function Layer({ r, view, box, morph, onDragStart }: { r: Ready; view: View; box: Box; morph?: Record<string, number>; onDragStart(e: React.PointerEvent, kx: string, ky: string): void }) {
  const color = layerColor(r.layer.color);
  switch (r.kind) {
    case 'map':
      return <MapLayer r={r} view={view} box={box} t={morph?.[r.layer.id] ?? 1} onDragStart={onDragStart} />;
    case 'calc':
      return <CalcLayer r={r} view={view} box={box} />;
    case 'graph': {
      if (r.costly) {
        // Each value recalculates part of the sheet: 160 samples across the view are enough.
        const { x0, x1 } = bounds(view, box);
        return <path d={pathOf(curveLines((t) => t, r.f, x0, x1, view, box, 160))} stroke={color} className="cv-curve" />;
      }
      return <path d={pathOf(functionLines(({ x }) => r.f(x), view, box))} stroke={color} className="cv-curve" />;
    }
    case 'curve':
      return <path d={pathOf(curveLines(r.fx, r.fy, r.t0, r.t1, view, box))} stroke={color} className="cv-curve" />;
    case 'implicit':
      return <path d={implicitSegments(r.F, view, box, box.w * box.h > 400_000 ? 6 : 4)} stroke={color} className="cv-curve" />;
    case 'transform':
      return <TransformLayer r={r} view={view} box={box} onDragStart={onDragStart} />;
    case 'lines':
      return (
        <g>
          {r.rows.map(([a, b, c], i) => (
            <path key={i} d={linePath(a, b, c, view, box)} stroke={color} strokeDasharray={DASHES[i % DASHES.length]} className="cv-curve">
              <title>Ecuación {i + 1}: {+a.toPrecision(5)}·x + {+b.toPrecision(5)}·y = {+c.toPrecision(5)}</title>
            </path>
          ))}
        </g>
      );
    case 'complex': {
      // The Argand plane: each z as an arrow from 0, with its value; roots joined as their polygon.
      const o = toPx(view, box, 0, 0);
      const pts = r.points.map((p) => ({ ...p, px: toPx(view, box, p.x, p.y) }));
      const ring = [...pts].sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
      return (
        <g>
          {r.polygon && <polygon points={ring.map((p) => p.px.join(',')).join(' ')} fill={color} opacity={0.12} stroke={color} strokeDasharray="5 4" />}
          {pts.map((p) => (
            <g key={p.kx}>
              <Arrow a={o} b={p.px} color={color} />
              <Tag at={p.px} box={box} color={color} text={p.text} />
              <circle cx={p.px[0]} cy={p.px[1]} r={8} fill="transparent" className="cv-handle" onPointerDown={(e) => onDragStart(e, p.kx, p.ky)}>
                <title>{p.kx}: z = {p.text} · |z| = {+Math.hypot(p.x, p.y).toPrecision(5)} · arrastrá para cambiarlo</title>
              </circle>
            </g>
          ))}
        </g>
      );
    }
    case 'points': {
      const o = toPx(view, box, 0, 0);
      const pts = r.points.map((p) => ({ ...p, px: toPx(view, box, p.x, p.y) }));
      return (
        <g>
          {r.vectors && pts.length === 2 && (
            // The parallelogram two vectors span: its area is |det|.
            <polygon
              points={[o, pts[0].px, toPx(view, box, pts[0].x + pts[1].x, pts[0].y + pts[1].y), pts[1].px].map((p) => p.join(',')).join(' ')}
              fill={color}
              opacity={0.12}
            />
          )}
          {r.vectors && pts.map((p) => <Arrow key={p.kx} a={o} b={p.px} color={color} />)}
          {pts.map((p) => (
            <circle
              key={`${p.kx}${p.ky}`}
              cx={p.px[0]}
              cy={p.px[1]}
              r={r.vectors ? 7 : 5}
              fill={r.vectors ? 'transparent' : color}
              stroke={r.vectors ? 'transparent' : 'var(--well)'}
              strokeWidth={1.5}
              className="cv-handle"
              onPointerDown={(e) => onDragStart(e, p.kx, p.ky)}
            >
              <title>
                ({fmt(p.x, gridStep(view.ppu))}; {fmt(p.y, gridStep(view.ppu))}) · {p.kx}, {p.ky} · arrastrá para cambiarlo
              </title>
            </circle>
          ))}
        </g>
      );
    }
    default:
      return null;
  }
}

export function CanvasPlot({ ready, axes, view, setView, marks, morph, onMovePoint, onBox, onContextMenu, onFit, svgRef }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>({ w: 0, h: 0 });
  const [hover, setHover] = useState<[number, number] | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const boxRef = useRef(box);
  boxRef.current = box;
  const told = useRef(false);
  const [hint, pokeHint] = useWheelHint();

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const b = { w: el.clientWidth, h: el.clientHeight };
      setBox(b);
      if (!told.current && b.w > 0) {
        told.current = true;
        onBox?.(b);
      }
    });
    ro.observe(el);
    // Ctrl (⌘) + wheel zooms around the pointer (a listener that can cancel the page's scroll);
    // the wheel alone scrolls the panel, with a notice of how to zoom.
    const wheel = (e: WheelEvent) => {
      if (!wheelZooms(e)) return pokeHint();
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setView(zoomAt(viewRef.current, boxRef.current, css(e.clientX - r.left), css(e.clientY - r.top), Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', wheel);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const drawn = useMemo(
    () => (box.w > 0 ? ready.filter((r) => !r.layer.hidden).map((r) => <Layer key={r.layer.id} r={r} view={view} box={box} morph={morph} onDragStart={dragPoint} />) : null),
    [ready, view, box, morph], // eslint-disable-line react-hooks/exhaustive-deps
  );

  function local(e: { clientX: number; clientY: number }): [number, number] {
    const r = host.current!.getBoundingClientRect();
    return [css(e.clientX - r.left), css(e.clientY - r.top)];
  }

  function drag(e: React.PointerEvent, onMove: (px: number, py: number) => void) {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget as Element;
    el.setPointerCapture(e.pointerId);
    let frame = 0;
    let last: [number, number] | null = null;
    const move = (ev: PointerEvent) => {
      last = local(ev);
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        if (last) onMove(...last);
      });
    };
    const up = () => {
      el.removeEventListener('pointermove', move as EventListener);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      if (frame) cancelAnimationFrame(frame);
      if (last) onMove(...last);
    };
    el.addEventListener('pointermove', move as EventListener);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  function dragPoint(e: React.PointerEvent, kx: string, ky: string) {
    if (e.button !== 0 || !onMovePoint) return;
    drag(e, (px, py) => {
      const [x, y] = toWorld(viewRef.current, boxRef.current, px, py);
      // Rounded to a tenth of the grid, so the cells get tidy numbers.
      const q = gridStep(viewRef.current.ppu) / 10;
      const round = (v: number) => +(Math.round(v / q) * q).toPrecision(10);
      onMovePoint(kx, ky, round(x), round(y));
    });
  }

  function pan(e: React.PointerEvent) {
    if (e.button !== 0) return;
    const start = local(e);
    const v0 = viewRef.current;
    drag(e, (px, py) => setView({ ...v0, cx: v0.cx - (px - start[0]) / v0.ppu, cy: v0.cy + (py - start[1]) / ppuY(v0) }));
  }

  const zoomBy = (f: number) => setView(zoomAt(view, box, box.w / 2, box.h / 2, f));
  const w = hover && box.w ? toWorld(view, box, hover[0], hover[1]) : null;
  const step = gridStep(view.ppu);

  return (
    <div ref={host} className="cv-plot" onContextMenu={onContextMenu}>
      <WheelHint shown={hint} />
      {box.w > 0 && (
        <svg
          ref={svgRef}
          width={box.w}
          height={box.h}
          viewBox={`0 0 ${box.w} ${box.h}`}
          role="img"
          aria-label="Lienzo de funciones"
          onPointerDown={pan}
          onPointerMove={(e) => setHover(local(e))}
          onPointerLeave={() => setHover(null)}
          onDoubleClick={onFit}
        >
          <rect width={box.w} height={box.h} className="cv-bg" />
          <Grid view={view} box={box} axes={axes} argand={ready.some((r) => (r.kind === 'complex' || (r.kind === 'map' && r.mode === 'complex')) && !r.layer.hidden)} />
          {drawn}
          {marks.map((m, i) => {
            const [px, py] = toPx(view, box, m.x, m.y);
            if (px < -10 || py < -10 || px > box.w + 10 || py > box.h + 10) return null;
            return (
              <g key={i} className={`cv-mark ${m.kind}`}>
                {m.kind === 'center' ? (
                  <path d={`M${px - 6},${py}H${px + 6}M${px},${py - 6}V${py + 6}`} stroke={layerColor(m.color)} strokeWidth={2} />
                ) : (
                  <circle cx={px} cy={py} r={m.kind === 'root' ? 4.5 : 4} fill={m.kind === 'root' ? 'var(--well)' : layerColor(m.color)} stroke={layerColor(m.color)} strokeWidth={2} />
                )}
                <title>{m.label}</title>
              </g>
            );
          })}
        </svg>
      )}
      <div className="cv-readout" aria-live="off">
        {w
          ? axes === 'polar'
            ? `r = ${fmt(Math.hypot(w[0], w[1]), step)} · θ = ${fmt(((Math.atan2(w[1], w[0]) * 180) / Math.PI + 360) % 360, 1)}°`
            : `x = ${fmt(w[0], step)} · y = ${fmt(w[1], step)}`
          : ''}
      </div>
      <div className="cv-zoom">
        <button type="button" aria-label="Acercar" title="Acercar (también con Ctrl + rueda)" onClick={() => zoomBy(1.5)}>+</button>
        <button type="button" aria-label="Alejar" title="Alejar" onClick={() => zoomBy(1 / 1.5)}>−</button>
        {onFit && <button type="button" aria-label="Ajustar la vista" title="Ajustar la vista a lo dibujado (también con doble clic)" onClick={onFit}>⤢</button>}
      </div>
    </div>
  );
}
