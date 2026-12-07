// The largest and smallest of a list of any length. Math.max(...xs) passes every value as an
// argument and fails ("Maximum call stack size exceeded") past about a hundred thousand.

export function maxOf(xs: readonly number[], start = -Infinity): number {
  let m = start;
  for (const x of xs) if (x > m) m = x;
  return m;
}

export function minOf(xs: readonly number[], start = Infinity): number {
  let m = start;
  for (const x of xs) if (x < m) m = x;
  return m;
}
