import { parseLiteral } from '../engine/evaluate';
import { FormulaRunner } from './formula';
import { isMatrix } from './formula';
import type { PValue } from './types';
import { exactDisplay, exactValueText } from '../engine/exact';
import { complexLabel, parseComplex } from '../engine/complex';

// The values the editor tries a program with: what is written in each input node's «prueba»
// field, read like a cell (7, 2,5, 1+2i, VERDADERO) or as a formula ({1;2;3}, =PI()/4).

type Fns = ConstructorParameters<typeof FormulaRunner>[0];

export function sampleValue(text: string, runner: FormulaRunner): PValue {
  const t = text.trim();
  if (t.startsWith('=') || t.startsWith('{')) return runner.prepare(t.replace(/^=/, ''), []).run(new Map());
  return parseLiteral(text);
}

export function sampleValues(texts: string[], functions: Fns): PValue[] {
  const runner = new FormulaRunner(functions);
  return texts.map((t) => sampleValue(t, runner));
}

const num = new Intl.NumberFormat('es-AR', { maximumSignificantDigits: 8 });

/** A value in a few characters, for a port or a node. */
export function shortValue(v: PValue | undefined, max = 18): string {
  if (v === undefined) return '';
  if (isMatrix(v)) {
    const rows = v.length, cols = v[0]?.length ?? 0;
    if (rows * cols <= 4) return `{${v.map((r) => r.map((x) => shortValue(x, 8)).join('; ')).join(' | ')}}`;
    return `${rows}×${cols}: ${shortValue(v[0]?.[0], 8)}, ${shortValue(v[1]?.[0] ?? v[0]?.[1], 8)} …`;
  }
  if (v === null) return 'vacío';
  if (typeof v === 'object') return v.error;
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
  const exact = exactDisplay() ? exactValueText(v) : null;
  // A complex number (a text such as "0.2626953125+0.474609375i"): both parts, with a decimal comma.
  const z = !exact && typeof v === 'string' ? parseComplex(v) : null;
  const s = exact ? exact : z && z.im !== 0 ? complexLabel(z, 6) : typeof v === 'number' ? (Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-6) ? v.toExponential(4).replace('.', ',') : num.format(v)) : v;
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
