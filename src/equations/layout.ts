// Row layout and arrow routes for FormulaDAG, ported from wigglystuff's Python
// (_formula_rows and _order_and_route in formula_dag.py / _dag_layout.py, MIT).

const WP = '!wdag_wp';

/** Each formula's row (0 = top): one below the deepest formula it uses. */
export function formulaRows(names: string[], edges: [string, string][]): Record<string, number> {
  const parents: Record<string, string[]> = Object.fromEntries(names.map((n) => [n, []]));
  for (const [src, dst] of edges) parents[dst].push(src);
  const rows: Record<string, number> = {};
  const rowOf = (n: string): number => {
    if (rows[n] === undefined) rows[n] = 1 + Math.max(-1, ...parents[n].map(rowOf));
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

/**
 * Orders the formulas within each row to reduce arrow crossings, and splits arrows that skip
 * rows with waypoints, so they run through empty lanes instead of over a formula.
 */
export function orderAndRoute(order: string[], rows: Record<string, number>, edges: [string, string][], sweeps = 8, bruteCap = 6) {
  const maxRow = Math.max(0, ...Object.values(rows));
  const layers: string[][] = Array.from({ length: maxRow + 1 }, () => []);
  for (const n of order) layers[rows[n]].push(n);

  const segChildren = new Map<string, string[]>();
  const add = (a: string, b: string) => segChildren.set(a, [...(segChildren.get(a) ?? []), b]);
  const routes: string[][] = [];
  let dummies = 0;
  for (const [u, v] of edges) {
    let prev = u;
    const chain = [u];
    for (let c = rows[u] + 1; c < rows[v]; c++) {
      const d = `${WP}${dummies++}`;
      layers[c].push(d);
      add(prev, d);
      prev = d;
      chain.push(d);
    }
    add(prev, v);
    chain.push(v);
    routes.push(chain);
  }

  const crossings = (upper: string[], lower: string[]) => {
    const pos = new Map(lower.map((n, i) => [n, i]));
    const seg: [number, number][] = [];
    upper.forEach((n, i) => (segChildren.get(n) ?? []).forEach((c) => pos.has(c) && seg.push([i, pos.get(c)!])));
    let x = 0;
    for (let a = 0; a < seg.length; a++) for (let b = a + 1; b < seg.length; b++) if ((seg[a][0] - seg[b][0]) * (seg[a][1] - seg[b][1]) < 0) x++;
    return x;
  };
  const best = (layer: string[], score: (p: string[]) => number) => {
    let top = layer, topScore = score(layer);
    for (const p of permutations(layer)) {
      const s = score(p);
      if (s < topScore) [top, topScore] = [p, s];
    }
    return top;
  };
  for (let i = 0; i < sweeps; i++) {
    for (let c = 1; c <= maxRow; c++) if (layers[c].length <= bruteCap) layers[c] = best(layers[c], (p) => crossings(layers[c - 1], p));
    for (let c = maxRow - 1; c >= 0; c--) if (layers[c].length <= bruteCap) layers[c] = best(layers[c], (p) => crossings(p, layers[c + 1]));
  }
  return { layers: layers.filter((l) => l.length), routes };
}
