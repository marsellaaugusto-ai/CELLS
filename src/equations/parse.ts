import { translateFormula } from '../engine/translate';

// A small reader for spreadsheet formulas that keeps their structure (the calculation engine
// only gives values). Used to draw formulas as equations and to audit a workbook.
// Input is the formula after translateFormula: English function names and ',' separators.

export type Node =
  | { t: 'num'; v: number; src: string }
  | { t: 'str'; v: string }
  | { t: 'bool'; v: boolean }
  | { t: 'ref'; sheet?: string; key: string; absCol: boolean; absRow: boolean }
  | { t: 'range'; sheet?: string; from: string; to: string; /** Which parts carry a $ (fixed when copied). */ abs?: { fromCol: boolean; fromRow: boolean; toCol: boolean; toRow: boolean } }
  | { t: 'ext'; text: string } // a reference to another file: [1]Hoja!A1
  | { t: 'name'; name: string } // a named range
  | { t: 'fn'; f: string; args: Node[] }
  | { t: 'op'; o: string; a: Node; b: Node }
  | { t: 'neg'; a: Node }
  | { t: 'pct'; a: Node }
  | { t: 'par'; a: Node }
  | { t: 'err'; v: string };

type Tok = { k: 'num' | 'str' | 'ref' | 'fn' | 'id' | 'op' | '(' | ')' | ',' | 'ext' | 'err'; v: string; sheet?: string };

const CELL = String.raw`\$?[A-Z]{1,3}\$?\d+`;
const SHEET = String.raw`(?:'(?:[^']|'')+'|[A-Za-z_À-ɏ][\w.À-ɏ]*)!`;
const RE = {
  space: /^\s+/,
  num: /^(\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/,
  str: /^"(?:[^"]|"")*"/,
  ext: new RegExp(String.raw`^\[\d+\]` + `(?:${SHEET.slice(0, -1)})?!?` + `(?:${CELL}(?::${CELL})?)?`),
  ref: new RegExp(`^(${SHEET})?(${CELL})(?::(${CELL}))?`),
  cols: new RegExp(String.raw`^(${SHEET})?(\$?[A-Z]{1,3}):(\$?[A-Z]{1,3})(?![\d(])`),
  err: /^#(?:DIV\/0!|N\/A|NAME\?|NULL!|NUM!|REF!|VALUE!)/,
  ident: /^[A-Za-z_À-ɏ][\w.À-ɏ]*/,
  op: /^(<>|<=|>=|[-+*/^&=<>%])/,
};

const sheetName = (s?: string) => (s ? s.slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'") : undefined);

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let s = src;
  while (s.length) {
    let m: RegExpExecArray | null;
    if ((m = RE.space.exec(s))) { s = s.slice(m[0].length); continue; }
    if ((m = RE.str.exec(s))) out.push({ k: 'str', v: m[0].slice(1, -1).replace(/""/g, '"') });
    else if ((m = RE.ext.exec(s))) out.push({ k: 'ext', v: m[0] });
    else if ((m = RE.err.exec(s))) out.push({ k: 'err', v: m[0] });
    else if ((m = RE.cols.exec(s))) out.push({ k: 'ref', v: `${m[2]}1:${m[3]}1048576`, sheet: sheetName(m[1]) });
    else if ((m = RE.ref.exec(s))) out.push({ k: 'ref', v: m[3] ? `${m[2]}:${m[3]}` : m[2], sheet: sheetName(m[1]) });
    else if ((m = RE.num.exec(s))) out.push({ k: 'num', v: m[0] });
    else if ((m = RE.ident.exec(s))) {
      const after = s.slice(m[0].length).trimStart();
      out.push({ k: after.startsWith('(') ? 'fn' : 'id', v: m[0] });
    } else if ((m = RE.op.exec(s))) out.push({ k: 'op', v: m[0] });
    else if ('(),'.includes(s[0])) out.push({ k: s[0] as '(' | ')' | ',', v: s[0] }), (m = [s[0]] as unknown as RegExpExecArray);
    else throw new Error(`No entiendo «${s.slice(0, 12)}»`);
    s = s.slice(m[0].length);
  }
  return out;
}

