// Units of measure: reading them ("kN·m", "m/s^2", "kg/(m s)", "°C"), multiplying and dividing
// them, telling whether two are the same physical quantity (their dimensions), and how much one
// is worth in the other (scale). Units are only metadata on cells: values are never changed
// behind the user's back; CONVERTIR converts on purpose.

/**
 * Exponents of the SI base quantities: length, mass, time, current, temperature, amount, light;
 * then money, plane angle and information (bits). The SI counts the angle as no dimension, and so
 * does sameDim (a radius times an angle is a length); it is kept apart to tell rad/s from Hz.
 */
export type Dim = [number, number, number, number, number, number, number, number, number, number];
const N_DIM = 10;
const ANGLE = 8;
const ZERO: Dim = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const QUANTITY = ['L', 'M', 'T', 'I', 'Θ', 'N', 'J', '$', '∠', 'bit'];

export interface Unit {
  dim: Dim;
  /** How many SI base units one of this is (1 km = 1000 m). */
  scale: number;
  /** Zero point, for temperatures (°C = K − 273.15); only for a unit alone, never in a product. */
  offset?: number;
  /** As written for the user: "kN·m", "m/s²". */
  label: string;
  /**
   * What it measures when the dimension alone doesn't say: a torque and an energy are both N·m,
   * a frequency and an activity both 1/s. Only for a unit alone (or N·m), lost in products.
   */
  kind?: string;
  /** A logarithmic unit: a level (dBm, dBA, pH) or a gain (dB). Levels don't add as numbers. */
  log?: 'level' | 'gain';
  /** Read from the column's header, not set on the cell: weaker evidence (see units/headers.ts). */
  fromHeader?: boolean;
}

type Base = { dim: Dim; scale: number; offset?: number; prefixes?: boolean; kind?: string; log?: 'level' | 'gain' };
const d = (...e: number[]): Dim => [...e, ...ZERO].slice(0, N_DIM) as Dim;
/** An angle to a power (and other exponents after it): angle(1, -1 time) is rad/s. */
const ang = (n: number, ...e: number[]): Dim => { const x = d(...e); x[ANGLE] = n; return x; };
const bits = (n: number): Dim => { const x = d(); x[9] = n; return x; };
const ENERGY = 'energía';

