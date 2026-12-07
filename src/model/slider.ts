// Sliders in cells, as in a geometry app: a cell's number moves between a minimum and a maximum,
// by hand or played, and everything that reads it follows. Three ways to play: back and forth,
// over and over from the minimum, or once up to the maximum (where it stops). This file is the
// arithmetic of it; the app plays it (components/useSliders.ts) without writing each step into
// the book: only the value where it stops is saved.

export type SliderMode = 'pingpong' | 'loop' | 'once';

export interface SliderSpec {
  min: number;
  max: number;
  /** 0: any value; otherwise the value snaps to min + k·step. */
  step: number;
  mode: SliderMode;
  /** Seconds for one pass from min to max. */
  seconds: number;
  /** Each step waits until the book's iterative calculation settles (simulators). */
  wait?: boolean;
}

export const SLIDER_MODES: { id: SliderMode; label: string; hint: string }[] = [
  { id: 'pingpong', label: 'Ida y vuelta', hint: 'Sube hasta el máximo, baja hasta el mínimo, y así sigue' },
  { id: 'loop', label: 'Repetir', hint: 'Sube hasta el máximo y vuelve a empezar desde el mínimo' },
  { id: 'once', label: 'Una vez', hint: 'Sube hasta el máximo y se detiene ahí' },
];

/** A slider for a cell holding `value`: from 0 to 10, or around the value when it's outside that. */
export function defaultSlider(value: number): SliderSpec {
  const inside = value >= 0 && value <= 10;
  const max = inside ? 10 : value > 0 ? niceUp(value * 2) : 0;
  const min = inside ? 0 : value > 0 ? 0 : -niceUp(-value * 2);
  const span = max - min || 1;
  return { min, max: max === min ? min + 1 : max, step: niceStep(span / 100), mode: 'once', seconds: 10 };
}

/** 1, 2 or 5 times a power of ten, at least x. */
function niceUp(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 5, 10].map((k) => k * p).find((v) => v >= x) ?? 10 * p;
}
function niceStep(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 5].map((k) => k * p).reverse().find((v) => v <= x) ?? p;
}

/** Where a value sits between min and max, from 0 to 1. */
export const positionOf = (spec: SliderSpec, value: number) => (spec.max === spec.min ? 0 : Math.min(1, Math.max(0, (value - spec.min) / (spec.max - spec.min))));

/** The value at a position, snapped to the step (and without floating-point dust: 0.1·3 is 0.3). */
export function valueAt(spec: SliderSpec, pos: number): number {
  let v = spec.min + Math.min(1, Math.max(0, pos)) * (spec.max - spec.min);
  if (spec.step > 0) v = spec.min + Math.round((v - spec.min) / spec.step) * spec.step;
  v = Math.min(Math.max(v, Math.min(spec.min, spec.max)), Math.max(spec.min, spec.max));
  return Number(v.toPrecision(12));
}

export interface PlayState {
  pos: number;
  dir: 1 | -1;
  /** Played once up to the maximum: it stops. */
  done: boolean;
}

/** Moves a playing slider on by `dt` seconds. */
export function advance(spec: SliderSpec, s: PlayState, dt: number): PlayState {
  const d = dt / Math.max(0.1, spec.seconds);
  let pos = s.pos + s.dir * d, dir = s.dir;
  if (spec.mode === 'once') return pos >= 1 ? { pos: 1, dir, done: true } : { pos, dir, done: false };
  if (spec.mode === 'loop') return { pos: pos >= 1 ? pos - Math.floor(pos) : pos, dir, done: false };
  // Back and forth: bounce off both ends.
  while (pos > 1 || pos < 0) {
    if (pos > 1) (pos = 2 - pos), (dir = -1);
    if (pos < 0) (pos = -pos), (dir = 1);
  }
  return { pos, dir, done: false };
}

/** Where a slider starts playing from: where its value is, or the minimum if it's at the end of a one-way play. */
export function startFrom(spec: SliderSpec, value: number): PlayState {
  const pos = positionOf(spec, value);
  return { pos: spec.mode !== 'pingpong' && pos >= 1 ? 0 : pos, dir: 1, done: false };
}

/** Is it a sensible slider? A message for what's wrong, or null. */
export function checkSlider(spec: SliderSpec): string | null {
  if (![spec.min, spec.max, spec.step, spec.seconds].every(Number.isFinite)) return 'Mínimo, máximo, paso y duración tienen que ser números.';
  if (spec.max <= spec.min) return 'El máximo tiene que ser mayor que el mínimo.';
  if (spec.step < 0) return 'El paso no puede ser negativo (0 = sin pasos).';
  if (spec.seconds <= 0) return 'La duración tiene que ser mayor que 0.';
  return null;
}
