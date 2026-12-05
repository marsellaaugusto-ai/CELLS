import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { buildDag, type Dag, type DagCell, type DagRange } from '../equations/dag';
import { parseKey, toKey } from '../model/address';
import { edgeDashes, type LineOptions } from '../equations/lines';
import { readGrowth, type Sample } from '../equations/growth';
import { texToPlain } from '../equations/names';
import { Plot } from './Plot';
// FormulaDAG (wigglystuff, MIT): see src/vendor/formula-dag/LICENSE.
import { render as renderFormulaDag } from '../vendor/formula-dag/formula-dag.js';
import dagCss from '../vendor/formula-dag/formula-dag.css?inline';

interface Props {
  wb: Workbook;
  evaluation: Evaluation;
  root: DagCell;
  depth: number;
  theme: 'dark' | 'light';
  lines: LineOptions;
  /** Show the large function plot under the diagram. */
  plot: boolean;
  setPlot(v: boolean): void;
  /** Small charts beside every formula and in every number's chip. */
  sparksAll: boolean;
  /** The charts chosen one by one (right click): keys from chartKey(). */
  charts: string[];
  setCharts(keys: string[]): void;
  /** Clicking an equation goes to its cell. */
  onSelect(cell: DagCell): void;
  /** How many arrow crossings were left, for the strip above. */
  onLayout?(info: { crossings: number }): void;
}

type Param = { value: number; symbol: string; label: string };
type Formula = { name: string; symbol: string; label: string; color: { light: string; dark: string } };
/** Which result to plot against which number, and the range typed for it ('' = automatic). */
export interface Pick {
  param: string;
  out: string;
  from: string;
  to: string;
}
/** One number swept over its range: every formula's value at each step. */
interface Sweep {
  xs: number[];
  outs: Record<string, (number | null)[]>;
}

const SPARK_POINTS = 21;
const autoRange = (v: number): [number, number] => (v > 0 ? [0, 2 * v] : v < 0 ? [2 * v, 0] : [-1, 1]);

/**
 * A chosen chart, kept by cell so it stays when the diagram is drawn again:
 * "sheetId!D4|curva" (a formula's curve), "sheetId!B4|dato" (a number's chip),
 * "sheetId!E10|datos|E2:E8" (the data of a range a formula reads).
 */
export const chartKey = (cell: DagCell, what: string) => `${cell.sheetId}!${cell.key}|${what}`;