/** Units by symbol; `prefixes`: SI prefixes allowed (km, mN, MPa...). */
const BASE: Record<string, Base> = {
  // SI base and derived
  m: { dim: d(1), scale: 1, prefixes: true },
  g: { dim: d(0, 1), scale: 1e-3, prefixes: true },
  s: { dim: d(0, 0, 1), scale: 1, prefixes: true },
  A: { dim: d(0, 0, 0, 1), scale: 1, prefixes: true },
  K: { dim: d(0, 0, 0, 0, 1), scale: 1, prefixes: true },
  mol: { dim: d(0, 0, 0, 0, 0, 1), scale: 1, prefixes: true },
  cd: { dim: d(0, 0, 0, 0, 0, 0, 1), scale: 1 },
  N: { dim: d(1, 1, -2), scale: 1, prefixes: true },
  Pa: { dim: d(-1, 1, -2), scale: 1, prefixes: true },
  J: { dim: d(2, 1, -2), scale: 1, prefixes: true, kind: ENERGY },
  W: { dim: d(2, 1, -3), scale: 1, prefixes: true },
  Hz: { dim: d(0, 0, -1), scale: 1, prefixes: true, kind: 'frecuencia' },
  C: { dim: d(0, 0, 1, 1), scale: 1, prefixes: true },
  V: { dim: d(2, 1, -3, -1), scale: 1, prefixes: true },
  Ω: { dim: d(2, 1, -3, -2), scale: 1, prefixes: true },
  ohm: { dim: d(2, 1, -3, -2), scale: 1, prefixes: true },
  F: { dim: d(-2, -1, 4, 2), scale: 1, prefixes: true },
  T: { dim: d(0, 1, -2, -1), scale: 1, prefixes: true },
  Wb: { dim: d(2, 1, -2, -1), scale: 1, prefixes: true },
  H: { dim: d(2, 1, -2, -2), scale: 1, prefixes: true },
  L: { dim: d(3), scale: 1e-3, prefixes: true },
  l: { dim: d(3), scale: 1e-3, prefixes: true },
  t: { dim: d(0, 1), scale: 1000, prefixes: true },
  bar: { dim: d(-1, 1, -2), scale: 1e5, prefixes: true },
  eV: { dim: d(2, 1, -2), scale: 1.602176634e-19, prefixes: true, kind: ENERGY },
  S: { dim: d(-2, -1, 3, 2), scale: 1, prefixes: true },
  sr: { dim: ang(2), scale: 1 },
  lm: { dim: d(0, 0, 0, 0, 0, 0, 1), scale: 1, prefixes: true },
  lx: { dim: d(-2, 0, 0, 0, 0, 0, 1), scale: 1, prefixes: true },
  Bq: { dim: d(0, 0, -1), scale: 1, prefixes: true, kind: 'actividad radiactiva' },
  Gy: { dim: d(2, 0, -2), scale: 1, prefixes: true, kind: 'dosis absorbida' },
  Sv: { dim: d(2, 0, -2), scale: 1, prefixes: true, kind: 'dosis equivalente' },
  kat: { dim: d(0, 0, -1, 0, 0, 1), scale: 1, prefixes: true },
  // Chemistry and physics outside the SI
  M: { dim: d(-3, 0, 0, 0, 0, 1), scale: 1000, prefixes: true },
  Da: { dim: d(0, 1), scale: 1.66053906660e-27, prefixes: true },
  u: { dim: d(0, 1), scale: 1.66053906660e-27 },
  Å: { dim: d(1), scale: 1e-10 },
  au: { dim: d(1), scale: 149597870700 },
  ly: { dim: d(1), scale: 9.4607304725808e15 },
  pc: { dim: d(1), scale: 3.0856775814913673e16, prefixes: true },
  // CGS
  erg: { dim: d(2, 1, -2), scale: 1e-7, kind: ENERGY },
  dyn: { dim: d(1, 1, -2), scale: 1e-5 },
  P: { dim: d(-1, 1, -1), scale: 0.1, prefixes: true },
  St: { dim: d(2, 0, -1), scale: 1e-4, prefixes: true },
  G: { dim: d(0, 1, -2, -1), scale: 1e-4 },
  Torr: { dim: d(-1, 1, -2), scale: 101325 / 760 },
  // Time
  min: { dim: d(0, 0, 1), scale: 60 },
  h: { dim: d(0, 0, 1), scale: 3600 },
  día: { dim: d(0, 0, 1), scale: 86400 },
  dia: { dim: d(0, 0, 1), scale: 86400 },
  año: { dim: d(0, 0, 1), scale: 31557600 },
  semana: { dim: d(0, 0, 1), scale: 604800 },
  // Turns per minute: an angular speed (1 rpm = 2π/60 rad/s), so rpm + Hz is caught.
  rpm: { dim: ang(1, 0, 0, -1), scale: (2 * Math.PI) / 60 },
  // Angles (their own quantity, see Dim) and ratios (no dimension)
  rad: { dim: ang(1), scale: 1 },
  '°': { dim: ang(1), scale: Math.PI / 180 },
  deg: { dim: ang(1), scale: Math.PI / 180 },
  rev: { dim: ang(1), scale: 2 * Math.PI },
  vuelta: { dim: ang(1), scale: 2 * Math.PI },
  '%': { dim: d(), scale: 0.01 },
  '‰': { dim: d(), scale: 0.001 },
  ppm: { dim: d(), scale: 1e-6 },
  arcmin: { dim: ang(1), scale: Math.PI / 10800 },
  arcsec: { dim: ang(1), scale: Math.PI / 648000 },
  gon: { dim: ang(1), scale: Math.PI / 200 },
  // Logarithmic: no dimension, and they don't add like numbers (see Unit.log).
  dB: { dim: d(), scale: 1, kind: 'nivel en dB', log: 'gain' },
  dBm: { dim: d(), scale: 1, kind: 'nivel de potencia (dBm)', log: 'level' },
  dBW: { dim: d(), scale: 1, kind: 'nivel de potencia (dBW)', log: 'level' },
  dBA: { dim: d(), scale: 1, kind: 'nivel sonoro (dBA)', log: 'level' },
  dBV: { dim: d(), scale: 1, kind: 'nivel de tensión (dBV)', log: 'level' },
  pH: { dim: d(), scale: 1, kind: 'pH', log: 'level' },
  // Information: bits and bytes, with SI prefixes (kB = 1000 B) and binary ones (KiB = 1024 B).
  bit: { dim: bits(1), scale: 1, prefixes: true },
  B: { dim: bits(1), scale: 8, prefixes: true },
  bps: { dim: bits(1).map((x, i) => (i === 2 ? -1 : x)) as Dim, scale: 1, prefixes: true },
  // Temperatures
  '°C': { dim: d(0, 0, 0, 0, 1), scale: 1, offset: 273.15 },
  degC: { dim: d(0, 0, 0, 0, 1), scale: 1, offset: 273.15 },
  '°F': { dim: d(0, 0, 0, 0, 1), scale: 5 / 9, offset: 459.67 * (5 / 9) },
  '°R': { dim: d(0, 0, 0, 0, 1), scale: 5 / 9 },
  // Engineering and imperial
  kgf: { dim: d(1, 1, -2), scale: 9.80665 },
  tf: { dim: d(1, 1, -2), scale: 9806.65 },
  atm: { dim: d(-1, 1, -2), scale: 101325 },
  mmHg: { dim: d(-1, 1, -2), scale: 133.322387415 },
  psi: { dim: d(-1, 1, -2), scale: 6894.757293168 },
  cal: { dim: d(2, 1, -2), scale: 4.184, prefixes: true, kind: ENERGY },
  Wh: { dim: d(2, 1, -2), scale: 3600, prefixes: true, kind: ENERGY },
  CV: { dim: d(2, 1, -3), scale: 735.49875 },
  HP: { dim: d(2, 1, -3), scale: 745.69987158 },
  in: { dim: d(1), scale: 0.0254 },
  ft: { dim: d(1), scale: 0.3048 },
  yd: { dim: d(1), scale: 0.9144 },
  mi: { dim: d(1), scale: 1609.344 },
  lb: { dim: d(0, 1), scale: 0.45359237 },
  lbf: { dim: d(1, 1, -2), scale: 4.4482216152605 },
  ha: { dim: d(2), scale: 1e4 },
  nmi: { dim: d(1), scale: 1852 },
  mph: { dim: d(1, 0, -1), scale: 0.44704 },
  kn: { dim: d(1, 0, -1), scale: 1852 / 3600 },
  oz: { dim: d(0, 1), scale: 0.028349523125 },
  gal: { dim: d(3), scale: 3.785411784e-3 },
  BTU: { dim: d(2, 1, -2), scale: 1055.05585262, kind: ENERGY },
  kip: { dim: d(1, 1, -2), scale: 4448.2216152605 },
  ksi: { dim: d(-1, 1, -2), scale: 6894757.293168 },
  // Money: its own quantity, so $/h · h = $ and $ + kg is a mistake.
  $: { dim: d(0, 0, 0, 0, 0, 0, 0, 1), scale: 1 },
  USD: { dim: d(0, 0, 0, 0, 0, 0, 0, 1), scale: 1 },
  ARS: { dim: d(0, 0, 0, 0, 0, 0, 0, 1), scale: 1 },
  EUR: { dim: d(0, 0, 0, 0, 0, 0, 0, 1), scale: 1 },
};

