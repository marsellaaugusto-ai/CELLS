// Tornado: how much one result moves when each datum goes down and up by the same share
// (10 % by default), one at a time; the bars are sorted from the datum that moves it most.
import type { Workbook } from '../model/types';
import { asNumber, resultsWith } from './recalc';

export interface TornadoBar {
  key: string;
  /** The datum's value now, and the two tried. */
  value: number;
  low: number;
  high: number;
  /** The result with the low and the high value. */
  atLow: number | null;
  atHigh: number | null;
  /** How far apart the two results are. */
  swing: number;
}

export interface TornadoResult {
  base: number | null;
  bars: TornadoBar[];
  /** Data left out: not a number, or 0 (a share of 0 doesn't move it). */
  skipped: string[];
}

export function tornado(wb: Workbook, sheetId: string, inputs: string[], output: string, share = 0.1): TornadoResult {
  const sheet = wb.sheets.find((s) => s.id === sheetId);
  const base = asNumber(resultsWith(wb, sheetId, {}, [output])[0]);
  const bars: TornadoBar[] = [];
  const skipped: string[] = [];
  for (const key of inputs) {
    const value = Number((sheet?.cells[key]?.raw ?? '').replace(',', '.'));
    if (!Number.isFinite(value) || value === 0 || sheet?.cells[key]?.raw.trim() === '') {
      skipped.push(key);
      continue;
    }
    const low = value * (1 - share), high = value * (1 + share);
    const atLow = asNumber(resultsWith(wb, sheetId, { [key]: low }, [output])[0]);
    const atHigh = asNumber(resultsWith(wb, sheetId, { [key]: high }, [output])[0]);
    const swing = atLow === null || atHigh === null ? 0 : Math.abs(atHigh - atLow);
    bars.push({ key, value, low, high, atLow, atHigh, swing });
  }
  // Equal swings (up to rounding) keep the order the data were given in.
  const tie = 1e-9 * Math.max(1, ...bars.map((b) => b.swing));
  bars.sort((a, b) => (Math.abs(b.swing - a.swing) <= tie ? 0 : b.swing - a.swing));
  return { base, bars, skipped };
}
