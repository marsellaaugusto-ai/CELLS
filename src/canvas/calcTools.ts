// The canvas's tools (calculus, and linear algebra in linalgTools.ts), described as data: what
// each one draws from, its parameters and their sliders. The editor beside the canvas and the new
// layers are built from this table.

import { RULES } from './calculus';
import { LINALG_TOOLS, type LinalgKind } from './linalgTools';

export type CalcKind = 'derivInt' | 'secant' | 'riemann' | 'taylor' | 'slope' | 'polarArea' | LinalgKind;

export interface ParamSpec {
  key: string;
  label: string;
  /** Its starting value: a number, an expression ("2*pi") or a cell (B3). */
  def: string;
  /** A slider for it: on a logarithmic scale (h from 3 to 0,001), whole numbers (n). */
  slider?: { min: number; max: number; log?: boolean; int?: boolean };
  /** A choice instead of a number (the rule of a Riemann sum). */
  options?: { id: string; label: string }[];
  /** A range of the sheet instead of a number (a matrix, a vector, the data points). */
  range?: boolean;
  title?: string;
}

export interface CalcTool {
  /** The expression's label and the variables it may use (none for the linear algebra tools). */
  exprLabel?: string;
  expr?: string;
  vars?: string[];
  params: ParamSpec[];
  /** The parameter that ▶ sweeps, and which way: h shrinks to 0, n grows. */
  sweep?: { key: string; from: number; to: number; label: string };
}

export const CALC_TOOLS: Record<CalcKind, CalcTool> = {
  derivInt: {
    exprLabel: 'f(x) =',
    expr: 'x sen(x)',
    vars: ['x'],
    params: [
      { key: 'a', label: '∫ desde a', def: '0', slider: { min: -5, max: 5 }, title: 'Donde empieza la primitiva F(x) = ∫ₐˣ f' },
      { key: 'x0', label: 'x₀', def: '2', slider: { min: -5, max: 5 }, title: 'El punto donde se miden f, f′ y el área' },
    ],
    sweep: { key: 'x0', from: -5, to: 5, label: 'Recorrer x₀' },
  },
  secant: {
    exprLabel: 'y =',
    expr: 'sen(x) + x/2',
    vars: ['x'],
    params: [
      { key: 'x0', label: 'x₀', def: '1', slider: { min: -5, max: 5 }, title: 'Dónde se toma la tangente' },
      { key: 'h', label: 'h', def: '1', slider: { min: 0.001, max: 3, log: true }, title: 'La distancia al segundo punto de la secante' },
    ],
    sweep: { key: 'h', from: 3, to: 0.001, label: 'Achicar h hasta casi 0' },
  },
  riemann: {
    exprLabel: 'y =',
    expr: '1 + sen(x)',
    vars: ['x'],
    params: [
      { key: 'a', label: 'desde', def: '0', slider: { min: -5, max: 5 } },
      { key: 'b', label: 'hasta', def: '3', slider: { min: -5, max: 10 } },
      { key: 'n', label: 'n', def: '6', slider: { min: 1, max: 200, int: true, log: true }, title: 'Cuántos rectángulos (o trapecios)' },
      { key: 'rule', label: 'altura', def: 'mid', options: RULES },
    ],
    sweep: { key: 'n', from: 1, to: 100, label: 'Más rectángulos' },
  },
  taylor: {
    exprLabel: 'f(x) =',
    expr: 'sen(x)',
    vars: ['x'],
    params: [
      { key: 'a', label: 'centro a', def: '0', slider: { min: -5, max: 5 } },
      { key: 'n', label: 'grado n', def: '3', slider: { min: 0, max: 20, int: true } },
    ],
    sweep: { key: 'n', from: 0, to: 15, label: 'Subir el grado' },
  },
  slope: {
    exprLabel: 'dy/dx =',
    expr: 'x - y',
    vars: ['x', 'y'],
    params: [
      { key: 'x0', label: 'x₀', def: '-2', slider: { min: -5, max: 5 } },
      { key: 'y0', label: 'y₀', def: '1', slider: { min: -5, max: 5 } },
      { key: 'h', label: 'paso h', def: '0.5', slider: { min: 0.01, max: 2, log: true } },
      { key: 'xf', label: 'hasta x', def: '3', slider: { min: -5, max: 10 } },
    ],
    sweep: { key: 'h', from: 2, to: 0.01, label: 'Achicar el paso h' },
  },
  polarArea: {
    exprLabel: 'r =',
    expr: '1 + cos(θ)',
    vars: ['t'],
    params: [
      { key: 'a', label: 'θ desde', def: '0' },
      { key: 'b', label: 'θ hasta', def: 'pi/2', slider: { min: 0, max: 6.2832 } },
      { key: 'n', label: 'sectores', def: '8', slider: { min: 1, max: 200, int: true, log: true } },
    ],
    sweep: { key: 'n', from: 1, to: 100, label: 'Más sectores' },
  },
  ...LINALG_TOOLS,
};

export const isCalc = (kind: string): kind is CalcKind => kind in CALC_TOOLS;

/** A slider's position (0…1) for a value, and back. */
export function sliderPos(s: NonNullable<ParamSpec['slider']>, v: number): number {
  const c = Math.min(s.max, Math.max(s.min, v));
  return s.log && s.min > 0 ? Math.log(c / s.min) / Math.log(s.max / s.min) : (c - s.min) / (s.max - s.min);
}

export function sliderValue(s: NonNullable<ParamSpec['slider']>, pos: number): number {
  const v = s.log && s.min > 0 ? s.min * (s.max / s.min) ** pos : s.min + (s.max - s.min) * pos;
  if (s.int) return Math.round(v);
  // Tidy numbers: three significant digits.
  return +v.toPrecision(3);
}

/** A parameter that is just a cell (B3, $C$2): moving its slider writes that cell. */
export const paramCell = (src: string | undefined) => (src && /^\s*\$?[A-Za-z]{1,3}\$?\d+\s*$/.test(src) ? src.replace(/[\s$]/g, '').toUpperCase() : null);