const PREFIX: Record<string, number> = {
  Y: 1e24, Z: 1e21, E: 1e18, P: 1e15, T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, da: 10,
  d: 1e-1, c: 1e-2, m: 1e-3, µ: 1e-6, μ: 1e-6, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15,
};

const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const TO_SUP: Record<string, string> = Object.fromEntries(Object.entries(SUP).map(([k, v]) => [v, k]));

const BINARY: Record<string, number> = { Ki: 2 ** 10, Mi: 2 ** 20, Gi: 2 ** 30, Ti: 2 ** 40, Pi: 2 ** 50 };

/** One symbol, with or without a prefix: "kN" → N × 1000. */
function symbol(s: string): Base | null {
  if (BASE[s]) return BASE[s];
  const bin = /^(Ki|Mi|Gi|Ti|Pi)(B|bit)$/.exec(s);
  if (bin) return { dim: BASE[bin[2]].dim, scale: BASE[bin[2]].scale * BINARY[bin[1]] };
  for (const [p, f] of Object.entries(PREFIX)) {
    if (s.length > p.length && s.startsWith(p)) {
      const b = BASE[s.slice(p.length)];
      if (b?.prefixes) return { dim: b.dim, scale: b.scale * f, kind: b.kind };
    }
  }
  return null;
}

