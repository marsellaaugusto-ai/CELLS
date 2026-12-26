// Escritura de números. Por defecto, como en la Argentina: coma decimal y medio espacio
// irrompible (U+202F) para los miles, solo desde cinco cifras (8 327 sí, 8327 no hace falta).
// El espacio es irrompible para que un número nunca se parta en dos renglones.

export type SeparadorMiles = 'fino' | 'punto' | 'coma' | 'nada';

export interface FormatoNumero {
  decimal: ',' | '.';
  miles: SeparadorMiles;
}

export const FORMATO_AR: FormatoNumero = { decimal: ',', miles: 'fino' };

const SEP: Record<SeparadorMiles, string> = { fino: '\u202f', punto: '.', coma: ',', nada: '' };

/** Escribe un número con el formato pedido. Un texto se deja como está, salvo el separador decimal. */
export function escribirNumero(x: number | string, f: FormatoNumero = FORMATO_AR, decimales?: number): string {
  let s: string;
  if (typeof x === 'string') {
    s = x;
  } else if (!Number.isFinite(x)) {
    return Number.isNaN(x) ? '—' : x > 0 ? '∞' : '−∞';
  } else if (decimales === undefined && x !== 0 && (Math.abs(x) < 1e-4 || Math.abs(x) >= 1e15)) {
    // muy chico o muy grande: mantisa con 4 cifras · 10 con exponente (4,441·10⁻¹⁶), nunca «e-16»
    const k = Math.floor(Math.log10(Math.abs(x)));
    const m = Number((x / 10 ** k).toPrecision(4));
    const sup = String(k).replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]);
    return `${escribirNumero(m, f)}·10${sup}`;
  } else {
    s = decimales === undefined ? String(x) : x.toFixed(decimales);
  }
  const neg = s.startsWith('-') || s.startsWith('−');
  if (neg) s = s.slice(1);
  const [ent, dec] = s.split('.');
  const sep = SEP[f.miles];
  const minimo = f.miles === 'fino' ? 5 : 4;
  let e = ent;
  if (sep && /^\d+$/.test(ent) && ent.length >= minimo) {
    e = ent.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  }
  // con medio espacio también se agrupan los decimales largos de a tres (6,022 140 76)
  let d = dec;
  if (d !== undefined && f.miles === 'fino' && /^\d+$/.test(d) && d.length >= 5) d = d.replace(/(\d{3})(?=\d)/g, `$1${sep}`);
  return (neg ? '−' : '') + e + (d !== undefined ? f.decimal + d : '');
}
