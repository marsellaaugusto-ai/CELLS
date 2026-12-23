import { SPANISH_FUNCTIONS } from '../engine/translate';
import type { Node } from '../equations/parse';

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

/** A number as written in the formula, with a decimal comma: 0.5 → 0{,}5. */
export const numTex = (src: string) => src.replace(/\.(\d)/, '{,}$1');

/** A function's name as people read it in a Spanish spreadsheet: SUMPRODUCT → SUMAPRODUCTO. */
export const functionLabel = (f: string) => ENGLISH_TO_SPANISH[f] ?? f;

/** Which factor a decomposition gives: LU(A; "U") → U. */
const texPart = (n: Node, def: string) => (n.t === 'str' && /^[A-ZΣ]$/i.test(n.v.trim()) ? n.v.trim().toUpperCase() : def);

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
      case 'str': return `\\text{«${n.v.replace(/[\\{}]/g, '')}»}`;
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
        switch (n.f) {
          case 'POWER': return `${base(args[0])}^{${inner(args[1])}}`;
          case 'SQRT': return `\\sqrt{${go(args[0])}}`;
          case 'PI': return '\\pi';
          case 'ABS': return `\\left|${go(args[0])}\\right|`;
          case 'EXP': return `e^{${go(args[0])}}`;
          // Arithmetic, number theory and matrices, written the way a textbook does.
          case 'MOD': return `${wrap(args[0])} \\bmod ${wrap(args[1])}`;
          case 'QUOTIENT': return `\\left\\lfloor \\frac{${inner(args[0])}}{${inner(args[1])}} \\right\\rfloor`;
          case 'FACT': return `${base(args[0])}!`;
          case 'COMBIN': return `\\binom{${go(args[0])}}{${go(args[1])}}`;
          case 'GCD': return `\\operatorname{mcd}\\left(${args.map(go).join(',\\ ')}\\right)`;
          case 'LCM': return `\\operatorname{mcm}\\left(${args.map(go).join(',\\ ')}\\right)`;
          case 'TOTIENT': return `\\varphi\\left(${go(args[0])}\\right)`;
          case 'DIVCOUNT': return `\\tau\\left(${go(args[0])}\\right)`;
          case 'DIVSUM': return `\\sigma\\left(${go(args[0])}\\right)`;
          case 'ISDIVISIBLE': return `${wrap(args[1])} \\mid ${wrap(args[0])}`;
          case 'MODPOW': return `${base(args[0])}^{${inner(args[1])}} \\bmod ${wrap(args[2])}`;
          case 'FIBONACCI': return `F_{${go(args[0])}}`;
          case 'MDETERM': return `\\det ${base(args[0])}`;
          // Properties of a matrix, as a linear algebra course writes them.
          case 'MRANK': return `\\operatorname{rg}\\left(${go(args[0])}\\right)`;
          case 'MNULLITY': return `\\operatorname{nul}\\left(${go(args[0])}\\right)`;
          case 'MTRACE': return `\\operatorname{tr}\\left(${go(args[0])}\\right)`;
          case 'MNORM': return `\\left\\lVert ${go(args[0])} \\right\\rVert_F`;
          case 'MPOWER': return `${base(args[0])}^{${inner(args[1])}}`;
          case 'MUNIT': return `\\boldsymbol{I}_{${go(args[0])}}`;
          case 'RREF': return `\\operatorname{escalonada}\\left(${go(args[0])}\\right)`;
          case 'NULLSPACE': return `\\ker ${base(args[0])}`;
          case 'EIGENVALUES': return `\\lambda\\left(${go(args[0])}\\right)`;
          case 'EIGENVECTORS': return `\\boldsymbol{v}\\left(${go(args[0])}\\right)`;
          case 'CHARPOLY': return `\\det\\left(${go(args[0])} - \\lambda \\boldsymbol{I}\\right)`;
          case 'MINPOLY': return `m_{${go(args[0])}}(\\lambda)`;
          case 'JORDAN': return `\\boldsymbol{J}_{${go(args[0])}}`;
          case 'SIGNATURE': return `\\operatorname{sig}\\left(${go(args[0])}\\right)`;
          case 'ISSYMMETRIC': return `\\text{¿}${go(args[0])} = ${base(args[0])}^{\\mathsf{T}}\\text{?}`;
          case 'ISINVERTIBLE': return `\\text{¿}\\det ${base(args[0])} \\neq 0\\text{?}`;
          case 'ISORTHOGONAL': return `\\text{¿}${base(args[0])}^{\\mathsf{T}} ${go(args[0])} = \\boldsymbol{I}\\text{?}`;
          case 'ISDIAGONALIZABLE': return `\\text{¿}${go(args[0])} \\text{ diagonalizable?}`;
          case 'ISPOSDEF': return `\\text{¿}${go(args[0])} \\succ 0\\text{?}`;
          // Decompositions, vectors and Aᵏx.
          case 'LUDECOMP': return `\\boldsymbol{${texPart(at(1), 'L')}}\\left(${go(args[0])} = \\boldsymbol{L}\\boldsymbol{U}\\right)`;
          case 'QRDECOMP': return `\\boldsymbol{${texPart(at(1), 'Q')}}\\left(${go(args[0])} = \\boldsymbol{Q}\\boldsymbol{R}\\right)`;
          case 'SVD': return `\\boldsymbol{${texPart(at(1), 'U').replace(/^[SΣ]$/, '\\Sigma')}}\\left(${go(args[0])} = \\boldsymbol{U}\\boldsymbol{\\Sigma}\\boldsymbol{V}^{\\mathsf{T}}\\right)`;
          case 'CHOLESKY': return `\\boldsymbol{L}\\left(${go(args[0])} = \\boldsymbol{L}\\boldsymbol{L}^{\\mathsf{T}}\\right)`;
          case 'SINGULARVALUES': return `\\sigma\\left(${go(args[0])}\\right)`;
          case 'GRAMSCHMIDT': return `\\operatorname{GS}\\left(${go(args[0])}\\right)`;
          case 'LEASTSQUARES': return `\\underset{x}{\\operatorname{arg\\,min}} \\left\\lVert ${go(args[0])}\\,x - ${go(at(1))} \\right\\rVert`;
          case 'GAUSSSTEPS': return `\\operatorname{Gauss}\\left(${go(args[0])}\\right)`;
          case 'GAUSSSTEP': return `\\operatorname{Gauss}_{${inner(at(1))}}\\left(${go(args[0])}\\right)`;
          case 'GAUSSOP': return `\\operatorname{op}_{${inner(at(1))}}\\left(${go(args[0])}\\right)`;
          case 'DOT': return `${go(args[0])} \\cdot ${go(at(1))}`;
          case 'CROSS': return `${go(args[0])} \\times ${go(at(1))}`;
          case 'VECANGLE': return `\\angle\\left(${go(args[0])},\\ ${go(at(1))}\\right)`;
          case 'PROJECT': return `\\operatorname{proy}_{${go(at(1))}} ${go(args[0])}`;
          case 'ITERATE': return `${base(args[0])}^{k} ${go(at(1))},\\ k = 0 \\ldots ${inner(at(2))}`;
          case 'STEADYSTATE': return `\\boldsymbol{\\pi}\\left(${go(args[0])}\\right)`;
          // Complex numbers, as written in a course: Re z, Im z, |z|, arg z, z̄, e^z…
          case 'COMPLEX': return `${wrap(args[0])} + ${wrap(args[1] ?? { t: 'num', v: 0 } as Node)}\\,i`;
          case 'IMREAL': return `\\operatorname{Re}\\left(${go(args[0])}\\right)`;
          case 'IMAGINARY': return `\\operatorname{Im}\\left(${go(args[0])}\\right)`;
          case 'IMABS': return `\\left|${go(args[0])}\\right|`;
          case 'IMARGUMENT': return `\\arg\\left(${go(args[0])}\\right)`;
          case 'IMCONJUGATE': return `\\overline{${go(args[0])}}`;
          case 'IMSUM': return args.map(wrap).join(' + ');
          case 'IMSUB': return `${wrap(args[0])} - ${wrap(args[1])}`;
          case 'IMPRODUCT': return args.map(wrap).join(' \\cdot ');
          case 'IMDIV': return `\\dfrac{${go(args[0])}}{${go(args[1])}}`;
          case 'IMPOWER': return `${base(args[0])}^{${inner(args[1])}}`;
          case 'IMSQRT': return `\\sqrt{${go(args[0])}}`;
          case 'IMEXP': return `e^{${inner(args[0])}}`;
          case 'IMLN': return `\\ln\\left(${go(args[0])}\\right)`;
          case 'IMSIN': return `\\sin\\left(${go(args[0])}\\right)`;
          case 'IMCOS': return `\\cos\\left(${go(args[0])}\\right)`;
          case 'ZETA': return `\\zeta\\left(${go(args[0])}\\right)`;
          case 'IMGAMMA': return `\\Gamma\\left(${go(args[0])}\\right)`;
          case 'ZHARDY': return `Z\\left(${go(args[0])}\\right)`;
          case 'LDIRICHLET': return `L\\left(${go(args[0])},\\ \\chi_{${inner(at(1))}}\\right)`;
          case 'CCR': return `\\operatorname{CCR}\\left(${go(args[0])}\\right)`;
          case 'IMROOTS': return `\\sqrt[${inner(args[1])}]{${go(args[0])}}`;
          case 'IMPOLAR': return `\\left|${go(args[0])}\\right|\\angle\\arg\\left(${go(args[0])}\\right)`;
          case 'IMFROMPOLAR': return `${wrap(args[0])}\\,e^{i\\,${inner(args[1])}}`;
          // Conics by their matrix and linear systems A·x = b.
          case 'CONICTYPE': return `\\operatorname{tipo}\\left(${go(args[0])}\\right)`;
          case 'CONICCENTER': return `\\operatorname{centro}\\left(${go(args[0])}\\right)`;
          case 'CONICREDUCED': return `\\operatorname{reducida}\\left(${go(args[0])}\\right)`;
          case 'SYSTEMTYPE':
          case 'SOLVE': {
            const sys = args.length > 1 ? `${go(args[0])}\\,\\boldsymbol{x} = ${go(args[1])}` : `\\left[${go(args[0])}\\right]`;
            return n.f === 'SOLVE' ? `\\operatorname{sol}\\left(${sys}\\right)` : `\\operatorname{tipo}\\left(${sys}\\right)`;
          }
          case 'MINVERSE': return `${base(args[0])}^{-1}`;
          case 'TRANSPOSE': return `${base(args[0])}^{\\mathsf{T}}`;
          // INDICE(M; i; j) is the entry M_{i,j}; a 0 takes the whole row or column (M_{•,j}).
          case 'INDEX': {
            const pos = args.slice(1).map((x) => (x.t === 'num' && x.v === 0 ? '\\bullet' : go(x)));
            return `${base(args[0])}_{${pos.join(',')}}`;
          }
          // Σ of an element-by-element product, when the ranges aren't plain columns (∘ multiplies term by term).
          case 'SUMPRODUCT': return `\\sum \\left(${args.map(go).join(' \\circ ')}\\right)`;
          case 'MMULT': return `${go(args[0])}\\,${go(args[1])}`;
          case 'IF':
            return `\\begin{cases} ${go(args[1] ?? { t: 'num', v: 0, src: '0' })} & \\text{si } ${go(args[0])} \\\\ ${go(args[2] ?? { t: 'bool', v: false })} & \\text{si no} \\end{cases}`;
        }
        return `\\operatorname{${functionLabel(n.f)}}\\left(${args.map(go).join(';\\ ')}\\right)`;
      }
    }
  }
  return go(tree);
}
