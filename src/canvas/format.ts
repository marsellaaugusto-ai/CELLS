// Numbers as the canvas writes them: five significant digits with a decimal comma, and powers
// of ten for the very large and the very small.

const num = new Intl.NumberFormat('es-AR', { maximumSignificantDigits: 5 });

export const show = (v: number) => (Math.abs(v) < 1e-10 ? '0' : Math.abs(v) >= 1e7 || Math.abs(v) < 1e-4 ? v.toExponential(3).replace('.', ',') : num.format(v));
