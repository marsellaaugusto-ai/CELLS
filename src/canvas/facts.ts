// What the canvas tells about its layers, in the part of the plane in view: the marks drawn on
// it and the lines of text listed beside it.

import { CONIC_NAMES, crossings, extrema, roots, vectorsInfo } from './analysis';
import type { Ready } from './layers';
import { transform2 } from './transform';
import { polarText } from '../engine/complex';
import { systemText } from '../engine/systems';

export interface Mark {
  x: number;
  y: number;
  kind: 'root' | 'max' | 'min' | 'cross' | 'center';
  color: number;
  label: string;
}

export interface Fact {
  label: string;
  value: string;
}

export interface LayerFacts {
  id: string;
  facts: Fact[];
}

const num = new Intl.NumberFormat('es-AR', { maximumSignificantDigits: 5 });
export const show = (v: number) => (Math.abs(v) < 1e-10 ? '0' : Math.abs(v) >= 1e7 || Math.abs(v) < 1e-4 ? v.toExponential(3).replace('.', ',') : num.format(v));
const pt = (x: number, y: number) => `(${show(x)}; ${show(y)})`;
const MAX_LISTED = 6;
const list = (items: string[]) => (items.length > MAX_LISTED ? `${items.slice(0, MAX_LISTED).join(' · ')} … (${items.length})` : items.join(' · '));

