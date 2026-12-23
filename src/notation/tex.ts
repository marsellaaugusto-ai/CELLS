import { SPANISH_FUNCTIONS } from '../engine/translate';
import type { Node } from '../equations/parse';
import { BOOK } from './registry';

// Turns a parsed formula into LaTeX. It only knows how to write operators and functions as
// math (a/b as a fraction, POWER as an exponent, IF as cases…). What a reference or a range
// is called is up to the caller: the diagram writes its own markers, the notation bar writes
// cell addresses or names with indices.

export type RefNode = Extract<Node, { t: 'ref' }>;
export type RangeNode = Extract<Node, { t: 'range' }>;
export type FnNode = Extract<Node, { t: 'fn' }>;

export interface TexWriter {
  /** How to write one cell reference. */
  ref(n: RefNode): string;
  /** How to write a range on its own (as a function argument, for example). */
  range(n: RangeNode): string;
  /**
   * A chance to write a function your own way (SUM over a column as Σ, for example).
   * Return null to let the default writing take over. `go` writes any sub-formula.
   */
  fn?(n: FnNode, go: (n: Node) => string): string | null;
  /** How to write a bare name (a program's variable, for example); null for the default. */
  name?(name: string): string | null;
}

const ENGLISH_TO_SPANISH = Object.fromEntries(Object.entries(SPANISH_FUNCTIONS).reverse().map(([es, en]) => [en, es]));

/** A text of the formula inside \\text{}: LaTeX's special characters escaped ("e^(-x^2)"). */
const TEXT_ESCAPES: Record<string, string> = { '^': '\\textasciicircum{}', '~': '\\textasciitilde{}', _: '\\_', '#': '\\#', $: '\\$', '%': '\\%', '&': '\\&' };
export const textTex = (v: string) => v.replace(/[\\{}]/g, '').replace(/[\^~_#$%&]/g, (c) => TEXT_ESCAPES[c]);

/** A number as written in the formula, with a decimal comma: 0.5 → 0{,}5. */
export const numTex = (src: string) => src.replace(/\.(\d)/, '{,}$1');

/** A function's name as people read it in a Spanish spreadsheet: SUMPRODUCT → SUMAPRODUCTO. */
export const functionLabel = (f: string) => ENGLISH_TO_SPANISH[f] ?? f;


/**
 * How functions and division are written. «libro»: as a textbook does (√x, a/b as a fraction,
 * K⁻¹, cases for SI). «planilla»: as the cell says, with the spreadsheet's Spanish names and
 * semicolons (RAIZ(x), a / b, MINVERSA(K), SI(c; a; b)), the names of the cells kept: the bridge
 * between the formula a student typed and the math it stands for.
 */
export type TexStyle = 'libro' | 'planilla';

export function formulaTex(tree: Node, w: TexWriter, style: TexStyle = 'libro'): string {
  const sheetLike = style === 'planilla';
  // Parentheses where the math needs them, and only there.
  const wrap = (n: Node) => {
    const s = go(n);
    // A product of matrices under an exponent or an index: (K⁻¹F)ᵀ, not K⁻¹Fᵀ.
    return n.t === 'op' || n.t === 'neg' || (n.t === 'fn' && n.f === 'MMULT') ? `\\left(${s}\\right)` : s;
  };
  const inner = (n: Node) => (n.t === 'par' ? go(n.a) : go(n));
  const base = (n: Node) => `{${n.t === 'par' ? go(n) : wrap(n)}}`;

  function go(n: Node): string {
    switch (n.t) {
      case 'num': return numTex(n.src);
      case 'str': return `\\text{«${textTex(n.v)}»}`;
      case 'bool': return n.v ? '\\text{VERDADERO}' : '\\text{FALSO}';
      case 'err': return `\\text{${n.v}}`;
      case 'ext': return `\\text{${n.text.replace(/[\\{}$#%&_^~]/g, '')}}`;
      case 'name': return w.name?.(n.name) ?? `\\mathrm{${n.name.replace(/_/g, '\\_')}}`;
      case 'ref': return w.ref(n);
      case 'range': return w.range(n);
      case 'par': return `\\left(${go(n.a)}\\right)`;
      case 'neg': return `-${wrap(n.a)}`;
      case 'pct': return `${wrap(n.a)}\\%`;
      case 'op': {
        const { o, a, b } = n;
        if (o === '/') return sheetLike ? `${go(a)} / ${go(b)}` : `\\frac{${inner(a)}}{${inner(b)}}`;
        if (o === '^') return `${base(a)}^{${inner(b)}}`;
        const side = (x: Node) => (o === '*' && x.t === 'op' && (x.o === '+' || x.o === '-') ? `\\left(${go(x)}\\right)` : go(x));
        const sym: Record<string, string> = { '*': '\\cdot', '<>': '\\neq', '<=': '\\leq', '>=': '\\geq', '&': '\\mathbin{\\&}' };
        return `${side(a)} ${sym[o] ?? o} ${side(b)}`;
      }
      case 'fn': {
        const own = w.fn?.(n, go);
        if (own != null) return own;
        const args = n.args;
        // An argument that may be missing while the formula is being typed.
        const at = (i: number): Node => args[i] ?? { t: 'str', v: '…' };
        if (sheetLike) return `\\operatorname{${functionLabel(n.f).replace(/\./g, '{.}').replace(/_/g, '\\_')}}\\left(${args.map(go).join(';\\ ')}\\right)`;
        // As a textbook writes it (the register, registry.ts), else as the sheet does.
        const book = BOOK[n.f];
        if (book) return book({ n, args, go, wrap, inner, base, at });
        return `\\operatorname{${functionLabel(n.f)}}\\left(${args.map(go).join(';\\ ')}\\right)`;
      }
    }
  }
  return go(tree);
}
