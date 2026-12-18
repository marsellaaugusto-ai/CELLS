/*! Row layout of the equation diagram, adapted from wigglystuff's FormulaDAG.
 * MIT License
 *
 * Copyright (c) 2022 Vincent D. Warmerdam
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
// Row layout and arrow routes of the equation diagram (Dag.crossings, the order of the rows).
// The row assignment and the waypoints follow wigglystuff's Python (_formula_rows and
// _order_and_route in formula_dag.py / _dag_layout.py, MIT: the notice above, also in
// LICENSE-wigglystuff); the ordering within rows searches harder, to leave as few arrow
// crossings as possible. The diagram on the page is drawn by motor-esquemas, our own engine.

const WP = '!wdag_wp';

/**
 * Each formula's row (0 = top): one below the deepest formula it uses. Formulas in a loop (a
 * plate, a flow solved by iterating) have no deepest one: the arrow that closes the loop is left
 * out of the count.
 */
export function formulaRows(names: string[], edges: [string, string][]): Record<string, number> {
  const parents: Record<string, string[]> = Object.fromEntries(names.map((n) => [n, []]));
  for (const [src, dst] of edges) parents[dst]?.push(src);
  const rows: Record<string, number> = {};
  const visiting = new Set<string>();
  const rowOf = (n: string): number => {
    if (rows[n] !== undefined) return rows[n];
    if (visiting.has(n) || !parents[n]) return -1;
    visiting.add(n);
    rows[n] = 1 + Math.max(-1, ...parents[n].map(rowOf));
    visiting.delete(n);
    return rows[n];
  };
  names.forEach(rowOf);
  return rows;
}

function* permutations<T>(items: T[]): Generator<T[]> {
  if (items.length <= 1) {
    yield items.slice();
    return;
  }
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const p of permutations(rest)) yield [items[i], ...p];
  }
}

/** A small seeded random generator, so the same workbook always gets the same drawing. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface LayoutOptions {
  /**
   * Where each arrow lands inside its target formula, from -0.5 (left edge) to 0.5 (right edge),
   * keyed "src>dst": a formula that uses a before b takes a's arrow further left.
   */
  ports?: Record<string, number>;
  /** How many shuffled starting orders to try besides the given one. */
  restarts?: number;
}

/**
 * Orders the formulas within each row to leave as few arrow crossings as possible, and splits
 * arrows that skip rows with waypoints, so they run through empty lanes instead of over a formula.
 *
 * The search: from several starting orders (the given one, mirrored, and shuffled ones), sweep the
 * rows down and up placing each one against its neighbor (every order for short rows, the average
 * position of the neighbors for long ones), then swap neighbors while that removes crossings with
 * the rows above and below. The order with the fewest crossings in total wins.
 */
export function orderAndRoute(order: string[], rows: Record<string, number>, edges: [string, string][], opts: LayoutOptions = {}) {
  const { ports = {}, restarts = 16 } = opts;
  const sweeps = 6, bruteCap = 6;
  const maxRow = Math.max(0, ...Object.values(rows));
  const start: string[][] = Array.from({ length: maxRow + 1 }, () => []);
  for (const n of order) start[rows[n]].push(n);

  // Arrows that skip rows become chains of segments through waypoints, one row at a time.
  const down = new Map<string, { to: string; port: number }[]>();
  const up = new Map<string, string[]>();
  const link = (a: string, b: string, port: number) => {
    down.set(a, [...(down.get(a) ?? []), { to: b, port }]);
    up.set(b, [...(up.get(b) ?? []), a]);
  };
  const routes: string[][] = [];
  let dummies = 0;
  for (const [u, v] of edges) {
    let prev = u;
    const chain = [u];
    for (let c = rows[u] + 1; c < rows[v]; c++) {
      const d = `${WP}${dummies++}`;
      start[c].push(d);
      link(prev, d, 0);
      prev = d;
      chain.push(d);
    }
    link(prev, v, ports[`${u}>${v}`] ?? 0);
    chain.push(v);
    routes.push(chain);
  }

  // Crossings between two neighboring rows: two segments cross when their ends swap sides.
  const crossings = (upper: string[], lower: string[]) => {
    const pos = new Map(lower.map((n, i) => [n, i]));
    const seg: [number, number][] = [];
    upper.forEach((n, i) => (down.get(n) ?? []).forEach((s) => pos.has(s.to) && seg.push([i, pos.get(s.to)! + s.port])));
    let x = 0;
    for (let a = 0; a < seg.length; a++) for (let b = a + 1; b < seg.length; b++) if ((seg[a][0] - seg[b][0]) * (seg[a][1] - seg[b][1]) < 0) x++;
    return x;
  };
  const total = (ls: string[][]) => ls.slice(1).reduce((sum, l, c) => sum + crossings(ls[c], l), 0);
  const around = (ls: string[][], c: number, layer = ls[c]) => (c > 0 ? crossings(ls[c - 1], layer) : 0) + (c < maxRow ? crossings(layer, ls[c + 1]) : 0);

  const place = (ls: string[][], c: number, against: string[], above: boolean) => {
    const layer = ls[c];
    if (layer.length < 2) return;
    if (layer.length <= bruteCap) {
      let top = layer, topScore = above ? crossings(against, layer) : crossings(layer, against);
      for (const p of permutations(layer)) {
        if (topScore === 0) break;
        const s = above ? crossings(against, p) : crossings(p, against);
        if (s < topScore) [top, topScore] = [p, s];
      }
      ls[c] = top;
      return;
    }
    // Long rows: each node goes to the average position of what it connects to in the other row.
    const pos = new Map(against.map((n, i) => [n, i]));
    const near = (n: string) => (above ? up.get(n) ?? [] : (down.get(n) ?? []).map((s) => s.to)).filter((m) => pos.has(m)).map((m) => pos.get(m)!);
    const key = new Map(layer.map((n, i) => {
      const ps = near(n);
      return [n, ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : i];
    }));
    ls[c] = layer.slice().sort((a, b) => key.get(a)! - key.get(b)!);
  };
  const transpose = (ls: string[][]) => {
    for (let better = true, rounds = 0; better && rounds < 20; rounds++) {
      better = false;
      for (let c = 0; c <= maxRow; c++) {
        for (let i = 0; i + 1 < ls[c].length; i++) {
          const swapped = ls[c].slice();
          [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
          if (around(ls, c, swapped) < around(ls, c)) {
            ls[c] = swapped;
            better = true;
          }
        }
      }
    }
  };

  const rnd = random(order.length * 7919 + edges.length);
  const shuffled = (l: string[]) => {
    const a = l.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const starts = [start, start.map((l) => l.slice().reverse()), ...Array.from({ length: restarts }, () => start.map(shuffled))];

  let best = start, bestScore = total(start);
  for (const s of starts) {
    if (bestScore === 0) break;
    const ls = s.map((l) => l.slice());
    for (let i = 0; i < sweeps; i++) {
      for (let c = 1; c <= maxRow; c++) place(ls, c, ls[c - 1], true);
      for (let c = maxRow - 1; c >= 0; c--) place(ls, c, ls[c + 1], false);
    }
    transpose(ls);
    const score = total(ls);
    if (score < bestScore) [best, bestScore] = [ls, score];
  }
  return { layers: best.filter((l) => l.length), routes, crossings: bestScore };
}