/** The selected cell and the formulas that feed it, drawn as linked equations with FormulaDAG. */
export function EquationView({ wb, evaluation, root, depth, theme, lines, plot, setPlot, sparksAll, charts, setCharts, onSelect, onLayout }: Props) {
  const slot = useRef<HTMLDivElement>(null);
  const dag = useMemo(() => buildDag(wb, evaluation.values, root, { depth, maxFormulas: 30 }), [wb, evaluation, root.sheetId, root.key, depth]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const dashes = useMemo(() => edgeDashes(lines), [lines]);
  const dashKey = JSON.stringify(dashes);
  const [slots, setSlots] = useState<{ cards: Record<string, HTMLElement>; chips: Record<string, HTMLElement> }>({ cards: {}, chips: {} });
  const relayout = useRef<() => void>(() => {});
  const [pick, setPick] = useState<Pick | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; kind: 'card' | 'chip'; name: string } | null>(null);

  useEffect(() => onLayout?.({ crossings: dag?.crossings ?? 0 }), [dag, onLayout]);
  useEffect(() => setPick(null), [dag]);

  const params = (dag?.state.parameters ?? {}) as Record<string, Param>;
  const formulas = (dag?.state.formulas ?? []) as Formula[];
  const values = (dag?.state.values ?? {}) as Record<string, number>;
  const rootName = formulas[0]?.name;

  // A number that actually moves the result is the useful default to plot against.
  const defaultParam = useMemo(() => {
    if (!dag) return '';
    const ids = Object.keys(params);
    const moves = (p: string) => {
      const v = values[p] || 1;
      const a = dag.recompute({ ...values, [p]: v }).outputs[rootName];
      const b = dag.recompute({ ...values, [p]: v * 1.5 }).outputs[rootName];
      return a !== null && b !== null && Math.abs(a - b) > 1e-12 * (Math.abs(a) + 1);
    };
    return ids.find(moves) ?? ids[0] ?? '';
  }, [dag]); // eslint-disable-line react-hooks/exhaustive-deps
  const param = pick && params[pick.param] ? pick.param : defaultParam;
  const out = pick && formulas.some((f) => f.name === pick.out) ? pick.out : rootName;

  // Which charts show: all of them, or the ones chosen with a right click.
  const chosen = new Set(charts);
  const keyOf = (kind: 'card' | 'chip', name: string, what: string) => {
    const cell = kind === 'card' ? dag?.formulaCell[name] : dag?.paramCell[name];
    return cell ? chartKey(cell, what) : '';
  };
  const showsCurve = (f: string) => sparksAll || chosen.has(keyOf('card', f, 'curva'));
  const showsChip = (p: string) => sparksAll || chosen.has(keyOf('chip', p, 'dato'));
  const shownRanges = (f: string) => (dag?.ranges[f] ?? []).filter((r) => chosen.has(keyOf('card', f, `datos|${r.ref}`)));
  const toggle = (key: string) => setCharts(chosen.has(key) ? charts.filter((k) => k !== key) : [...charts, key]);

  // Numbers to sweep: the one the curves follow (if any curve shows) and each chip with a chart.
  const needed = [...new Set([...(formulas.some((f) => showsCurve(f.name)) ? [param] : []), ...Object.keys(params).filter(showsChip)])].filter(Boolean);
  const neededKey = needed.join(',');

  // Sweep in small slices, so the page stays responsive while the charts fill in. Results are
  // kept while the diagram stays the same.
  const [sweeps, setSweeps] = useState<Record<string, Sweep>>({});
  const sweptFor = useRef<{ dag: Dag | null; done: Set<string> }>({ dag: null, done: new Set() });
  useEffect(() => {
    if (sweptFor.current.dag !== dag) {
      sweptFor.current = { dag, done: new Set() };
      setSweeps({});
    }
    if (!dag) return;
    const done = sweptFor.current.done;
    const order = needed.filter((p) => !done.has(p));
    let cancelled = false;
    let timer = 0;
    let i = 0, k = 0;
    let current: Sweep | null = null;
    const step = () => {
      const until = performance.now() + 12;
      while (!cancelled && i < order.length && performance.now() < until) {
        const p = order[i];
        const [from, to] = autoRange(values[p]);
        current ??= { xs: [], outs: Object.fromEntries(formulas.map((f) => [f.name, []])) };
        const x = from + ((to - from) * k) / (SPARK_POINTS - 1);
        const r = dag.recompute({ ...values, [p]: x }).outputs;
        current.xs.push(x);
        for (const f of formulas) current.outs[f.name].push(r[f.name] !== null && Number.isFinite(r[f.name]) ? r[f.name] : null);
        if (++k === SPARK_POINTS) {
          const finished = current;
          done.add(p);
          setSweeps((s) => ({ ...s, [p]: finished }));
          current = null;
          k = 0;
          i++;
        }
      }
      if (!cancelled && i < order.length) timer = window.setTimeout(step, 0);
    };
    timer = window.setTimeout(step, 30);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dag, neededKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dag || !slot.current) return;
    // Like in a notebook, the widget lives in its own shadow root: its styles stay inside and
    // its theme watcher doesn't see (and retrigger on) the app's own changes.
    const host = document.createElement('div');
    slot.current.replaceChildren(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = dagCss;
    const el = document.createElement('div');
    shadow.append(style, el);

    // After each build, find the slots FormulaDAG left for the small charts.
    const onBuild = (relayoutSoon: () => void) => {
      relayout.current = relayoutSoon;
      const cards: Record<string, HTMLElement> = {}, chips: Record<string, HTMLElement> = {};
      shadow.querySelectorAll<HTMLElement>('[data-spark]').forEach((n) => (cards[n.dataset.spark!] = n));
      shadow.querySelectorAll<HTMLElement>('[data-spark-param]').forEach((n) => (chips[n.dataset.sparkParam!] = n));
      setSlots({ cards, chips });
    };
    // Right click on a formula or a number: the menu to add a chart beside it.
    const onContext = (e: Event) => {
      const me = e as MouseEvent;
      const target = me.composedPath()[0] as Element;
      const num = target.closest?.('[data-tangle-param]') as HTMLElement | null;
      const card = target.closest?.('[data-node]') as HTMLElement | null;
      const result = target.closest?.('[data-fdag-link]') as HTMLElement | null;
      const pick = num ? { kind: 'chip' as const, name: num.dataset.tangleParam! } : card ? { kind: 'card' as const, name: card.dataset.node! } : result ? { kind: 'card' as const, name: result.dataset.fdagLink! } : null;
      if (!pick) return;
      me.preventDefault();
      setMenu({ x: me.clientX, y: me.clientY, ...pick });
    };
    shadow.addEventListener('contextmenu', onContext);
    const state: Record<string, unknown> = { ...dag.state, theme, edge_dash: dashes, on_build: onBuild };
    const listeners: Record<string, (() => void)[]> = {};
    const fire = (key: string) => (listeners[`change:${key}`] ?? []).slice().forEach((cb) => cb());
    const model = {
      get: (key: string) => state[key],
      set: (key: string, value: unknown) => {
        state[key] = value;
        if (key === 'values') {
          // A dragged number: recalculate with Cells' engine on the cells in the diagram.
          const r = dag.recompute(value as Record<string, number>);
          state.outputs = r.outputs;
          state.output_errors = r.errors;
          fire('values');
          fire('outputs');
          fire('output_errors');
          return;
        }
        if (key === 'dragging' && !value) state.committed_outputs = state.outputs;
        if (key === 'selected' && value && dag.formulaCell[value as string]) onSelectRef.current(dag.formulaCell[value as string]);
        fire(key);
      },
      save_changes: () => {},
      on: (event: string, cb: () => void) => void (listeners[event] ||= []).push(cb),
      off: (event: string, cb: () => void) => void (listeners[event] = (listeners[event] ?? []).filter((f) => f !== cb)),
    };
    // Printed on white paper: draw in the light theme while printing.
    const beforePrint = () => model.set('theme', 'light');
    const afterPrint = () => model.set('theme', theme);
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    let cleanup: (() => void) | undefined;
    let gone = false;
    void Promise.resolve(renderFormulaDag({ model, el })).then((fn: unknown) => {
      if (gone && typeof fn === 'function') fn();
      else cleanup = fn as () => void;
    });
    return () => {
      gone = true;
      setSlots({ cards: {}, chips: {} });
      shadow.removeEventListener('contextmenu', onContext);
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dag, theme, dashKey]);

  // A chart that appears or goes changes a formula's size: lay the arrows out again.
  const shownKey = [sparksAll, ...charts].join('|');
  useEffect(() => {
    const t = setTimeout(() => relayout.current(), 0);
    return () => clearTimeout(t);
  }, [shownKey, slots]);

  if (!dag) return <p className="empty">Elegí una celda con fórmula para ver su ecuación y de dónde salen sus datos.</p>;
  const nameOfParam = (p: string) => (params[p] ? texToPlain(params[p].symbol) : '');
  const colorOf = (f: Formula) => (theme === 'light' ? f.color.light : f.color.dark);
  const open = (next: Pick) => {
    setPick(next);
    setPlot(true);
  };
  const cellText = (c: DagCell | undefined) => (c ? `${c.sheetId === root.sheetId ? '' : `${wb.sheets.find((s) => s.id === c.sheetId)?.name}!`}${c.key}` : '');

  return (
    <>
      <div ref={slot} className="equation-dag" />
      {formulas.map((f) => {
        const el = slots.cards[f.name];
        if (!el) return null;
        const sw = sweeps[param];
        const rs = shownRanges(f.name);
        if (!showsCurve(f.name) && !rs.length) return null;
        return createPortal(
          <>
            {showsCurve(f.name) && (
              <Spark
                size="card"
                samples={sw ? sw.xs.map((x, j) => ({ x, y: sw.outs[f.name][j] })) : null}
                current={values[param]}
                color={colorOf(f)}
                caption={(g) => (g.kind === 'constant' ? `no depende de ${nameOfParam(param)}` : `${g.short} · ${nameOfParam(param)}`)}
                title={(g) => `${texToPlain(f.symbol)} según ${nameOfParam(param)}: ${g.text} Clic para ampliar.`}
                onClick={() => open({ param, out: f.name, from: '', to: '' })}
              />
            )}
            {rs.map((r) => (
              <RangeBars key={r.ref} range={r} wb={wb} evaluation={evaluation} color={colorOf(f)} onClick={() => onSelect({ sheetId: r.sheetId, key: r.keys[0] })} />
            ))}
          </>,
          el,
          f.name,
        );
      })}
      {Object.keys(params).map((p) => {
        const el = slots.chips[p];
        if (!el) return null;
        el.classList.toggle('is-chosen', p === param && formulas.some((f) => showsCurve(f.name)));
        if (!showsChip(p)) return null;
        const sw = sweeps[p];
        return createPortal(
          <Spark
            size="chip"
            samples={sw ? sw.xs.map((x, j) => ({ x, y: sw.outs[rootName][j] })) : null}
            current={values[p]}
            color="currentColor"
            title={(g) => `${texToPlain(formulas[0].symbol)} según ${nameOfParam(p)}: ${g.text} Clic para ver cada ecuación según ${nameOfParam(p)}.`}
            onClick={() => setPick({ param: p, out, from: '', to: '' })}
          />,
          el,
          p,
        );
      })}
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          {menu.kind === 'card' ? (() => {
            const f = formulas.find((x) => x.name === menu.name);
            if (!f) return null;
            const sym = texToPlain(f.symbol);
            const curveKey = keyOf('card', f.name, 'curva');
            return (
              <>
                <div className="ctx-title">{sym} · {cellText(dag.formulaCell[f.name])}</div>
                {Object.keys(params).length > 0 && (
                  <MenuCheck on={showsCurve(f.name)} disabled={sparksAll} onClick={() => toggle(curveKey)}>
                    Gráfico al lado: {sym} según {nameOfParam(param)}
                  </MenuCheck>
                )}
                {(dag.ranges[f.name] ?? []).map((r) => {
                  const key = keyOf('card', f.name, `datos|${r.ref}`);
                  return (
                    <MenuCheck key={r.ref} on={chosen.has(key)} onClick={() => toggle(key)}>
                      Gráfico de los datos de {r.ref} ({r.keys.length} celdas)
                    </MenuCheck>
                  );
                })}
                {Object.keys(params).length > 0 && (
                  <button type="button" onClick={() => open({ param, out: f.name, from: '', to: '' })}>Ampliar en el gráfico grande</button>
                )}
                <button type="button" onClick={() => dag.formulaCell[f.name] && onSelect(dag.formulaCell[f.name])}>Ir a la celda {cellText(dag.formulaCell[f.name])}</button>
              </>
            );
          })() : (() => {
            const p = menu.name;
            if (!params[p]) return null;
            const sym = nameOfParam(p), res = texToPlain(formulas[0].symbol);
            return (
              <>
                <div className="ctx-title">{sym} · {params[p].label}</div>
                <MenuCheck on={showsChip(p)} disabled={sparksAll} onClick={() => toggle(keyOf('chip', p, 'dato'))}>
                  Gráfico al lado: {res} según {sym}
                </MenuCheck>
                <button type="button" onClick={() => setPick({ param: p, out, from: '', to: '' })}>Que las curvas de las ecuaciones sigan a {sym}</button>
                <button type="button" onClick={() => open({ param: p, out: rootName, from: '', to: '' })}>Ampliar: {res} según {sym}</button>
                {dag.paramCell[p] && <button type="button" onClick={() => onSelect(dag.paramCell[p])}>Ir a la celda {cellText(dag.paramCell[p])}</button>}
              </>
            );
          })()}
          {charts.length > 0 && <button type="button" className="ctx-quiet" onClick={() => setCharts([])}>Quitar todos los gráficos elegidos</button>}
        </ContextMenu>
      )}
      {dag.cut > 0 && (
        <p className="empty" style={{ paddingTop: 0 }}>
          {dag.cut} fórmula{dag.cut === 1 ? '' : 's'} más arriba no se dibuja{dag.cut === 1 ? '' : 'n'}: aparecen como datos. Subí los niveles en el panel para verlas.
        </p>
      )}
      {!sparksAll && !charts.length && (
        <p className="empty" style={{ paddingTop: 0 }}>Clic derecho en una ecuación o en un dato para poner un gráfico al lado.</p>
      )}
      {plot && <FunctionPlot dag={dag} param={param} out={out} pick={pick} setPick={setPick} />}
    </>
  );
}