const mul = (a: Dim, b: Dim, k = 1): Dim => a.map((x, i) => x + k * b[i]) as Dim;
const pow = (a: Dim, n: number): Dim => a.map((x) => x * n) as Dim;
/** The same quantity, as the SI counts them: the angle doesn't count (r·θ is a length). */
export const sameDim = (a: Dim, b: Dim) => a.every((x, i) => i === ANGLE || Math.abs(x - b[i]) < 1e-9);
/** The same quantity counting the angle too: rad/s is not Hz. */
export const sameDimStrict = (a: Dim, b: Dim) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
/** No dimension (an angle counts as none, so the sine of 30° is fine). */
export const dimensionless = (u: Unit) => sameDim(u.dim, ZERO);
/** Two units that differ only in the angle, beyond a bare angle against a bare ratio: rad/s and Hz. */
export const angleOnly = (a: Unit, b: Unit) => sameDim(a.dim, b.dim) && !sameDimStrict(a.dim, b.dim) && !dimensionless(a);

/**
 * Reads a unit: symbols with prefixes, products (· * or a space), quotients (/), powers (^2, ²,
 * ^-1) and parentheses: "kN·m", "m/s^2", "kg/(m·s)", "N·m²", "1/s". Null when it isn't one.
 */
export function parseUnit(text: string): Unit | null {
  const src = text.trim().replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => `^${[...m].map((c) => SUP[c]).join('')}`);
  if (!src) return null;
  if (BASE[src]?.offset !== undefined) {
    const b = BASE[src];
    return { dim: b.dim, scale: b.scale, offset: b.offset, label: src };
  }
  let i = 0;
  // A unit alone keeps what it measures (kind) and whether it is logarithmic.
  let factors = 0, powered = false, lone = null as Base | null;
  const peek = () => src[i];
  // factor := (symbol | '(' expr ')' | '1') ('^' int)?
  const factor = (): { dim: Dim; scale: number } | null => {
    while (peek() === ' ') i++;
    let base: { dim: Dim; scale: number } | null;
    if (peek() === '(') {
      i++;
      base = expr();
      while (peek() === ' ') i++;
      if (peek() !== ')') return null;
      i++;
    } else if (peek() === '1') {
      i++;
      base = { dim: [...ZERO] as Dim, scale: 1 };
    } else {
      const m = /^(?:°C|°F|°R|°|‰|%|\$|[A-Za-zÅΩµμñ]+)/.exec(src.slice(i));
      if (!m) return null;
      i += m[0].length;
      const s = symbol(m[0]);
      if (!s || s.offset !== undefined) return null;
      base = { dim: s.dim, scale: s.scale };
      lone = s;
      factors++;
    }
    if (!base) return null;
    if (peek() === '^') {
      i++;
      const m = /^\(?(-?\d+(?:[.,]\d+)?)\)?/.exec(src.slice(i));
      if (!m) return null;
      i += m[0].length;
      powered = true;
      const n = Number(m[1].replace(',', '.'));
      base = { dim: pow(base.dim, n), scale: base.scale ** n };
    }
    return base;
  };
  const expr = (): { dim: Dim; scale: number } | null => {
    let acc = factor();
    if (!acc) return null;
    for (;;) {
      const save = i;
      while (peek() === ' ') i++;
      const op = peek();
      if (op === '/' || op === '·' || op === '*' || op === '.' || op === '×') i++;
      else if (save !== i && op && op !== ')') {
        // A space between two symbols multiplies: "kg m".
      } else {
        i = save;
        return acc;
      }
      const f = factor();
      if (!f) return null;
      acc = op === '/' ? { dim: mul(acc.dim, f.dim, -1), scale: acc.scale / f.scale } : { dim: mul(acc.dim, f.dim), scale: acc.scale * f.scale };
    }
  };
  const u = expr();
  while (peek() === ' ') i++;
  if (!u || i !== src.length) return null;
  const label = tidyLabel(text.trim());
  const one = factors === 1 && !powered ? lone : null;
  // N·m (kN·m, kgf·m, lbf·ft…) is how a moment is written; an energy is written in J, Wh, cal.
  const kind = one?.kind ?? (sameDimStrict(u.dim, d(2, 1, -2)) && /N|gf|tf|lbf|kip/.test(label) ? 'momento' : undefined);
  return { ...u, label, ...(kind ? { kind } : {}), ...(one?.log ? { log: one.log } : {}) };
}

