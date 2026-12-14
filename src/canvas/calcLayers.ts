// A calculus layer made ready to draw: what to shade and trace, in the plane's own coordinates,
// and what it says beside the canvas (slopes, sums, errors…). The view only decides how much of
// the function, the polynomial or the slope field is sampled.

import type { Value } from '../model/types';
import { parseComplex } from '../engine/complex';
import { constant, tryCompile } from './expr';
import { tryCompileComplex } from './complexExpr';
import { CALC_TOOLS, type CalcKind } from './calcTools';
import { antiderivative, convergenceRadius, derivative, euler, integral, polarArea, polarSectors, polyAt, riemann, rk4, RULES, taylorCauchy, taylorFit, type Fn, type Rule, type Slope } from './calculus';
import { show } from './format';
import type { Pt } from './maps';
import type { Layer } from './types';
import { boxOf, empty, err, polyText, pt, samples, type CalcDraw, type CalcFact, type CalcReady } from './calcDraw';
import { isLinalg, prepareLinalg } from './linalgLayers';
import { derivativeAt, integrate } from '../engine/calculus';
import { derivativeText } from '../engine/symbolic';
import { troubleSpots } from './trouble';

export type { CalcDraw, CalcFact, CalcReady };
export { polyText };

type Cell = (ref: string) => number;