/** A small menu at the pointer; closes on a click outside, Escape, or after a choice. */
function ContextMenu({ x, y, onClose, children }: { x: number; y: number; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  useEffect(() => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setPos({ left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
      el.querySelector<HTMLElement>('button')?.focus();
    }
    const down = (e: Event) => !el?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key);
      window.removeEventListener('resize', onClose);
    };
  }, [x, y, onClose]);
  return (
    <div ref={ref} className="ctx-menu" role="menu" style={pos} onClick={(e) => (e.target as HTMLElement).closest('button') && onClose()}>
      {children}
    </div>
  );
}

function MenuCheck({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick(): void; children: ReactNode }) {
  return (
    <button type="button" role="menuitemcheckbox" aria-checked={on} disabled={disabled} title={disabled ? 'Con «En todas» prendido ya se muestra; apagalo para elegir uno por uno.' : undefined} onClick={onClick}>
      <span className="ctx-check">{on ? '✓' : ''}</span>
      {children}
    </button>
  );
}

/** The numbers of a range a formula reads, as small bars, named by the text to their left. */
function RangeBars({ range, wb, evaluation, color, onClick }: { range: DagRange; wb: Workbook; evaluation: Evaluation; color: string; onClick(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const stop = (e: Event) => e.stopPropagation();
    const click = (e: Event) => {
      e.stopPropagation();
      clickRef.current();
    };
    el.addEventListener('pointerdown', stop);
    el.addEventListener('mousedown', stop);
    el.addEventListener('click', click);
    return () => {
      el.removeEventListener('pointerdown', stop);
      el.removeEventListener('mousedown', stop);
      el.removeEventListener('click', click);
    };
  }, []);
  const vals = evaluation.values[range.sheetId] ?? {};
  const sheet = wb.sheets.find((s) => s.id === range.sheetId);
  const points = range.keys.flatMap((key) => {
    const v = vals[key];
    if (typeof v !== 'number') return [];
    const { r, c } = parseKey(key);
    let name = key;
    for (let cc = c - 1; cc >= 0 && sheet; cc--) {
      const t = vals[toKey(r, cc)];
      if (typeof t === 'string' && t.trim()) {
        name = t;
        break;
      }
    }
    return [{ key, name, v }];
  });
  const shown = points.slice(0, 40);
  const W = 150, H = 40;
  const lo = Math.min(0, ...shown.map((p) => p.v)), hi = Math.max(0, ...shown.map((p) => p.v));
  const span = hi - lo || 1, zero = H - ((0 - lo) / span) * H;
  const bw = shown.length ? W / shown.length : W;
  const sum = points.reduce((a, p) => a + p.v, 0);
  const fmt = (v: number) => v.toLocaleString('es-AR', { maximumSignificantDigits: 4 });
  const title = points.length
    ? `${range.ref}: ${points.length} números · mín ${fmt(Math.min(...points.map((p) => p.v)))} · máx ${fmt(Math.max(...points.map((p) => p.v)))} · suma ${fmt(sum)}\n` +
      shown.map((p) => `${p.name}: ${fmt(p.v)}`).join('\n')
    : `${range.ref}: sin números`;
  return (
    <div ref={ref} role="button" tabIndex={-1} title={title} style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
      <svg width={W} height={H} aria-hidden="true" style={{ display: 'block' }}>
        <line x1={0} x2={W} y1={zero} y2={zero} stroke="currentColor" strokeOpacity={0.25} />
        {shown.map((p, i) => {
          const y = H - ((p.v - lo) / span) * H;
          return <rect key={p.key} x={i * bw + Math.min(1, bw * 0.15)} width={Math.max(1, bw - Math.min(2, bw * 0.3))} y={Math.min(y, zero)} height={Math.max(1, Math.abs(zero - y))} rx={Math.min(2, bw / 4)} fill={color} />;
        })}
      </svg>
      <span style={{ fontSize: 10, lineHeight: '12px', whiteSpace: 'nowrap', color: 'color-mix(in srgb, currentColor, transparent 35%)', fontFamily: 'var(--mono, monospace)' }}>
        {range.ref} · {points.length} dato{points.length === 1 ? '' : 's'}
      </span>
    </div>
  );
}

