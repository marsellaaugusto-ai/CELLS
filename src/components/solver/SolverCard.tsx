import { useEffect, useRef, useState } from 'react';
import { parseLiteral } from '../../engine/evaluate';
import { rectLabel, type Rect } from '../../model/address';
import type { Sheet, Value, Workbook } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { runInChunks, type Running } from '../../solver/chunks';
import { buildProblem, emptySpec, OP_LABELS, type ConstraintOp, type SolverSpec } from '../../solver/model';
import type { Sense } from '../../solver/problem';
import { verdict } from '../../solver/report';
import { solve } from '../../solver/solve';
import { asNumber, resultsWith } from '../../whatif/recalc';
import { Card, Toggle } from '../ui';
import { SolverReport, type Outcome } from './SolverReport';

// Explorar → Solver: the best value of a result (largest, smallest or a given value) changing
// several cells, with conditions, as Excel's Solver. The setup is saved in the book; the answer
// is written into the cells in one step (Ctrl+Z undoes it) and a table shows which conditions
// hold it back.

const SENSES: { id: Sense; label: string }[] = [
  { id: 'max', label: 'Máximo' },
  { id: 'min', label: 'Mínimo' },
  { id: 'value', label: 'Valor de' },
];
const OPS = Object.keys(OP_LABELS) as ConstraintOp[];