export function canvasFacts(ready: Ready[], x0: number, x1: number): { marks: Mark[]; layers: LayerFacts[]; shared: Fact[] } {
  const marks: Mark[] = [];
  const layers: LayerFacts[] = [];
  const graphs = ready.filter((r): r is Extract<Ready, { kind: 'graph' }> => r.kind === 'graph' && !r.layer.hidden);
  for (const r of ready) {
    if (r.layer.hidden) continue;
    const facts: Fact[] = [];
    const color = r.layer.color;
    if (r.kind === 'graph') {
      const n = r.costly ? 120 : 600;
      const zs = roots(r.f, x0, x1, n);
      zs.forEach((x) => marks.push({ x, y: 0, kind: 'root', color, label: `Raíz: x = ${show(x)}` }));
      facts.push({ label: 'Raíces en la vista', value: zs.length ? list(zs.map((x) => `x = ${show(x)}`)) : 'ninguna' });
      const ex = extrema(r.f, x0, x1, n);
      ex.forEach((e) => marks.push({ x: e.x, y: e.y, kind: e.kind, color, label: `${e.kind === 'max' ? 'Máximo' : 'Mínimo'} local ${pt(e.x, e.y)}` }));
      const maxs = ex.filter((e) => e.kind === 'max'), mins = ex.filter((e) => e.kind === 'min');
      if (maxs.length) facts.push({ label: 'Máximos locales', value: list(maxs.map((e) => pt(e.x, e.y))) });
      if (mins.length) facts.push({ label: 'Mínimos locales', value: list(mins.map((e) => pt(e.x, e.y))) });
      const y0 = r.f(0);
      if (Number.isFinite(y0)) facts.push({ label: 'Corta al eje y en', value: show(y0) });
    } else if (r.kind === 'implicit' && r.conic) {
      const c = r.conic;
      facts.push({ label: 'Tipo', value: CONIC_NAMES[c.kind] });
      facts.push({ label: 'det M (Δ) · det del bloque 2×2 (δ)', value: `${show(c.det)} · ${show(c.det2)}` });
      if (c.center) {
        facts.push({ label: 'Centro', value: pt(c.center.x, c.center.y) });
        marks.push({ ...c.center, kind: 'center', color, label: `Centro ${pt(c.center.x, c.center.y)}` });
      }
      facts.push({ label: 'Autovalores de la parte cuadrática', value: `${show(c.lambdas[0])} · ${show(c.lambdas[1])}` });
      if (c.kind !== 'none') facts.push({ label: 'Giro de los ejes principales', value: `${show(c.angle)}°` });
      if (c.semiAxes) facts.push({ label: 'Semiejes', value: `${show(c.semiAxes[0])} · ${show(c.semiAxes[1])}` });
      if (c.canonical !== '—') facts.push({ label: 'Ecuación reducida', value: c.canonical });
    } else if (r.kind === 'points') {
      if (r.vectors) {
        const v = vectorsInfo(r.points);
        facts.push({ label: r.points.length === 1 ? 'Módulo' : 'Módulos', value: list(v.norms.map(show)) });
        if (v.det !== undefined) facts.push({ label: 'det [u v] (área del paralelogramo, con signo)', value: show(v.det) });
        if (v.angle !== undefined) facts.push({ label: 'Ángulo entre los vectores', value: `${show(v.angle)}°` });
        if (v.det !== undefined) facts.push({ label: '¿Son linealmente independientes?', value: Math.abs(v.det) > 1e-12 ? 'sí: forman una base del plano' : 'no: son paralelos' });
      } else facts.push({ label: 'Puntos', value: list(r.points.map((p) => pt(p.x, p.y))) });
    } else if (r.kind === 'complex') {
      for (const p of r.points.slice(0, MAX_LISTED)) {
        const z = { re: p.x, im: p.y };
        facts.push({
          label: `${p.kx}: z = ${p.text}`,
          value: `|z| = ${show(Math.hypot(p.x, p.y))} · arg z = ${show((Math.atan2(p.y, p.x) * 180) / Math.PI)}° · ${polarText(z)} · CCR = ${show(p.x + p.y)}`,
        });
      }
      if (r.points.length > MAX_LISTED) facts.push({ label: 'Y además', value: `${r.points.length - MAX_LISTED} números más` });
      if (r.polygon) facts.push({ label: 'Forman un polígono regular', value: `son las ${r.points.length} raíces ${r.points.length}-ésimas de ${show(Math.hypot(r.points[0].x, r.points[0].y) ** r.points.length)}·e^(i·${show(((Math.atan2(r.points[0].y, r.points[0].x) * r.points.length * 180) / Math.PI) % 360)}°)` });
    } else if (r.kind === 'transform') {
      const t = transform2(r.m);
      facts.push({ label: 'Qué hace', value: t.what });
      facts.push({ label: 'det A (el cuadrado unidad pasa a tener área |det|)', value: show(t.det) });
      facts.push({ label: 'Traza', value: show(t.trace) });
      if (t.complex) facts.push({ label: 'Autovalores', value: `${show(t.complex.re)} ± ${show(t.complex.im)}i` });
      else
        facts.push({
          label: 'Autovalores y autovectores',
          value: list(t.eigen.map((e) => `λ = ${show(e.value)} → (${show(e.vector[0])}; ${show(e.vector[1])})`)),
        });
    } else if (r.kind === 'lines') {
      const info = r.info;
      facts.push({ label: 'Rouché–Frobenius', value: systemText(info) });
      if (info.kind === 'unique' && info.solution && info.unknowns === 2) {
        const [x, y] = info.solution;
        marks.push({ x, y, kind: 'cross', color, label: `Solución (${show(x)}; ${show(y)})` });
        facts.push({ label: 'Solución', value: `x = ${show(x)} · y = ${show(y)}` });
      } else if (info.kind === 'infinite') facts.push({ label: 'En el dibujo', value: 'las rectas coinciden: todos sus puntos son solución' });
      else if (info.kind === 'none') facts.push({ label: 'En el dibujo', value: r.rows.length === 2 ? 'las rectas son paralelas: no se cortan' : 'no hay un punto común a todas las rectas' });
    } else if (r.kind === 'curve') {
      facts.push({ label: 'Parámetro', value: `de ${show(r.t0)} a ${show(r.t1)}` });
    }
    layers.push({ id: r.layer.id, facts });
  }
  // Where each pair of functions meet.
  const shared: Fact[] = [];
  for (let i = 0; i < graphs.length; i++)
    for (let j = i + 1; j < graphs.length; j++) {
      const a = graphs[i], b = graphs[j];
      const cs = crossings(a.f, b.f, x0, x1, a.costly || b.costly ? 120 : 600);
      cs.forEach((c) => marks.push({ ...c, kind: 'cross', color: a.layer.color, label: `Se cortan en ${pt(c.x, c.y)}` }));
      shared.push({ label: `Cortes entre la capa ${ready.indexOf(a) + 1} y la ${ready.indexOf(b) + 1}`, value: cs.length ? list(cs.map((c) => pt(c.x, c.y))) : 'no se cortan en la vista' });
    }
  return { marks, layers, shared };
}

