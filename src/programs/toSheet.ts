// Gráfico → A la hoja: the paths drawn (the sample's and the ones compared) as columns of the
// sheet. When an output of the program gives that history, each column is a formula
// (=COLLATZ.3Z(B1; "historial")) under its starting value: it stays live, and changing the
// starting value in the sheet runs it again. Otherwise the values are written as they are.

import { complexLabel } from '../engine/complex';
import type { Trajectory } from './trajectory';
import type { Program } from './types';
import { analyze } from './structure';

/** The output fed by a frame's history of a state, if any. */
export function historyOutput(program: Program, frame: string, state: string): string | null {
  const w = program.wires.find((x) => x.from.node === frame && x.from.port === `hist:${state}`);
  const out = w && program.nodes.find((n) => n.id === w.to.node && n.kind === 'output');
  return out && out.kind === 'output' ? out.name : null;
}

/** A string the sheet reads back as the same value: numbers as they are, the rest as text. */
const cellText = (start: string) => (/^-?\d+([.,]\d+)?$/.test(start.trim()) ? start.trim() : `'${start.trim()}`);

export interface TrajectoryColumns {
  /** Rows to paste from the anchor cell: the header with the starting values, then the paths. */
  rows: string[][];
  /** Formulas that stay live (true) or values written once (false). */
  live: boolean;
}

/**
 * The columns for the paths: one per starting value. `at` is where the table goes (row, column),
 * so the formulas can point at their header cell.
 */
export function trajectoryColumns(program: Program, frame: string, state: string, starts: string[], paths: (Trajectory | null)[], at: { r: number; c: number }, colName: (c: number) => string): TrajectoryColumns {
  const out = historyOutput(program, frame, state);
  // Live only when the program has one input (the starting value) and an output with the history.
  const live = !!out && analyze(program).inputs.length === 1;
  const header = starts.map(cellText);
  if (live) {
    const first = analyze(program).outputs[0]?.name === out;
    return {
      live,
      rows: [header, starts.map((_, i) => `=${program.name}(${colName(at.c + i)}${at.r + 1}${first ? '' : `; "${out}"`})`)],
    };
  }
  const n = Math.max(0, ...paths.map((p) => p?.points.length ?? 0));
  const rows = [header];
  for (let k = 0; k < n; k++) rows.push(paths.map((p) => (p && k < p.points.length ? (p.texts?.[k] ?? (p.points[k].im === 0 ? String(p.points[k].re) : complexLabel(p.points[k], 12))) : '')));
  return { live, rows };
}