export function SolverCard({ wb, sheet, rect, activeKey, values, edit }: { wb: Workbook; sheet: Sheet; rect: Rect; activeKey: string; values: Record<string, Value>; edit(e: Edit): void }) {
  const saved = wb.solver?.sheetId === sheet.id ? wb.solver : null;
  const [spec, setSpec] = useState<SolverSpec>(() => saved ?? emptySpec(sheet.id));
  const [targetText, setTargetText] = useState(saved?.target != null ? String(saved.target) : '');
  const [error, setError] = useState<string | null>(null);
  const [evals, setEvals] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const running = useRef<Running | null>(null);
  useEffect(() => () => running.current?.stop(), []);
  // Another sheet, or the book's setup changed (opened, undone): start from what is saved.
  useEffect(() => {
    setSpec(saved ?? emptySpec(sheet.id));
    setTargetText(saved?.target != null ? String(saved.target) : '');
    setOutcome(null);
    setError(null);
  }, [sheet.id, saved]);

  const set = (p: Partial<SolverSpec>) => setSpec((s) => ({ ...s, ...p }));
  const setRow = (i: number, p: Partial<SolverSpec['constraints'][number]>) => set({ constraints: spec.constraints.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const selection = rectLabel(rect);
  const busy = evals !== null;

  const run = () => {
    const target = parseLiteral(targetText.trim());
    const next: SolverSpec = { ...spec, objective: spec.objective.trim() || activeKey, ...(spec.sense === 'value' ? { target: typeof target === 'number' ? target : NaN } : { target: undefined }) };
    if (next.target === undefined) delete next.target;
    setSpec(next);
    const built = buildProblem(wb, next);
    setOutcome(null);
    if (typeof built === 'string') return setError(built);
    setError(null);
    if (JSON.stringify(next) !== JSON.stringify(wb.solver)) edit({ type: 'solver', value: next });
    const before = built.vars.map((k) => sheet.cells[k]?.raw ?? '');
    setEvals(0);
    running.current = runInChunks(
      solve(built.problem),
      (p) => setEvals(p.evals),
      (r) => {
        running.current = null;
        setEvals(null);
        const v = verdict(r);
        const raws = r.x.map((x) => String(+x.toPrecision(12)));
        if (v.write) built.vars.forEach((k, i) => edit({ type: 'setCell', sheetId: sheet.id, key: k, raw: raws[i] }));
        const got = v.write ? resultsWith(wb, sheet.id, Object.fromEntries(built.vars.map((k, i) => [k, raws[i]])), built.outputs).map(asNumber) : [];
        setOutcome({ result: r, verdict: v, built, before, got });
      },
    );
  };
  const stop = () => {
    running.current?.stop();
    running.current = null;
    setEvals(null);
    setOutcome(null);
    setError(verdict({ status: 'stopped', method: 'nonlinear', x: [], obj: NaN, g: [], evals: 0 }, true).text);
  };
  const restore = () => {
    if (!outcome) return;
    outcome.built.vars.forEach((k, i) => edit({ type: 'setCell', sheetId: sheet.id, key: k, raw: outcome.before[i] }));
    setOutcome(null);
  };

  return (
    <Card title="Solver">
      <p>El mejor valor de un resultado cambiando varias celdas, con condiciones: la mezcla de productos que más gana, la dieta más barata, el diseño más liviano que resiste.</p>
      <div className="slv-form">
        <label>
          Objetivo
          <input className="field" aria-label="Celda objetivo" placeholder={activeKey} value={spec.objective} onChange={(e) => set({ objective: e.target.value })} />
        </label>
        <div className="slv-sense" role="group" aria-label="Para">
          {SENSES.map((s) => (
            <button key={s.id} type="button" className="pill" aria-pressed={spec.sense === s.id} onClick={() => set({ sense: s.id })}>
              {s.label}
            </button>
          ))}
          {spec.sense === 'value' && <input className="field" aria-label="Valor del objetivo" inputMode="decimal" placeholder="0" value={targetText} onChange={(e) => setTargetText(e.target.value)} />}
        </div>
        <label>
          Cambiando las celdas
          <span className="slv-with">
            <input className="field" aria-label="Celdas que cambian" placeholder="B2:C2" value={spec.vars} onChange={(e) => set({ vars: e.target.value })} />
            <button type="button" className="pill" title={`Usar ${selection}`} onClick={() => set({ vars: spec.vars.trim() ? `${spec.vars.trim()}; ${selection}` : selection })}>
              + selección
            </button>
          </span>
        </label>
      </div>
      <div className="slv-rules" aria-label="Restricciones">
        <span className="slv-head">Sujeto a las restricciones</span>
        {spec.constraints.map((c, i) => (
          <div key={i} className="slv-rule">
            <input className="field" aria-label={`Restricción ${i + 1}: celdas`} value={c.left} onChange={(e) => setRow(i, { left: e.target.value })} />
            <select className="field" aria-label={`Restricción ${i + 1}: tipo`} value={c.op} onChange={(e) => setRow(i, { op: e.target.value as ConstraintOp })}>
              {OPS.map((op) => (
                <option key={op} value={op}>
                  {OP_LABELS[op]}
                </option>
              ))}
            </select>
            {c.op === 'int' || c.op === 'bin' ? (
              <span className="slv-note">{c.op === 'int' ? 'números enteros' : '0 o 1'}</span>
            ) : (
              <input className="field" aria-label={`Restricción ${i + 1}: límite`} placeholder="número o celda" value={c.right} onChange={(e) => setRow(i, { right: e.target.value })} />
            )}
            <button type="button" className="slv-x" aria-label={`Quitar la restricción ${i + 1}`} onClick={() => set({ constraints: spec.constraints.filter((_, j) => j !== i) })}>
              ×
            </button>
          </div>
        ))}
        <button type="button" className="pill" style={{ alignSelf: 'flex-start' }} onClick={() => set({ constraints: [...spec.constraints, { left: selection, op: '<=', right: '' }] })}>
          + Agregar restricción
        </button>
      </div>
      <Toggle on={spec.nonNegative} onChange={(v) => set({ nonNegative: v })}>
        Las celdas que cambian no pueden ser negativas
      </Toggle>
      <div className="whatif-row">
        {busy ? (
          <>
            <button type="button" className="pill" onClick={stop}>
              Detener
            </button>
            <span className="slv-note" role="status">
              Resolviendo… {evals} recálculos
            </span>
          </>
        ) : (
          <button type="button" className="pill" onClick={run}>
            Resolver
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mc-problem">
          {error}
        </p>
      )}
      {outcome && <SolverReport outcome={outcome} sheet={sheet} values={values} restore={restore} />}
    </Card>
  );
}