/** The part of the plane worth showing: points, curves and conics whole; functions over [−5, 5] or so. */
export function contentBounds(ready: Ready[]): { x0: number; x1: number; y0: number; y1: number } | null {
  const xs: number[] = [], ys: number[] = [];
  const add = (x: number, y: number) => {
    if (Number.isFinite(x) && Number.isFinite(y)) {
      xs.push(x);
      ys.push(y);
    }
  };
  const visible = ready.filter((r) => !r.layer.hidden);
  for (const r of visible) {
    if (r.kind === 'points') {
      r.points.forEach((p) => add(p.x, p.y));
      if (r.vectors) add(0, 0);
      // Two vectors: the far corner of the parallelogram they span.
      if (r.vectors && r.points.length === 2) add(r.points[0].x + r.points[1].x, r.points[0].y + r.points[1].y);
    } else if (r.kind === 'complex') {
      r.points.forEach((p) => add(p.x, p.y));
      add(0, 0);
    } else if (r.kind === 'curve') {
      for (let i = 0; i <= 400; i++) {
        const t = r.t0 + ((r.t1 - r.t0) * i) / 400;
        add(r.fx(t), r.fy(t));
      }
    } else if (r.kind === 'transform') {
      const [[a, b], [c, d]] = r.m;
      add(0, 0);
      add(a + b, c + d);
      add(a, c);
      add(b, d);
      // The image of the unit circle reaches √(a²+b²) across and √(c²+d²) up.
      const w = Math.hypot(a, b), h = Math.hypot(c, d);
      add(-w, -h);
      add(w, h);
    } else if (r.kind === 'lines') {
      const s = r.info.kind === 'unique' && r.info.solution?.length === 2 ? r.info.solution : [0, 0];
      add(s[0] - 4, s[1] - 4);
      add(s[0] + 4, s[1] + 4);
    } else if (r.kind === 'implicit' && r.conic?.center && r.conic.semiAxes) {
      const { center: c, semiAxes: [a, b] } = r.conic;
      const s = Math.max(a, b) * (r.conic.kind === 'hyperbola' ? 3 : 1);
      add(c.x - s, c.y - s);
      add(c.x + s, c.y + s);
    }
  }
  // Functions: over the x already covered (or −5…5), around their roots, highs and lows.
  const graphs = visible.filter((r): r is Extract<Ready, { kind: 'graph' }> => r.kind === 'graph');
  if (graphs.length) {
    // At least ten units wide, and with the origin when it is near.
    let gx0 = xs.length ? Math.min(...xs) : -5, gx1 = xs.length ? Math.max(...xs) : 5;
    if (gx1 - gx0 < 10) {
      const mid = (gx0 + gx1) / 2;
      [gx0, gx1] = Math.abs(mid) < 20 ? [Math.min(-5, mid - 5), Math.max(5, mid + 5)] : [mid - 5, mid + 5];
    }
    // The interesting part: roots, highs and lows, and the sheet's points. Both axes share one
    // scale, so the y window is kept about as tall as the x window is wide.
    const tall = (gx1 - gx0) * 0.6;
    const interest = [...ys];
    for (const g of graphs) {
      if (roots(g.f, gx0, gx1, g.costly ? 60 : 300).length) interest.push(0);
      extrema(g.f, gx0, gx1, g.costly ? 60 : 300).forEach((e) => interest.push(e.y));
    }
    let lo: number, hi: number;
    if (interest.length) {
      lo = Math.min(...interest);
      hi = Math.max(...interest);
    } else {
      const gys: number[] = [];
      for (const g of graphs)
        for (let i = 0; i <= 100; i++) {
          const y = g.f(gx0 + ((gx1 - gx0) * i) / 100);
          if (Number.isFinite(y)) gys.push(y);
        }
      gys.sort((a, b) => a - b);
      lo = gys.length ? gys[Math.floor(gys.length * 0.05)] : 0;
      hi = gys.length ? gys[Math.ceil(gys.length * 0.95) - 1] : 0;
    }
    if (hi - lo < tall) {
      const mid = (lo + hi) / 2;
      [lo, hi] = [mid - tall / 2, mid + tall / 2];
    }
    add(gx0, lo);
    add(gx1, hi);
  }
  if (!xs.length) return null;
  // A single point (or a flat line) still gets some room around it.
  const pad = (lo: number, hi: number): [number, number] => (hi - lo < 1e-6 ? [lo - Math.max(1, Math.abs(lo) / 2), hi + Math.max(1, Math.abs(hi) / 2)] : [lo, hi]);
  const [x0, x1] = pad(Math.min(...xs), Math.max(...xs));
  const [y0, y1] = pad(Math.min(...ys), Math.max(...ys));
  return { x0, x1, y0, y1 };
}