/** Prepares a calculus layer; the parameters may be numbers, expressions or cells. */
export function prepareCalc(layer: Layer & { kind: CalcKind }, cell: Cell, values: Record<string, Value>): CalcReady | { error: string } {
  if (isLinalg(layer.kind)) return prepareLinalg(layer as Layer & { kind: typeof layer.kind }, cell, values);
  const tool = CALC_TOOLS[layer.kind];
  const param = (key: string) => {
    const spec = tool.params.find((p) => p.key === key)!;
    return constant(layer.params?.[key] ?? spec.def, constant(spec.def, 0), cell);
  };
  const compiled = tryCompile(layer.expr ?? tool.expr, tool.vars ?? [], cell);
  if ('error' in compiled) return { error: compiled.error };
  const ready = (draw: CalcDraw, facts: CalcFact[], box: [number, number, number, number]): CalcReady => ({ kind: 'calc', layer, tool: layer.kind, draw, facts, box });

  switch (layer.kind) {
    case 'derivInt': {
      const f: Fn = (x) => compiled.f({ x });
      const a = param('a'), x0 = param('x0');
      const src = layer.expr ?? tool.expr ?? '';
      // f′ written out when it can be derived with symbols; drawn from that, or from numbers.
      let dText: string | null = null;
      let df: Fn = (x) => derivative(f, x);
      try {
        dText = derivativeText(src, 'x');
        const g = tryCompile(dText, ['x'], cell);
        if ('f' in g) df = (x) => g.f({ x });
      } catch {
        dText = null;
      }
      const F = antiderivative(f, a);
      const y0 = f(x0), d0 = derivativeAt(f, x0), I = integrate(f, a, x0);
      const draw = empty();
      draw.graph = f;
      draw.more = [{ f: df, tone: 'other', dash: true }, { f: F, tone: 'muted' }];
      const under = samples(f, Math.min(a, x0), Math.max(a, x0), 120).filter(([, y]) => Number.isFinite(y));
      if (under.length > 1 && !I.error) draw.fills.push([[Math.min(a, x0), 0], ...under, [Math.max(a, x0), 0]]);
      if (Number.isFinite(y0)) {
        draw.dots.push({ p: [x0, y0], label: 'f' });
        if (!d0.error) draw.lines.push({ a: d0.value, b: -1, c: d0.value * x0 - y0, dash: true });
      }
      if (!d0.error) draw.dots.push({ p: [x0, d0.value], label: 'f′', hollow: true });
      if (!I.error) draw.dots.push({ p: [x0, I.value], label: 'F', hollow: true });
      const facts: CalcFact[] = [
        { label: 'Derivada', value: dText ? `f′(x) = ${dText}` : 'f′ con números (esta f no se deriva con símbolos)' },
        { label: `En x₀ = ${show(x0)}`, value: `f = ${Number.isFinite(y0) ? show(y0) : 'no tiene valor'} · f′ = ${d0.error ? 'no existe' : show(d0.value)}` },
        { label: `∫ de ${show(a)} a ${show(x0)} (el área sombreada; F en x₀)`, value: I.error ? 'no existe' : show(I.value) },
        ...[...d0.notes, ...I.notes].map((n) => ({ label: 'Ojo', value: n })),
      ];
      const lo = Math.min(a, x0) - 3, hi = Math.max(a, x0) + 3;
      for (const t of troubleSpots(f, lo, hi)) facts.push({ label: 'Ojo', value: t });
      return ready(draw, facts, boxOf([...samples(f, lo, hi), [a, 0], [x0, 0]]));
    }
    case 'secant': {
      const f: Fn = (x) => compiled.f({ x });
      const x0 = param('x0'), h = param('h');
      if (h === 0) return { error: 'h no puede ser 0: la secante necesita dos puntos distintos.' };
      const y0 = f(x0), x1 = x0 + h, y1 = f(x1);
      if (!Number.isFinite(y0)) return { error: `f no tiene valor en x₀ = ${show(x0)}.` };
      const ms = (y1 - y0) / h, mt = derivative(f, x0);
      const draw = empty();
      draw.graph = f;
      // The secant through P and Q, the tangent at P (dashed), and the run h and the rise Δy.
      if (Number.isFinite(ms)) draw.lines.push({ a: ms, b: -1, c: ms * x0 - y0 });
      if (Number.isFinite(mt)) draw.lines.push({ a: mt, b: -1, c: mt * x0 - y0, dash: true });
      draw.paths.push({ pts: [[x0, y0], [x1, y0], [x1, y1]], dash: true });
      draw.dots.push({ p: [x0, y0], label: 'P' }, { p: [x1, y1], label: 'Q', hollow: true });
      const facts: CalcFact[] = [
        { label: `Pendiente de la secante PQ (h = ${show(h)})`, value: `[f(x₀ + h) − f(x₀)] / h = ${show(ms)}` },
        { label: 'Pendiente de la tangente en x₀', value: `f′(${show(x0)}) = ${show(mt)}` },
        { label: 'Diferencia', value: err(ms - mt) },
        { label: 'Recta tangente', value: `y = ${show(mt)}·(x ${x0 >= 0 ? '−' : '+'} ${show(Math.abs(x0))}) ${y0 >= 0 ? '+' : '−'} ${show(Math.abs(y0))}` },
        {
          label: 'Al achicar h, la secante tiende a la tangente',
          value: [1, 0.1, 0.01, 0.001].map((k) => `h = ${show(k)}: ${show((f(x0 + k) - y0) / k)}`).join(' · '),
        },
      ];
      return ready(draw, facts, boxOf([...samples(f, x0 - 3, x0 + 3), [x1, y1]]));
    }
    case 'riemann': {
      const f: Fn = (x) => compiled.f({ x });
      const a = param('a'), b = param('b');
      const n = Math.max(1, Math.min(2000, Math.round(param('n'))));
      const rule = (RULES.some((r) => r.id === layer.params?.rule) ? layer.params!.rule : 'mid') as Rule;
      if (!(b > a)) return { error: 'El «hasta» tiene que ser mayor que el «desde».' };
      const { sum, pieces } = riemann(f, a, b, n, rule);
      const exact = integral(f, a, b);
      const twice = riemann(f, a, b, 2 * n, rule).sum;
      const draw = empty();
      draw.graph = f;
      draw.fills = pieces;
      const ratio = Math.abs(sum - exact) / Math.abs(twice - exact);
      const label = RULES.find((r) => r.id === rule)!.label.toLowerCase();
      const facts: CalcFact[] = [
        { label: `Suma con n = ${n} (${label})`, value: show(sum) },
        { label: `Integral ∫ de ${show(a)} a ${show(b)}`, value: Number.isFinite(exact) ? show(exact) : 'no se pudo calcular (f no tiene valor en todo el intervalo)' },
        { label: 'Error de la suma', value: err(sum - exact) },
        { label: `Con 2n = ${2 * n}`, value: `${show(twice)} · error ${err(twice - exact)}` },
      ];
      if (Number.isFinite(ratio) && Math.abs(sum - exact) > 1e-12)
        facts.push({ label: 'Al duplicar n, el error se divide por', value: `${show(ratio)} (${rule === 'mid' || rule === 'trap' ? '≈ 4: el error baja como 1/n²' : '≈ 2: el error baja como 1/n'})` });
      return ready(draw, facts, boxOf([...samples(f, a, b), [a, 0], [b, 0]]));
    }
    case 'taylor': {
      const f: Fn = (x) => compiled.f({ x });
      const a = param('a');
      const n = Math.max(0, Math.min(30, Math.round(param('n'))));
      const fz = tryCompileComplex(layer.expr ?? tool.expr, (ref) => parseComplex(values[ref]), 'x');
      const wide = 'f' in fz ? taylorCauchy(fz.f, f, a, Math.max(n, 24)) : null;
      let c: number[];
      if (wide) c = wide.slice(0, n + 1);
      else if (n <= 8) c = taylorFit(f, a, n);
      else return { error: 'Con esta función las derivadas se calculan hasta el grado 8.' };
      if (!c.every(Number.isFinite)) return { error: `f no tiene derivadas en a = ${show(a)}.` };
      const P: Fn = (x) => polyAt(c, a, x);
      const draw = empty();
      draw.graph = f;
      draw.graphDashed = true;
      draw.approx = P;
      draw.dots.push({ p: [a, f(a)], label: 'a' });
      // Where Pₙ stays within 0,01 of f, walking out from a.
      const reach = (dir: number) => {
        let d = 0;
        for (let s = 0.02; s <= 20; s += 0.02) {
          if (!(Math.abs(f(a + dir * s) - P(a + dir * s)) < 0.01)) break;
          d = s;
        }
        return d;
      };
      const lo = reach(-1), hi = reach(1);
      const facts: CalcFact[] = [
        { label: `P${String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d])}(x)`, value: polyText(c, a) },
        { label: 'Error en x = a + 1', value: `|f − Pₙ| = ${err(Math.abs(f(a + 1) - P(a + 1)))}` },
        { label: 'Aproxima con error < 0,01', value: hi >= 20 && lo >= 20 ? 'en todo [a − 20, a + 20]' : `de x = ${show(a - lo)} a x = ${show(a + hi)}` },
      ];
      const R = wide ? convergenceRadius(wide) : null;
      if (R === Infinity) facts.push({ label: 'Radio de convergencia', value: 'infinito: la serie converge para todo x' });
      else if (R !== null && R < 1e6) facts.push({ label: 'Radio de convergencia ≈', value: `${show(R)} (la serie converge de x = ${show(a - R)} a x = ${show(a + R)})` });
      return ready(draw, facts, boxOf(samples(f, a - 4, a + 4)));
    }
    case 'slope': {
      const F: Slope = (x, y) => compiled.f({ x, y });
      const x0 = param('x0'), y0 = param('y0'), h = Math.abs(param('h')), xf = param('xf');
      if (!(h > 0)) return { error: 'El paso h tiene que ser mayor que 0.' };
      if (Math.abs(xf - x0) / h > 5000) return { error: 'Son demasiados pasos: agrandá h o acercá «hasta x».' };
      const path = euler(F, x0, y0, h, xf);
      const exact = rk4(F, x0, y0, xf, Math.max(200, Math.ceil(Math.abs(xf - x0) * 100)));
      const half = euler(F, x0, y0, h / 2, xf);
      const draw = empty();
      draw.field = F;
      draw.paths.push({ pts: exact, dash: true }, { pts: path });
      path.forEach((p, i) => draw.dots.push({ p, hollow: i > 0, label: i === 0 ? '(x₀, y₀)' : undefined }));
      const yE = path.at(-1)![1], yX = exact.at(-1)![1], yH = half.at(-1)![1];
      const facts: CalcFact[] = [
        { label: `Euler, ${path.length - 1} pasos de h = ${show(h)}`, value: `y(${show(xf)}) ≈ ${show(yE)}` },
        { label: 'Solución (Runge–Kutta 4, casi exacta)', value: `y(${show(xf)}) = ${show(yX)}` },
        { label: 'Error de Euler', value: err(yE - yX) },
        { label: `Con h/2 = ${show(h / 2)}`, value: `${show(yH)} · error ${err(yH - yX)} (Euler es de orden 1: con pasos chicos el error baja a la mitad)` },
        { label: 'Primer paso', value: `pendiente F${pt(x0, y0)} = ${show(F(x0, y0))} → ${pt(path[1]?.[0] ?? x0, path[1]?.[1] ?? y0)}` },
      ];
      return ready(draw, facts, boxOf([...path, ...exact.filter((_, i) => i % 10 === 0)]));
    }
    case 'polarArea': {
      const r: Fn = (t) => compiled.f({ t });
      const a = param('a'), b = param('b');
      const n = Math.max(1, Math.min(2000, Math.round(param('n'))));
      if (!(b > a)) return { error: 'El «θ hasta» tiene que ser mayor que el «θ desde».' };
      const exact = polarArea(r, a, b);
      const { sum, pieces } = polarSectors(r, a, b, n);
      const draw = empty();
      draw.curve = { fx: (t) => r(t) * Math.cos(t), fy: (t) => r(t) * Math.sin(t), t0: a, t1: b };
      draw.fills = pieces;
      // The whole turn, faint, when only part of it is measured.
      if (b - a < 2 * Math.PI - 1e-9) draw.paths.push({ pts: samples((t) => t, 0, 2 * Math.PI, 300).map(([t]) => [r(t) * Math.cos(t), r(t) * Math.sin(t)]), dash: true });
      const pts: Pt[] = samples((t) => t, a, b, 200).map(([t]) => [r(t) * Math.cos(t), r(t) * Math.sin(t)]);
      const facts: CalcFact[] = [
        { label: 'Área ½∫ r² dθ', value: Number.isFinite(exact) ? show(exact) : 'no se pudo calcular' },
        { label: `Con ${n} sectores circulares`, value: `½ Σ r²·Δθ = ${show(sum)}` },
        { label: 'Error', value: err(sum - exact) },
      ];
      if (samples(r, a, b, 200).some(([, v]) => v < 0))
        facts.push({ label: 'Ojo', value: 'r toma valores negativos: esas partes se dibujan del lado opuesto y su área también se suma.' });
      return ready(draw, facts, boxOf([...pts, [0, 0]]));
    }
  }
}
