// Numbers as the equation diagram writes them: a decimal comma and thousands with a dot, like
// the sheet (es-AR), so 83 never reads "83.000" (eighty-three thousand) and 4845.5 reads
// "4.845,5". Trailing zeros are dropped; very small and very large values go in powers of ten.

const formats = new Map<number, Intl.NumberFormat>();
const fmt = (digits: number) => {
  let f = formats.get(digits);
  if (!f) formats.set(digits, (f = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: digits })));
  return f;
};

/** A value with at most `digits` decimals, written the way the sheet writes numbers. */
export function diagramNumber(value: number, digits: number): string {
  if (!Number.isFinite(value)) return String(value);
  const d = Math.max(0, Math.min(10, Math.round(digits)));
  // Structural sheets hold values like 8.3e-10 m⁴, which fixed decimals would turn into 0.
  if (value !== 0 && (Math.abs(value) < 1e-3 || Math.abs(value) >= 1e7)) return value.toExponential(Math.min(Math.max(d, 1), 3)).replace('.', ',');
  const out = fmt(d).format(Math.abs(value) < 10 ** -(d + 1) ? 0 : value);
  return out === '-0' ? '0' : out;
}