/** The unit as shown: "kN*m" → "kN·m", "m/s^2" → "m/s²". */
export function tidyLabel(s: string): string {
  return s
    .replace(/\s*\*\s*/g, '·')
    .replace(/\^\(?(-?\d+)\)?/g, (_, n: string) => [...n].map((c) => TO_SUP[c] ?? c).join(''));
}

/** Product and quotient of two units, labelled as written: kN · m = kN·m; m / s = m/s. */
/** A unit worked out from one read in a header is as weak as that one. */
const weak = (...us: Unit[]) => (us.some((u) => u.fromHeader) ? { fromHeader: true } : {});

export function times(a: Unit, b: Unit): Unit {
  return { dim: mul(a.dim, b.dim), scale: a.scale * b.scale, label: joinLabel(a.label, '·', b.label), ...weak(a, b) };
}
export function over(a: Unit, b: Unit): Unit {
  return { dim: mul(a.dim, b.dim, -1), scale: a.scale / b.scale, label: dimensionless(b) && b.scale === 1 ? a.label : joinLabel(a.label, '/', b.label), ...weak(a, b) };
}
export function power(a: Unit, n: number): Unit {
  const sup = [...String(n)].map((c) => TO_SUP[c] ?? c).join('');
  const label = /[·/]/.test(a.label) ? `(${a.label})${sup}` : `${a.label}${sup}`;
  return { dim: pow(a.dim, n), scale: a.scale ** n, label: n === 1 ? a.label : label, ...weak(a) };
}
function joinLabel(a: string, op: '·' | '/', b: string): string {
  if (!a || a === '1') return op === '/' ? `1/${wrap(b)}` : b;
  if (!b || b === '1') return a;
  if (op === '/' && a === b) return '';
  return `${a}${op}${op === '/' ? wrap(b) : b}`;
}
const wrap = (s: string) => (/[·/]/.test(s) ? `(${s})` : s);

/** A dimensionless, scale-1 unit: what a plain number has. */
export const ONE: Unit = { dim: [...ZERO] as Dim, scale: 1, label: '' };

/** The quantity, as text: "L·M·T⁻²" (for the help of a mismatch). */
export function describeDim(dim: Dim): string {
  const parts = dim.flatMap((e, i) => (e ? [`${QUANTITY[i]}${e === 1 ? '' : tidyLabel(`^${e}`)}`] : []));
  return parts.length ? parts.join('·') : 'sin dimensión';
}

/** What a dimension measures, in words, for the common ones (a torque and an energy share one). */
const NAMES: [string, Dim][] = [
  ['longitud', d(1)], ['área', d(2)], ['volumen', d(3)], ['masa', d(0, 1)], ['tiempo', d(0, 0, 1)],
  ['fuerza', d(1, 1, -2)], ['momento o energía', d(2, 1, -2)], ['presión o tensión', d(-1, 1, -2)],
  ['potencia', d(2, 1, -3)], ['velocidad', d(1, 0, -1)], ['aceleración', d(1, 0, -2)], ['frecuencia', d(0, 0, -1)],
  ['densidad', d(-3, 1)], ['carga por longitud', d(0, 1, -2)], ['peso específico', d(-2, 1, -2)],
  ['corriente', d(0, 0, 0, 1)], ['carga eléctrica', d(0, 0, 1, 1)], ['tensión eléctrica', d(2, 1, -3, -1)],
  ['temperatura', d(0, 0, 0, 0, 1)], ['cantidad de sustancia', d(0, 0, 0, 0, 0, 1)], ['dinero', d(0, 0, 0, 0, 0, 0, 0, 1)],
  ['momento de inercia de sección', d(4)],
  ['ángulo', ang(1)], ['velocidad angular', ang(1, 0, 0, -1)], ['aceleración angular', ang(1, 0, 0, -2)], ['ángulo sólido', ang(2)],
  ['información', bits(1)], ['velocidad de transferencia', bits(1).map((x, i) => (i === 2 ? -1 : x)) as Dim],
];
export function quantityName(dim: Dim): string | null {
  return NAMES.find(([, x]) => sameDimStrict(x, dim))?.[0] ?? NAMES.find(([, x]) => sameDim(x, dim))?.[0] ?? null;
}

