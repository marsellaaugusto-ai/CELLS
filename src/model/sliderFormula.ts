import { translateFormula } from '../engine/translate';
import { SLIDER_MODES, type SliderMode, type SliderSpec } from './slider';
import type { Cell } from './types';

// A slider written as a formula: =DESLIZADOR(valor; mín; máx; [paso]; [modo]; [segundos]).
// The formula is the slider: its first argument is the value, so moving the handle rewrites that
// argument and the rest of the formula keeps the range. Only literal numbers make a slider; with
// a reference or a calculation in an argument the cell is an ordinary formula (it still shows
// its value). A slider set from the menu or the Datos panel lives in `cell.slider` instead.

export interface SliderFormula {
  value: number;
  spec: SliderSpec;
}

export const SLIDER_DEFAULTS = { step: 0, mode: 'once' as SliderMode, seconds: 10 };

const MODE_WORDS: Record<string, SliderMode> = {
  'ida y vuelta': 'pingpong',
  idayvuelta: 'pingpong',
  pingpong: 'pingpong',
  repetir: 'loop',
  loop: 'loop',
  'una vez': 'once',
  unavez: 'once',
  once: 'once',
};

const fold = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** The mode a word names («ida y vuelta», «repetir», «una vez», or 1, 2, 3), or null. */
export function modeFromWord(v: string | number): SliderMode | null {
  if (typeof v === 'number') return v === 1 ? 'pingpong' : v === 2 ? 'loop' : v === 3 ? 'once' : null;
  return MODE_WORDS[fold(v)] ?? null;
}

/** The arguments of a top-level SLIDER(...) call, already in the engine's form, or null. */
function sliderArgs(raw: string): string[] | null {
  if (!/^=\s*(DESLIZADOR|SLIDER)\s*\(/i.test(raw)) return null;
  let src: string;
  try {
    src = translateFormula(raw.slice(1)).trim();
  } catch {
    return null;
  }
  const m = /^SLIDER\s*\(([\s\S]*)\)$/i.exec(src);
  if (!m) return null;
  const args: string[] = [];
  let cur = '', quoted = false, depth = 0;
  for (const ch of m[1]) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && ch === '(') depth++;
    if (!quoted && ch === ')') depth--;
    if (depth < 0) return null;
    if (!quoted && depth === 0 && ch === ',') {
      args.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  args.push(cur.trim());
  return args;
}

const num = (s: string | undefined): number | null => (s !== undefined && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : null);

/** Reads =DESLIZADOR(…) when all its arguments are literal and its range is valid. */
export function parseSliderFormula(raw: string): SliderFormula | null {
  const a = sliderArgs(raw);
  if (!a || a.length < 3 || a.length > 6) return null;
  const [value, min, max] = [num(a[0]), num(a[1]), num(a[2])];
  if (value === null || min === null || max === null || !(min < max)) return null;
  const given = (i: number) => a[i] !== undefined && a[i] !== '';
  const step = given(3) ? num(a[3]) : SLIDER_DEFAULTS.step;
  if (step === null || step < 0) return null;
  let mode: SliderMode | null = SLIDER_DEFAULTS.mode;
  if (given(4)) {
    const s = a[4];
    mode = s.startsWith('"') && s.endsWith('"') ? modeFromWord(s.slice(1, -1)) : num(s) !== null ? modeFromWord(num(s)!) : null;
  }
  if (!mode) return null;
  const seconds = given(5) ? num(a[5]) : SLIDER_DEFAULTS.seconds;
  if (seconds === null || seconds <= 0) return null;
  return { value, spec: { min, max, step, mode, seconds } };
}

/** A number the Spanish way: 0,5 (and no floating-point dust). */
const es = (n: number) => String(Number(n.toPrecision(12))).replace('.', ',');

/** The formula for a slider, leaving out the trailing arguments that keep their default. */
export function sliderFormula(value: number, spec: SliderSpec): string {
  const label = SLIDER_MODES.find((m) => m.id === spec.mode)?.label.toLowerCase() ?? 'una vez';
  const args = [es(value), es(spec.min), es(spec.max), es(spec.step), `"${label}"`, es(spec.seconds)];
  let n = 6;
  if (spec.seconds === SLIDER_DEFAULTS.seconds) {
    n = 5;
    if (spec.mode === SLIDER_DEFAULTS.mode) {
      n = 4;
      if (spec.step === SLIDER_DEFAULTS.step) n = 3;
    }
  }
  return `=DESLIZADOR(${args.slice(0, n).join('; ')})`;
}

/** The slider of a cell: its =DESLIZADOR(…) formula, or the one set from the menu. */
export function cellSlider(cell: Cell | undefined): SliderSpec | undefined {
  if (!cell) return undefined;
  if (cell.raw.startsWith('=')) {
    const f = parseSliderFormula(cell.raw);
    if (f) return f.spec;
  }
  return cell.slider;
}

/** The number a slider cell holds now: the formula's first argument, or the cell's number. */
export function sliderValueOf(raw: string, parseLiteral: (raw: string) => unknown): number {
  const f = raw.startsWith('=') ? parseSliderFormula(raw) : null;
  if (f) return f.value;
  const v = parseLiteral(raw);
  return typeof v === 'number' ? v : 0;
}

/** The cell's text with the slider moved to `value`: the formula's first argument, or the number. */
export function withSliderValue(raw: string, value: number): string {
  const f = raw.startsWith('=') ? parseSliderFormula(raw) : null;
  return f ? sliderFormula(value, f.spec) : String(value);
}

// Excel has no sliders: a slider cell goes to Excel as its number, with a note that keeps the
// range (its first line is the formula), and comes back as a slider when the file is opened here.
const NOTE_FORMULA = 'Deslizador de Cells (escrito como fórmula). Abrí el archivo en Cells para moverlo.';
const NOTE_MENU = 'Deslizador de Cells. Abrí el archivo en Cells para moverlo.';

/** The note for a slider cell going to Excel, or null if the cell has no slider. */
export function sliderNote(cell: Cell, value: number): string | null {
  const f = cell.raw.startsWith('=') ? parseSliderFormula(cell.raw) : null;
  const spec = f?.spec ?? cell.slider;
  if (!spec) return null;
  return [sliderFormula(value, spec), f ? NOTE_FORMULA : NOTE_MENU, cell.note].filter(Boolean).join('\n');
}

/** Back from a note written by sliderNote, with the number Excel has now in the cell. */
export function fromSliderNote(note: string, value: unknown): { raw: string; slider?: SliderSpec; note?: string } | null {
  const [first, second, ...rest] = note.split('\n');
  if (second !== NOTE_FORMULA && second !== NOTE_MENU) return null;
  const f = parseSliderFormula(first ?? '');
  if (!f) return null;
  const v = typeof value === 'number' ? value : f.value;
  const left = rest.join('\n');
  const extra = left ? { note: left } : {};
  return second === NOTE_FORMULA ? { raw: sliderFormula(v, f.spec), ...extra } : { raw: String(v), slider: f.spec, ...extra };
}
