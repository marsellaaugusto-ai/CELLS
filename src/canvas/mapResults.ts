// The results of a map layer, ready to be written in the sheet beside its data: where each
// point lands (or, in reverse, its (u, v)), in the cells right after the data.

import { parseKey, toKey } from '../model/address';
import { complexValue } from '../engine/complex';
import type { Ready } from './layers';

export interface CellWrite {
  key: string;
  raw: string;
}

const num = (v: number) => String(+v.toPrecision(12));

/**
 * One result per point: a+bi in the next column for complex numbers; for pairs, two numbers in
 * the next two columns (data in columns) or the next two rows (data in rows).
 */
export function mapResults(r: Extract<Ready, { kind: 'map' }>): CellWrite[] {
  const out: CellWrite[] = [];
  if (!r.points.length) return out;
  // The far edge of the data: the results go just after it.
  const keys = r.points.flatMap((p) => [p.kx, p.ky]).map(parseKey);
  const lastCol = Math.max(...keys.map((k) => k.c)), lastRow = Math.max(...keys.map((k) => k.r));
  for (const p of r.points) {
    const res = r.layer.inverse ? p.src : p.img;
    const a = parseKey(p.kx), b = parseKey(p.ky);
    if (p.complex) {
      out.push({ key: toKey(a.r, lastCol + 1), raw: res ? String(complexValue({ re: res[0], im: res[1] })) : '' });
    } else if (a.r === b.r) {
      out.push({ key: toKey(a.r, lastCol + 1), raw: res ? num(res[0]) : '' }, { key: toKey(a.r, lastCol + 2), raw: res ? num(res[1]) : '' });
    } else {
      out.push({ key: toKey(lastRow + 1, a.c), raw: res ? num(res[0]) : '' }, { key: toKey(lastRow + 2, a.c), raw: res ? num(res[1]) : '' });
    }
  }
  return out;
}
