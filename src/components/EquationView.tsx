import { useEffect, useMemo, useRef, useState } from 'react';
import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { buildDag, type Dag, type DagCell } from '../equations/dag';
import { edgeDashes, type LineOptions } from '../equations/lines';
import { readGrowth, sweep } from '../equations/growth';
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
  /** Show the function plot under the diagram. */
  plot: boolean;
  /** Clicking an equation goes to its cell. */
  onSelect(cell: DagCell): void;
  /** How many arrow crossings were left, for the strip above. */
  onLayout?(info: { crossings: number }): void;
}

/** The selected cell and the formulas that feed it, drawn as linked equations with FormulaDAG. */
export function EquationView({ wb, evaluation, root, depth, theme, lines, plot, onSelect, onLayout }: Props) {
  const slot = useRef<HTMLDivElement>(null);
  const dag = useMemo(() => buildDag(wb, evaluation.values, root, { depth, maxFormulas: 30 }), [wb, evaluation, root.sheetId, root.key, depth]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const dashes = useMemo(() => edgeDashes(lines), [lines]);
  const dashKey = JSON.stringify(dashes);

  useEffect(() => onLayout?.({ crossings: dag?.crossings ?? 0 }), [dag, onLayout]);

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

    const state: Record<string, unknown> = { ...dag.state, theme, edge_dash: dashes };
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
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dag, theme, dashKey]);

  if (!dag) return <p className="empty">Elegí una celda con fórmula para ver su ecuación y de dónde salen sus datos.</p>;
  return (
    <>
      <div ref={slot} className="equation-dag" />
      {dag.cut > 0 && (
        <p className="empty" style={{ paddingTop: 0 }}>
          {dag.cut} fórmula{dag.cut === 1 ? '' : 's'} más arriba no se dibuja{dag.cut === 1 ? '' : 'n'}: aparecen como datos. Subí los niveles en el panel para verlas.
        </p>
      )}
      {plot && <FunctionPlot dag={dag} />}
    </>
  );
}

type Param = { value: number; symbol: string; label: string };
type Formula = { name: string; symbol: string; label: string };

/** How one result changes when one of its data changes, recalculated with Cells' engine. */
function FunctionPlot({ dag }: { dag: Dag }) {
  const params = dag.state.parameters as Record<string, Param>;
  const formulas = dag.state.formulas as Formula[];
  const values = dag.state.values as Record<string, number>;
  const paramIds = Object.keys(params);
  const rootName = formulas[0]?.name;
  const [pick, setPick] = useState<{ param: string; out: string; from: string; to: string } | null>(null);

  // A data value that actually moves the result is the useful default.
  const defaults = useMemo(() => {
    const moves = (p: string) => {
      const v = values[p] || 1;
      const a = dag.recompute({ ...values, [p]: v }).outputs[rootName];
      const b = dag.recompute({ ...values, [p]: v * 1.5 }).outputs[rootName];
      return a !== null && b !== null && Math.abs(a - b) > 1e-12 * (Math.abs(a) + 1);
    };
    const param = paramIds.find(moves) ?? paramIds[0];
    return { param, out: rootName };
  }, [dag]); // eslint-disable-line react-hooks/exhaustive-deps

  const param = pick && params[pick.param] ? pick.param : defaults.param;
  const out = pick && formulas.some((f) => f.name === pick.out) ? pick.out : defaults.out;
  const v = param ? values[param] : 0;
  const auto = v > 0 ? [0, 2 * v] : v < 0 ? [2 * v, 0] : [-1, 1];
  const from = pick && pick.param === param && pick.from !== '' && Number.isFinite(+pick.from) ? +pick.from : auto[0];
  const to = pick && pick.param === param && pick.to !== '' && Number.isFinite(+pick.to) ? +pick.to : auto[1];

  const samples = useMemo(
    () => (param && out ? sweep((x) => dag.recompute({ ...values, [param]: x }).outputs[out] ?? null, from, to) : []),
    [dag, param, out, from, to], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!paramIds.length) return <p className="empty">Esta fórmula no tiene datos numéricos para variar.</p>;

  const p = params[param];
  const f = formulas.find((x) => x.name === out)!;
  const xName = texToPlain(p.symbol), yName = texToPlain(f.symbol);
  const growth = readGrowth(samples);
  const set = (patch: Partial<{ param: string; out: string; from: string; to: string }>) =>
    setPick({ param, out, from: pick?.param === param ? pick.from : '', to: pick?.param === param ? pick.to : '', ...patch });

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
        <label>desde <input inputMode="decimal" value={pick?.param === param && pick.from !== '' ? pick.from : String(from)} onChange={(e) => set({ from: e.target.value })} /></label>
        <label>hasta <input inputMode="decimal" value={pick?.param === param && pick.to !== '' ? pick.to : String(to)} onChange={(e) => set({ to: e.target.value })} /></label>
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