/**
 * A small chart in a FormulaDAG slot: the curve, a dot at today's value, and (on cards) a short
 * reading of its shape. It lives inside the widget's shadow root, so it takes clicks natively.
 */
function Spark({ size, samples, current, color, caption, title, onClick }: {
  size: 'card' | 'chip';
  samples: Sample[] | null;
  current: number;
  color: string;
  caption?: (g: ReturnType<typeof readGrowth>) => string;
  title: (g: ReturnType<typeof readGrowth>) => string;
  onClick(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Keep FormulaDAG from treating this as a click on the card or a drag of the chip.
    const stop = (e: Event) => e.stopPropagation();
    const click = (e: Event) => {
      e.stopPropagation();
      clickRef.current();
    };
    el.addEventListener('pointerdown', stop);
    el.addEventListener('mousedown', stop);
    el.addEventListener('click', click);
    return () => {
      el.removeEventListener('pointerdown', stop);
      el.removeEventListener('mousedown', stop);
      el.removeEventListener('click', click);
    };
  }, []);
  const W = size === 'card' ? 92 : 48, H = size === 'card' ? 30 : 16, pad = 3;
  const growth = samples ? readGrowth(samples) : null;
  const pts = samples?.filter((s): s is { x: number; y: number } => s.y !== null) ?? [];
  let path = '', dot: { x: number; y: number } | null = null;
  if (pts.length > 1) {
    const x0 = samples![0].x, x1 = samples![samples!.length - 1].x;
    const ys = pts.map((p) => p.y);
    const lo = Math.min(...ys), hi = Math.max(...ys), flat = hi - lo <= Math.max(Math.abs(hi), 1) * 1e-9;
    const px = (x: number) => pad + ((x - x0) / (x1 - x0 || 1)) * (W - 2 * pad);
    const py = (y: number) => (flat ? H / 2 : H - pad - ((y - lo) / (hi - lo)) * (H - 2 * pad));
    let pen = false;
    for (const s of samples!) {
      if (s.y === null) {
        pen = false;
        continue;
      }
      path += `${pen ? 'L' : 'M'}${px(s.x).toFixed(1)},${py(s.y).toFixed(1)}`;
      pen = true;
    }
    // Today's value: the sample nearest to it.
    const near = pts.reduce((a, b) => (Math.abs(b.x - current) < Math.abs(a.x - current) ? b : a));
    dot = { x: px(near.x), y: py(near.y) };
  }
  const faint = growth?.kind === 'constant';
  return (
    <div
      ref={ref}
      role="button"
      tabIndex={-1}
      title={growth ? title(growth) : 'Calculando…'}
      style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, width: W, opacity: faint ? 0.45 : 1 }}
    >
      <svg width={W} height={H} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
        {!samples && <line x1={pad} x2={W - pad} y1={H / 2} y2={H / 2} stroke="currentColor" strokeOpacity={0.2} strokeDasharray="2 3" />}
        {path && <path d={path} fill="none" stroke={color} strokeWidth={size === 'card' ? 1.6 : 1.3} strokeLinejoin="round" strokeLinecap="round" />}
        {dot && <circle cx={dot.x} cy={dot.y} r={size === 'card' ? 2.8 : 2.2} fill={color} stroke="var(--well, #fff)" strokeWidth={1} />}
      </svg>
      {size === 'card' && caption && (
        <span style={{ fontSize: 10, lineHeight: '12px', whiteSpace: 'nowrap', color: 'color-mix(in srgb, currentColor, transparent 35%)', fontFamily: 'var(--mono, monospace)' }}>
          {growth ? caption(growth) : '…'}
        </span>
      )}
    </div>
  );
}

