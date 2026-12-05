import { useEffect, useMemo, useRef } from 'react';
import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { buildDag, type DagCell } from '../equations/dag';
// FormulaDAG (wigglystuff, MIT): see src/vendor/formula-dag/LICENSE.
import { render as renderFormulaDag } from '../vendor/formula-dag/formula-dag.js';
import dagCss from '../vendor/formula-dag/formula-dag.css?inline';

interface Props {
  wb: Workbook;
  evaluation: Evaluation;
  root: DagCell;
  depth: number;
  theme: 'dark' | 'light';
  /** Clicking an equation goes to its cell. */
  onSelect(cell: DagCell): void;
}

/** The selected cell and the formulas that feed it, drawn as linked equations with FormulaDAG. */
export function EquationView({ wb, evaluation, root, depth, theme, onSelect }: Props) {
  const slot = useRef<HTMLDivElement>(null);
  const dag = useMemo(() => buildDag(wb, evaluation.values, root, { depth, maxFormulas: 30 }), [wb, evaluation, root.sheetId, root.key, depth]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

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

    const state: Record<string, unknown> = { ...dag.state, theme };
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
    let cleanup: (() => void) | undefined;
    let gone = false;
    void Promise.resolve(renderFormulaDag({ model, el })).then((fn: unknown) => {
      if (gone && typeof fn === 'function') fn();
      else cleanup = fn as () => void;
    });
    return () => {
      gone = true;
      cleanup?.();
    };
  }, [dag, theme]);

  if (!dag) return <p className="empty">Elegí una celda con fórmula para ver su ecuación y de dónde salen sus datos.</p>;
  return (
    <>
      <div ref={slot} className="equation-dag" />
      {dag.cut > 0 && (
        <p className="empty" style={{ paddingTop: 0 }}>
          {dag.cut} fórmula{dag.cut === 1 ? '' : 's'} más arriba no se dibuja{dag.cut === 1 ? '' : 'n'}: aparecen como datos. Subí los niveles en el panel para verlas.
        </p>
      )}
    </>
  );
}