const PREC: Record<string, number> = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };

function refNode(text: string, sheet?: string): Node {
  const [a, b] = text.split(':');
  if (b) {
    const fixed = (k: string) => ({ col: k.startsWith('$'), row: /\$\d/.test(k) });
    const fa = fixed(a), fb = fixed(b);
    const abs = { fromCol: fa.col, fromRow: fa.row, toCol: fb.col, toRow: fb.row };
    return { t: 'range', sheet, from: a.replace(/\$/g, ''), to: b.replace(/\$/g, ''), ...(Object.values(abs).some(Boolean) ? { abs } : {}) };
  }
  const m = /^(\$?)([A-Z]+)(\$?)(\d+)$/.exec(a)!;
  return { t: 'ref', sheet, key: m[2] + m[4], absCol: !!m[1], absRow: !!m[3] };
}

/** Parses a cell's formula ("=A1*2", Spanish or English) into a tree. Throws on what it can't read. */
export function parseFormula(raw: string): Node {
  const toks = tokenize(translateFormula(raw.replace(/^=/, '')));
  let i = 0;
  const peek = () => toks[i];
  const take = () => toks[i++];
  const expect = (k: Tok['k']) => {
    if (peek()?.k !== k) throw new Error(`Falta «${k}»`);
    return take();
  };
  function primary(): Node {
    const t = take();
    if (!t) throw new Error('La fórmula termina antes de tiempo');
    if (t.k === 'op' && (t.v === '-' || t.v === '+')) {
      const a = expr(6);
      return t.v === '-' ? { t: 'neg', a } : a;
    }
    if (t.k === 'num') return { t: 'num', v: Number(t.v), src: t.v };
    if (t.k === 'str') return { t: 'str', v: t.v };
    if (t.k === 'err') return { t: 'err', v: t.v };
    if (t.k === 'ext') return { t: 'ext', text: t.v };
    if (t.k === 'ref') return refNode(t.v, t.sheet);
    if (t.k === 'id') {
      const u = t.v.toUpperCase();
      return u === 'TRUE' || u === 'FALSE' ? { t: 'bool', v: u === 'TRUE' } : { t: 'name', name: t.v };
    }
    if (t.k === 'fn') {
      expect('(');
      const args: Node[] = [];
      if (peek()?.k !== ')') {
        for (;;) {
          args.push(peek()?.k === ',' || peek()?.k === ')' ? { t: 'str', v: '' } : expr(0));
          if (peek()?.k === ',') { take(); continue; }
          break;
        }
      }
      expect(')');
      return { t: 'fn', f: t.v.toUpperCase().replace(/^_XLFN\./, ''), args };
    }
    if (t.k === '(') {
      const a = expr(0);
      expect(')');
      return { t: 'par', a };
    }
    throw new Error(`No esperaba «${t.v}»`);
  }
  function expr(min: number): Node {
    let left = primary();
    while (peek()?.k === 'op' && peek()!.v === '%') {
      take();
      left = { t: 'pct', a: left };
    }
    while (peek()?.k === 'op' && PREC[peek()!.v] !== undefined && PREC[peek()!.v] >= min) {
      const o = take().v;
      const b = expr(PREC[o] + (o === '^' ? 0 : 1));
      left = { t: 'op', o, a: left, b };
    }
    return left;
  }
  const tree = expr(0);
  if (i < toks.length) throw new Error(`Sobra «${toks[i].v}»`);
  return tree;
}

/** Every node in the tree, depth first. */
export function* walk(n: Node): Generator<Node> {
  yield n;
  if (n.t === 'fn') for (const a of n.args) yield* walk(a);
  else if (n.t === 'op') { yield* walk(n.a); yield* walk(n.b); }
  else if (n.t === 'neg' || n.t === 'par' || n.t === 'pct') yield* walk(n.a);
}