/** How one result changes when one of its data changes, recalculated with Cells' engine. */
function FunctionPlot({ dag, param, out, pick, setPick }: { dag: Dag; param: string; out: string; pick: Pick | null; setPick(p: Pick): void }) {
  const params = dag.state.parameters as Record<string, Param>;
  const formulas = dag.state.formulas as Formula[];
  const values = dag.state.values as Record<string, number>;
  const paramIds = Object.keys(params);
  const v = param ? values[param] : 0;
  const auto = autoRange(v);
  const typed = pick && pick.param === param ? pick : null;
  const from = typed && typed.from !== '' && Number.isFinite(+typed.from) ? +typed.from : auto[0];
  const to = typed && typed.to !== '' && Number.isFinite(+typed.to) ? +typed.to : auto[1];

  const samples = useMemo(() => {
    if (!param || !out) return [];
    return Array.from({ length: 61 }, (_, i) => {
      const x = from + ((to - from) * i) / 60;
      const y = dag.recompute({ ...values, [param]: x }).outputs[out] ?? null;
      return { x, y: y !== null && Number.isFinite(y) ? y : null };
    });
  }, [dag, param, out, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!paramIds.length) return <p className="empty">Esta fórmula no tiene datos numéricos para variar.</p>;

  const p = params[param];
  const f = formulas.find((x) => x.name === out)!;
  const xName = texToPlain(p.symbol), yName = texToPlain(f.symbol);
  const growth = readGrowth(samples);
  const set = (patch: Partial<Pick>) => setPick({ param, out, from: typed?.from ?? '', to: typed?.to ?? '', ...patch });

  return (
    <div className="function-plot">
      <div className="plot-controls">
        <label>
          Resultado{' '}
          <select value={out} onChange={(e) => set({ out: e.target.value })}>
            {formulas.map((x) => <option key={x.name} value={x.name}>{texToPlain(x.symbol)} · {x.label}</option>)}
          </select>
        </label>
        <label>
          según{' '}
          <select value={param} onChange={(e) => setPick({ param: e.target.value, out, from: '', to: '' })}>
            {paramIds.map((id) => <option key={id} value={id}>{texToPlain(params[id].symbol)} · {params[id].label}</option>)}
          </select>
        </label>
        <label>desde <input inputMode="decimal" value={typed && typed.from !== '' ? typed.from : String(from)} onChange={(e) => set({ from: e.target.value })} /></label>
        <label>hasta <input inputMode="decimal" value={typed && typed.to !== '' ? typed.to : String(to)} onChange={(e) => set({ to: e.target.value })} /></label>
      </div>
      <Plot
        kind="line"
        data={{ categories: samples.map((s) => String(s.x)), xs: samples.map((s) => s.x), series: [{ name: yName, values: samples.map((s) => s.y) }], numericX: true }}
        xLabel={`${xName} (${p.label})`}
        yLabel={yName}
        marker={{ x: v, label: `hoy: ${xName} = ${v.toPrecision(4).replace(/\.?0+$/, '')}` }}
        height={240}
        empty="Con estos valores la fórmula no da un número (revisá el rango)."
      />
      <p className="growth"><b>{yName}</b> según <b>{xName}</b>: {growth.text}</p>
    </div>
  );
}
