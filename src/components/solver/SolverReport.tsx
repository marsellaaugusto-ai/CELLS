import type { Sheet, Value } from '../../model/types';
import type { Built } from '../../solver/model';
import { OP_LABELS } from '../../solver/model';
import type { SolveResult } from '../../solver/problem';
import { conditionRows, type Verdict } from '../../solver/report';
import { labelOf, labelsOf } from '../../whatif/labels';
import { shown } from '../whatif/shared';

export interface Outcome {
  result: SolveResult;
  verdict: Verdict;
  built: Built;
  /** What the changing cells had before (raw text), to put it back. */
  before: string[];
  /** The book calculated with the answer: the value of each of built.outputs. */
  got: (number | null)[];
}

/** The answer: the message, the new values and the conditions with their margin. */
export function SolverReport({ outcome, sheet, values, restore }: { outcome: Outcome; sheet: Sheet; values: Record<string, Value>; restore(): void }) {
  const { result: r, verdict: v, built } = outcome;
  const objKey = built.outputs[0];
  const name = (k: string) => labelOf(sheet, values, k);
  const num = (k: string, x: number) => shown(sheet, k, x);
  const varNames = labelsOf(sheet, values, built.vars);
  const rows = v.write ? conditionRows(built.conditions, (k) => outcome.got[built.outputs.indexOf(k)] ?? null) : [];
  return (
    <div className="slv-out" role="status">
      <p>{v.text}</p>
      {v.write && (
        <>
          <table className="slv-table">
            <caption>
              {name(objKey)} ({objKey}) = <strong>{num(objKey, r.obj)}</strong>
            </caption>
            <thead>
              <tr>
                <th>Celda</th>
                <th>Antes</th>
                <th>Ahora</th>
              </tr>
            </thead>
            <tbody>
              {built.vars.map((k, i) => (
                <tr key={k}>
                  <td title={k}>{varNames[i]}</td>
                  <td>{outcome.before[i] || '—'}</td>
                  <td>{num(k, r.x[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 0 && (
            <table className="slv-table">
              <thead>
                <tr>
                  <th>Restricción</th>
                  <th>Valor</th>
                  <th>Margen</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c, i) => (
                  <tr key={i} className={c.binding ? 'slv-tight' : undefined}>
                    <td title={name(c.left)}>
                      {c.left} {OP_LABELS[c.op]} {c.right}
                    </td>
                    <td>{num(c.left, c.value)}</td>
                    <td>{c.binding ? 'al límite' : num(c.left, c.slack)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="slv-note">
            {r.evals} recálculos. Ctrl+Z o{' '}
            <button type="button" className="link-btn" onClick={restore}>
              volver a los valores de antes
            </button>
            .
          </p>
        </>
      )}
    </div>
  );
}

