// What-if analysis (Explorar): one setup per book — the data that may change and the results to
// watch, on one sheet — shared by Escenarios, Tornado and Monte Carlo. Saved in the book.

/** A named set of values for the data that change (raw text, as typed in the cells). */
export interface Scenario {
  name: string;
  values: Record<string, string>;
}

/** How an uncertain datum is drawn in Monte Carlo. */
export type Dist =
  | { kind: 'uniform'; min: number; max: number }
  | { kind: 'triangular'; min: number; mode: number; max: number }
  | { kind: 'normal'; mean: number; sd: number };

export interface SimSettings {
  /** Data with a distribution; the others keep their value. */
  dists: Record<string, Dist>;
  runs: number;
  /** "The probability that the result is below…" (0 for a NPV). */
  threshold: number;
  /** Which result is simulated (one of the outputs). */
  output?: string;
  /** Plain random draws, or a Latin hypercube (every stratum of each datum used once). */
  sampling?: 'random' | 'lhs';
}

export interface WhatIf {
  sheetId: string;
  /** A1 keys of the data that change (cells with values, not formulas). */
  inputs: string[];
  /** A1 keys of the results to watch (formulas). */
  outputs: string[];
  scenarios?: Scenario[];
  sim?: SimSettings;
}

export const DEFAULT_RUNS = 1000;
export const MAX_RUNS = 20000;
