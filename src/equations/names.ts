import { parseKey, toKey } from '../model/address';
import type { Sheet, Value, Workbook } from '../model/types';
import { isError } from '../model/types';

// What to call each cell in an equation. In order: the name the person wrote in the variable
// dictionary for that cell, then the one for its whole column, then a name read from the
// nearest header (above in its column, or to its left in its row), then the cell address.

export interface VarDef {
  /** Short symbol as typed: "b", "J_alma", "K_zt", "alfa". */
  symbol: string;
  /** What it is: "Ancho del alma (m)". */
  label?: string;
}

export interface CellName {
  symbol: string; // LaTeX
  label: string;
  /** Where the name came from, so the panel can say it and offer to correct it. */
  source: 'cell' | 'column' | 'header' | 'address' | 'matrix';
}

export const cellVarId = (sheetId: string, key: string) => `${sheetId}!${key}`;
export const colVarId = (sheetId: string, key: string) => `${sheetId}!col:${key.replace(/\d+$/, '')}`;
/** A whole row ("sheetId!row:5"), for formulas copied across a row. */
export const rowVarId = (sheetId: string, row: number) => `${sheetId}!row:${row + 1}`;
/** A block of cells ("sheetId!blk:B2:F10"), for a field such as the temperatures of a wall. */
export const blockVarId = (sheetId: string, range: string) => `${sheetId}!blk:${range}`;

/** What a dictionary entry names, in words, and a cell to go to for it. */
export function describeVarId(id: string): { sheetId: string; where: string; goKey: string } {
  const [sheetId, what] = [id.slice(0, id.indexOf('!')), id.slice(id.indexOf('!') + 1)];
  if (what.startsWith('col:')) return { sheetId, where: `columna ${what.slice(4)}`, goKey: `${what.slice(4)}1` };
  if (what.startsWith('row:')) return { sheetId, where: `fila ${what.slice(4)}`, goKey: `A${what.slice(4)}` };
  if (what.startsWith('blk:')) return { sheetId, where: `bloque ${what.slice(4)}`, goKey: what.slice(4).split(':')[0] };
  return { sheetId, where: what, goKey: what };
}

const GREEK: Record<string, string> = {
  alfa: 'alpha', alpha: 'alpha', beta: 'beta', gamma: 'gamma', delta: 'delta', epsilon: 'varepsilon', eta: 'eta', theta: 'theta',
  lambda: 'lambda', mu: 'mu', nu: 'nu', pi: 'pi', rho: 'rho', sigma: 'sigma', tau: 'tau', phi: 'varphi', fi: 'varphi', psi: 'psi', omega: 'omega',
  Delta: 'Delta', Sigma: 'Sigma', Omega: 'Omega', Phi: 'Phi',
};
const UNICODE_GREEK: Record<string, string> = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'varepsilon', θ: 'theta', λ: 'lambda', μ: 'mu', π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau', φ: 'varphi', ω: 'omega', Σ: 'Sigma', Δ: 'Delta' };