/** Converts a value between two units of the same quantity; null when they aren't. */
export function convert(x: number, from: Unit, to: Unit): number | null {
  if (!sameDim(from.dim, to.dim)) return null;
  const si = x * from.scale + (from.offset ?? 0);
  // Between an angular unit and a cyclic one (rpm or rad/s to Hz), a cycle is a turn: 2π rad.
  const turns = angleOnly(from, to) ? (2 * Math.PI) ** (from.dim[ANGLE] - to.dim[ANGLE]) : 1;
  return (si / turns - (to.offset ?? 0)) / to.scale;
}

// Symbols that in plain text usually mean something else ("5 M" are millions, "3 u" units):
// they are units only when chosen in Formato → unidad, never read from what is typed.
const AMBIGUOUS = new Set(['u', 'M', 'P', 'G', 'S', 'St', 'kn', 'au', 'pc', 'ly', 'Da', 'B', 'rev']);
// Units without dimension that still say something when typed after a number.
const TYPED_RATIOS = new Set(['°', '‰', 'ppm', 'rad', 'arcmin', 'arcsec', 'gon', 'sr', 'dB', 'dBm', 'dBW', 'dBA', 'dBV', 'vuelta']);

/** Reads "12 kN", "2,5 m/s²", "-3e-2 kg" into number and unit; null if it isn't that. */
export function valueWithUnit(text: string): { value: number; unit: Unit } | null {
  const m = /^\s*([-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][-+]?\d+)?)\s*(\S.*?)\s*$/.exec(text);
  if (!m) return null;
  const unit = parseUnit(m[2]);
  if (!unit || AMBIGUOUS.has(m[2]) || (dimensionless(unit) && !TYPED_RATIOS.has(unit.label))) return null;
  if (unit.label === '%') return null; // 12 % is a percentage, as always
  return { value: Number(m[1].replace(',', '.')), unit };
}

/** Named SI units by quantity, to read a compound result: kN·m/cm³ is a pressure, so MPa. */
const NAMED: [string, Dim][] = [
  ['N', d(1, 1, -2)], ['Pa', d(-1, 1, -2)], ['J', d(2, 1, -2)], ['W', d(2, 1, -3)], ['m', d(1)], ['m²', d(2)], ['m³', d(3)],
  ['kg', d(0, 1)], ['s', d(0, 0, 1)], ['m/s', d(1, 0, -1)], ['m/s²', d(1, 0, -2)], ['kg/m³', d(-3, 1)], ['N/m', d(0, 1, -2)],
  ['Hz', d(0, 0, -1)], ['V', d(2, 1, -3, -1)], ['Ω', d(2, 1, -3, -2)], ['C', d(0, 0, 1, 1)], ['Pa·s', d(-1, 1, -1)],
];
const PICK: [string, number][] = [['G', 1e9], ['M', 1e6], ['k', 1e3], ['', 1], ['m', 1e-3], ['µ', 1e-6]];

/**
 * A value in a compound unit read in the SI unit of its quantity, with the prefix that leaves a
 * number between 1 and 1000: 0.05 kN·m/cm³ → "50 MPa". Null when there's nothing simpler to say.
 */
export function plainer(x: number, u: Unit): string | null {
  const named = NAMED.find(([, dim]) => sameDim(dim, u.dim));
  if (!named || u.offset !== undefined) return null;
  const si = x * u.scale;
  const [sym] = named;
  // Prefixes only on simple symbols (not on m², kg, m/s...).
  const prefixable = ['N', 'Pa', 'J', 'W', 'Hz', 'V', 'Ω', 'C'].includes(sym);
  const [p, f] = prefixable && si !== 0 ? PICK.find(([, f]) => Math.abs(si) / f >= 1) ?? PICK[PICK.length - 1] : ['', 1];
  const label = `${p}${sym}`;
  if (label === u.label) return null;
  const n = si / f;
  return `${Number.isInteger(n) ? n : +n.toPrecision(5)} ${label}`.replace('.', ',');
}
