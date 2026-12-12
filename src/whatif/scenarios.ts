// Escenarios: named sets of values for the data that change, compared side by side.
import type { Value, Workbook } from '../model/types';
import type { Scenario, WhatIf } from './model';
import { resultsWith } from './recalc';

export interface ScenarioRow {
  name: string;
  /** The value of each datum in this scenario (raw text). */
  inputs: string[];
  /** Each result with them. */
  outputs: Value[];
}

/** The current values of the data that change. */
export function currentValues(wb: Workbook, setup: WhatIf): Record<string, string> {
  const sheet = wb.sheets.find((s) => s.id === setup.sheetId);
  return Object.fromEntries(setup.inputs.map((k) => [k, sheet?.cells[k]?.raw ?? '']));
}

/** "Actual" first, then each scenario. A scenario missing a datum keeps its current value. */
export function compareScenarios(wb: Workbook, setup: WhatIf): ScenarioRow[] {
  const now = currentValues(wb, setup);
  const rows: ScenarioRow[] = [{ name: 'Actual', inputs: setup.inputs.map((k) => now[k]), outputs: resultsWith(wb, setup.sheetId, {}, setup.outputs) }];
  for (const sc of setup.scenarios ?? []) {
    const values = { ...now, ...pick(sc, setup.inputs) };
    rows.push({ name: sc.name, inputs: setup.inputs.map((k) => values[k]), outputs: resultsWith(wb, setup.sheetId, values, setup.outputs) });
  }
  return rows;
}

const pick = (sc: Scenario, keys: string[]) => Object.fromEntries(keys.filter((k) => k in sc.values).map((k) => [k, sc.values[k]]));

/** A name not used yet: "Escenario 3". */
export function nextName(list: Scenario[] = []): string {
  for (let n = list.length + 1; ; n++) if (!list.some((s) => s.name === `Escenario ${n}`)) return `Escenario ${n}`;
}