const escapeTex = (s: string) => s.replace(/[\\{}$&#%^~]/g, (c) => `\\${c === '\\' ? 'backslash' : c}`);

function base(word: string) {
  if (UNICODE_GREEK[word]) return `\\${UNICODE_GREEK[word]}`;
  if (GREEK[word] ?? GREEK[word.toLowerCase()]) return `\\${GREEK[word] ?? GREEK[word.toLowerCase()]}`;
  return escapeTex(word);
}

/** "J_alma" → J_{alma}, "Kzt" → K_{zt}, "bm" → b_{m}, "alfa" → \alpha, "x'" → x'. */
export function symbolToTex(symbol: string): string {
  const s = symbol.trim();
  const sub = /^([^_\s]+)_\{?([^}]+)\}?$/.exec(s);
  if (sub) return `${base(sub[1])}_{${escapeTex(sub[2])}}`;
  const word = /^([A-Za-zα-ωΑ-Ω])([A-Za-z0-9]{1,3})?('*)$/.exec(s);
  if (word && !GREEK[s] && !GREEK[s.toLowerCase()]) return `${base(word[1])}${word[2] ? `_{${escapeTex(word[2])}}` : ''}${word[3]}`;
  // A Greek name (alfa → α) or a single letter is math; a word (Total, Precio) is upright text.
  const greek = GREEK[s] ?? GREEK[s.toLowerCase()] ?? UNICODE_GREEK[s];
  return greek || s.length === 1 ? base(s) : `\\mathrm{${escapeTex(s)}}`;
}

/** A symbol read from a header: "J=b*h3/12(m4)" → J, "b (m)" → b, "Altura del alma h" → h, "Kz" → Kz. */
export function symbolFromHeader(text: string): string | null {
  // Subscript digits are a subscript: x₀ → x_0, T₁ → T_1.
  const t = text.trim().replace(/([A-Za-zα-ωΣΔ])([₀-₉]+)/g, (_m, l: string, d: string) => `${l}_${[...d].map((c) => c.charCodeAt(0) - 0x2080).join('')}`);
  const eq = /^([A-Za-zα-ωΣΔ][\w'´]{0,5})\s*=/.exec(t);
  if (eq) return eq[1];
  // A function and its variable: "f'(x), con símbolos" → f', "g(t)" → g.
  const fn = /^([A-Za-zα-ωΣΔ][\w]{0,2}'*)\([a-zθ]\)/.exec(t);
  if (fn) return fn[1];
  const bare = t.replace(/\([^)]*\)/g, ' ').replace(/[:.]+$/, '').trim();
  if (/^[A-Za-zα-ωΣΔ][\w'´]{0,2}$/.test(bare)) return bare; // b, bm, Kzt; longer words are descriptions
  const words = bare.split(/\s+/);
  const last = words[words.length - 1];
  // «Altura del alma h» names h; «∫ de a a x₀» doesn't: after a preposition the letter is what it is measured to or from.
  const before = words[words.length - 2] ?? '';
  const STOP = /^(de|del|la|el|en|y|a|al|por|con|las|los|hasta|desde|entre|para|sobre)$/i;
  if (words.length > 1 && /^[A-Za-zα-ωΣΔ][\w']{0,2}$/.test(last) && !STOP.test(last) && !STOP.test(before)) return last;
  return null;
}

const isText = (v: Value | undefined): v is string => typeof v === 'string' && v.trim() !== '' && !isError(v as Value);

// Units a header row may hold on its own (ton/m2, N/m², kN·m, m/seg, °C): words of two or more
// letters, or units joined by / · *, with powers. A single letter (m, s, J, V) is left out: in a
// header it is far more often a symbol than a unit.
const UNIT_WORD = '(?:t|ton|tf|kg|kgf|g|N|kN|MN|daN|Pa|kPa|MPa|GPa|m|cm|mm|km|s|seg|min|h|K|°C|ºC|W|kW|J|kJ|rad|l|L)';
const UNIT_RE = new RegExp(`^\\(?\\s*${UNIT_WORD}[0-9²³]*(?:\\s*[/·*.]\\s*${UNIT_WORD}[0-9²³]*)*\\s*\\)?$`);

/** A header that is only a unit («ton/m2», «(kN·m)»): it names no variable, the one above does. */
export function isUnitHeader(text: string): boolean {
  const t = text.trim();
  if (!UNIT_RE.test(t)) return false;
  const bare = t.replace(/[()\s]/g, '');
  return bare.length > 1 && (/[/·*.²³0-9]/.test(bare) || /^(ton|tf|kg|kgf|kN|MN|daN|Pa|kPa|MPa|GPa|cm|mm|km|seg|min|°C|ºC|kW|kJ|rad)$/.test(bare));
}

/**
 * Text that is math, not a header: a function typed for DERIVADA or a canvas ("x sen(x)",
 * "e^(-x^2)", "A1*x"). A header that names its own formula ("J=b*h3/12") still counts.
 */
export const isMathText = (t: string) => !/^[A-Za-zα-ωΣΔ][\w'´]{0,5}\s*=/.test(t.trim()) && /[A-Za-z]\(|\^|\*/.test(t);

/** The header text nearest to a cell: up its column, else (unless `upOnly`) left along its row. */
export function headerFor(sheet: Sheet, values: Record<string, Value>, key: string, upOnly = false): string | null {
  const { r, c } = parseKey(key);
  for (let rr = r - 1; rr >= Math.max(0, r - 40); rr--) {
    const v = values[toKey(rr, c)];
    if (isText(v) && (isMathText(v) || isUnitHeader(v))) continue;
    if (isText(v)) {
      // Two stacked header rows ("ANCHO DEL ALMA" over "b (m)") read best together.
      const above = rr > 0 ? values[toKey(rr - 1, c)] : undefined;
      return isText(above) && !isText(values[toKey(rr + 1, c)]) && above.length > v.length ? `${above} · ${v}` : v;
    }
    if (typeof v === 'number' || sheet.cells[toKey(rr, c)]?.raw.startsWith('=')) continue;
  }
  if (upOnly) return null;
  for (let cc = c - 1; cc >= Math.max(0, c - 8); cc--) {
    const v = values[toKey(r, cc)];
    if (isText(v)) return v;
  }
  return null;
}

/**
 * The name of an entry of a matrix that has a name (K, k_1): K_{3,3}, or k^{(1)}_{3,3} when the
 * matrix's name already has a number below, as textbooks write the matrix of element 1. Null
 * when the cell is in no named matrix. The smallest named matrix around the cell wins.
 */
export function matrixEntryName(wb: Workbook, sheet: Sheet, key: string): { symbol: string; label: string } | null {
  const { r, c } = parseKey(key);
  let best: { symbol: string; label: string; size: number } | null = null;
  const prefix = `${sheet.id}!blk:`;
  for (const [id, def] of Object.entries(wb.vars ?? {})) {
    if (!id.startsWith(prefix) || !def?.symbol) continue;
    const [a, b] = id.slice(prefix.length).split(':');
    if (!a || !b) continue;
    const p = parseKey(a), q = parseKey(b);
    if (r < p.r || r > q.r || c < p.c || c > q.c) continue;
    const size = (q.r - p.r + 1) * (q.c - p.c + 1);
    if (best && best.size <= size) continue;
    const i = r - p.r + 1, j = c - p.c + 1;
    const idx = q.c === p.c ? `${i}` : q.r === p.r ? `${j}` : `${i},${j}`;
    const sub = /^([^_\s]+)_\{?([^}]+)\}?$/.exec(def.symbol.trim());
    const symbol = sub
      ? /^\d+$/.test(sub[2])
        ? `${symbolToTex(sub[1])}^{(${sub[2]})}_{${idx}}`
        : `\\left(${symbolToTex(def.symbol)}\\right)_{${idx}}`
      : `${symbolToTex(def.symbol)}_{${idx}}`;
    best = { symbol, label: `${def.label ?? def.symbol} · entrada (${idx})`, size };
  }
  return best && { symbol: best.symbol, label: best.label };
}

/** How a cell is called in an equation. */
export function nameOf(wb: Workbook, sheet: Sheet, values: Record<string, Value>, key: string): CellName {
  const own = wb.vars?.[cellVarId(sheet.id, key)];
  if (own?.symbol) return { symbol: symbolToTex(own.symbol), label: own.label || own.symbol, source: 'cell' };
  const entry = matrixEntryName(wb, sheet, key);
  if (entry) return { ...entry, source: 'matrix' };
  const col = wb.vars?.[colVarId(sheet.id, key)];
  if (col?.symbol) return { symbol: symbolToTex(col.symbol), label: col.label || col.symbol, source: 'column' };
  const header = headerFor(sheet, values, key);
  const fromHeader = header ? symbolFromHeader(header.split(' · ').pop()!) ?? symbolFromHeader(header) : null;
  if (header && fromHeader) return { symbol: symbolToTex(fromHeader), label: header, source: 'header' };
  return { symbol: `\\mathrm{${key}}`, label: header ?? `Celda ${key}`, source: 'address' };
}

const GREEK_CHAR: Record<string, string> = Object.fromEntries(Object.entries(UNICODE_GREEK).map(([ch, name]) => [name, ch]));

/** A symbol in plain text for the panel: \mathrm{I4} → I4, K_{zt} → K_zt, \alpha → α. */
export function texToPlain(tex: string): string {
  return tex
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\([a-zA-Z]+)/g, (_m, name: string) => GREEK_CHAR[name] ?? name)
    .replace(/[{}]/g, '');
}
