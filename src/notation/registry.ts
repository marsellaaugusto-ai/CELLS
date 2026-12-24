// The one register of how each function of the sheet is written as math. For every function
// the engine knows it says what kind it is (a test fails if one is missing), how a textbook
// writes it («como en el libro»; without a writer, the call is written with its Spanish name,
// as the sheet does), which special card would draw it (cases, table, sum) and whether its
// arguments are whole matrices. The notation bar, the diagram, its export and the glossary all
// write through formulaTex, which reads this register.
// Pure: strings only.

import type { Node } from '../equations/parse';

export type FnKind =
  | 'aritmetica' | 'trigonometria' | 'logica' | 'agregado' | 'redondeo' | 'numeros' | 'estadistica'
  | 'busqueda' | 'matriz' | 'calculo' | 'complejo' | 'exacto' | 'finanzas' | 'texto' | 'fecha'
  | 'informacion' | 'ingenieria' | 'datos';

/** A card the diagram engine could draw for the call instead of a plain formula (motor-esquemas). */
export type FnCard = 'casos' | 'tabla' | 'sumatoria';

type FnNode = Extract<Node, { t: 'fn' }>;

/** What a writer gets: the call, its arguments and formulaTex's helpers. */
export interface Writing {
  n: FnNode;
  args: Node[];
  /** Any sub-formula. */
  go(n: Node): string;
  /** A sub-formula in parentheses when it is a sum, a product… */
  wrap(n: Node): string;
  /** A sub-formula without its outer parentheses (inside a fraction or an exponent). */
  inner(n: Node): string;
  /** A sub-formula as the base of a power or an index. */
  base(n: Node): string;
  /** An argument that may be missing while the formula is being typed. */
  at(i: number): Node;
}
export type BookWriter = (h: Writing) => string;

/** Functions by kind (English names, as the engine calls them). */
const KINDS: Record<FnKind, string> = {
  aritmetica: [
    'ABS EXP FACT FACTDOUBLE GESTEP PERMUT PERMUTATIONA PI POWER RAND RANDBETWEEN SIGN SLIDER',
    'SQRT SQRTPI',
  ].join(' '),
  trigonometria: [
    'ACOS ACOSH ACOT ACOTH ASIN ASINH ATAN ATAN2 ATANH COS COSH COT COTH CSC CSCH DEGREES LN',
    'LOG LOG10 RADIANS SEC SECH SIN SINH TAN TANH',
  ].join(' '),
  logica: 'AND IF IFERROR IFNA IFS NOT OR SWITCH XOR',
  agregado: [
    'AGGREGATE AVERAGE AVERAGEA AVERAGEIF AVERAGEIFS COUNT COUNTA COUNTBLANK COUNTIF COUNTIFS',
    'MAX MAXA MAXIFS MIN MINA MINIFS PRODUCT SERIESSUM SUBTOTAL SUM SUMIF SUMPRODUCT SUMSQ',
    'SUMX2MY2 SUMX2PY2 SUMXMY2',
  ].join(' '),
  redondeo: [
    'CEILING CEILING.MATH CEILING.PRECISE EVEN FLOOR FLOOR.MATH FLOOR.PRECISE INT MROUND ODD',
    'ROUND ROUNDDOWN ROUNDUP TRUNC',
  ].join(' '),
  numeros: [
    'COMBIN COPRIME DIGITSUM DIVCOUNT DIVISORS DIVSUM FACTORIZE FIBONACCI GCD ISDIVISIBLE',
    'ISPERFECT ISPRIME LCM MOD MODPOW NEXTPRIME NTHPRIME PRIMECOUNT QUOTIENT TOTIENT',
  ].join(' '),
  estadistica: [
    'ANOVAONEWAY AVEDEV BETA.DIST BETA.INV BINOM.DIST BINOM.DIST.RANGE BINOM.INV BOOTSTRAPCI',
    'CHIINDEP CHISQ.DIST CHISQ.DIST.RT CHISQ.INV CHISQ.INV.RT CHISQ.TEST CHOOSECOLS',
    'CONFIDENCE.NORM CONFIDENCE.T CONSTANT CORREL COVARIANCE.P COVARIANCE.S DEVSQ EXPON.DIST',
    'F.DIST F.DIST.RT F.INV F.INV.RT F.TEST FILTER FISHERINV FITDIST FORECAST FORECAST.ETS',
    'FORECAST.LINEAR FREQUENCY GAMMA.DIST GAMMA.INV GAMMALN GAMMALN.PRECISE GEOMEAN GROUPBY',
    'GROWTH HARMEAN HSTACK HYPGEOM.DIST INTERCEPT INTERPOLATE INTERPOLATE2 KURT LARGE',
    'LATINHYPERCUBE LINEST LOGEST LOGNORM.DIST LOGNORM.INV MEDIAN MODE MODE.MULT MODE.SNGL',
    'NORM.DIST NORM.INV NORM.S.DIST NORM.S.INV PEARSON PERCENTILE PERCENTILE.EXC',
    'PERCENTILE.INC PERCENTOF PERCENTRANK.EXC PERCENTRANK.INC PHI PIVOTBY PROB QUARTILE',
    'QUARTILE.EXC QUARTILE.INC RANK RANK.AVG RANK.EQ RSQ SEEDEDRAND SHAPIROWILK SKEW SKEW.P',
    'SLOPE SMALL SORT SPEARMAN STANDARDIZE STDEV STDEV.P STDEV.S STDEVA STDEVP STDEVPA STEYX',
    'SUMIFS T.DIST T.DIST.2T T.DIST.RT T.INV T.INV.2T T.TEST TREND TRIMMEAN UNIQUE VAR VAR.P',
    'VAR.S VARP WEIBULL.DIST Z.TEST',
  ].join(' '),
  busqueda: 'ADDRESS CHOOSE COLUMN COLUMNS HLOOKUP INDEX MATCH ROW ROWS VLOOKUP XLOOKUP XMATCH',
  matriz: [
    'CHARPOLY CHOLESKY CONICCENTER CONICREDUCED CONICTYPE CONVERT CROSS DOT EIGENVALUES',
    'EIGENVECTORS GAUSSOP GAUSSSTEP GAUSSSTEPS GRAMSCHMIDT ISDIAGONALIZABLE ISINVERTIBLE',
    'ISORTHOGONAL ISPOSDEF ISSYMMETRIC ITERATE JORDAN LEASTSQUARES LUDECOMP MDETERM MINPOLY',
    'MINVERSE MMULT MNORM MNULLITY MPOWER MRANK MTRACE MUNIT NULLSPACE PROJECT QRDECOMP RREF',
    'SEQUENCE SIGNATURE SINGULARVALUES SOLVE STEADYSTATE SVD SYSTEMTYPE TRANSPOSE VECANGLE',
  ].join(' '),
  calculo: [
    'DATADERIV DATAINTEGRAL DERIVATIVE EVALEXPR GRIDGRADIENT HEATSTABILITY INTEGRATE LAPLACIAN',
    'NDERIV PARTIALDERIV SGSMOOTH',
  ].join(' '),
  complejo: [
    'CCR COMPLEX HENERGY HPSI HRADIAL IMABS IMAGINARY IMARGUMENT IMCONJUGATE IMCOS IMCOSH',
    'IMDIV IMEXP IMFROMPOLAR IMGAMMA IMLN IMLOG10 IMLOG2 IMPOLAR IMPOWER IMPRODUCT IMREAL',
    'IMROOTS IMSIN IMSINH IMSQRT IMSUB IMSUM IMTAN LDIRICHLET ZETA ZHARDY',
  ].join(' '),
  exacto: [
    'DECIMALPERIOD EXACTCALC EXACTCOMBIN EXACTDECIMAL EXACTFACT EXACTMDETERM EXACTMINVERSE',
    'EXACTMMULT EXACTPOWER EXACTPRODUCT EXACTSOLVE EXACTSUM EXACTVALUE MIXEDFRACTION',
  ].join(' '),
  finanzas: [
    'ACCRINT ACCRINTM AMORTIZATION CONSTANTPRICES COUPDAYBS COUPDAYS COUPDAYSNC COUPNCD',
    'COUPNUM COUPPCD CUMINFLATION CUMIPMT CUMPRINC DB DDB DISC DOLLARDE DOLLARFR DPAYBACK',
    'DURATION EFFECT EQRATE FV FVSCHEDULE INTRATE IPMT IRR ISPMT MDURATION MIRR NOMINAL NPER',
    'NPV PAYBACK PDURATION PMT PPMT PRICE PRICEDISC PRICEMAT PROFITINDEX PV RATE REALRATE',
    'RECEIVED RRI SLN SYD TBILLEQ TBILLPRICE TBILLYIELD VDB XIRR XNPV YIELD YIELDDISC YIELDMAT',
  ].join(' '),
  texto: [
    'ARABIC CHAR CLEAN CODE CONCATENATE DOLLAR EXACT FIND FINDB FIXED LEFT LEN LOWER MID',
    'NUMBERVALUE PROPER REPLACE REPT RIGHT ROMAN SEARCH SUBSTITUTE TEXT TEXTJOIN TRIM UNICHAR',
    'UPPER VALUE',
  ].join(' '),
  fecha: [
    'DATE DATEDIF DATEVALUE DAY DAYS DAYS360 EDATE EOMONTH HOUR ISOWEEKNUM MINUTE MONTH',
    'NETWORKDAYS NETWORKDAYS.INTL NOW SECOND TIME TIMEVALUE TODAY WEEKDAY WEEKNUM WORKDAY',
    'WORKDAY.INTL YEAR YEARFRAC',
  ].join(' '),
  informacion: [
    'CELL ERROR.TYPE ISBLANK ISERR ISERROR ISEVEN ISLOGICAL ISNA ISNONTEXT ISNUMBER ISODD',
    'ISREF ISTEXT NA TYPE',
  ].join(' '),
  ingenieria: [
    'BIN2DEC BIN2HEX BIN2OCT BITAND BITLSHIFT BITOR BITRSHIFT BITXOR DEC2BIN DEC2HEX DEC2OCT',
    'DECIMAL ERF ERFC HEX2BIN HEX2DEC HEX2OCT OCT2BIN OCT2DEC OCT2HEX',
  ].join(' '),
  datos: 'BOOKLINK QUOTE',
};

/** Functions spelled the same in Spanish (COS, LN…): they are not in SPANISH_FUNCTIONS. */
export const SAME_NAME = [
  'COS TAN ACOS ATAN ATAN2 COSH TANH ASINH ACOSH ATANH LN LOG LOG10 EXP PI FACT COT SEC CSC',
  'ACOT COTH CSCH SECH ACOTH FIBONACCI CHOLESKY SVD',
].join(' ').split(' ');

const KIND_OF = new Map<string, FnKind>(Object.entries(KINDS).flatMap(([k, names]) => names.split(' ').map((f) => [f, k as FnKind] as const)));

/** The kind of a function, or undefined for one the register doesn't know. */
export const kindOf = (f: string): FnKind | undefined => KIND_OF.get(f);

/** Functions whose arguments are whole matrices (written bold: K⁻¹, Aᵀ). */
export const MATRIX_FUNCTIONS = new Set([
  'MMULT', 'MINVERSE', 'TRANSPOSE', 'MDETERM', 'MRANK', 'MNULLITY', 'MTRACE', 'MNORM', 'MPOWER', 'RREF', 'NULLSPACE',
  'EIGENVALUES', 'EIGENVECTORS', 'CHARPOLY', 'MINPOLY', 'JORDAN', 'SIGNATURE',
  'ISSYMMETRIC', 'ISINVERTIBLE', 'ISORTHOGONAL', 'ISDIAGONALIZABLE', 'ISPOSDEF',
  'CONICTYPE', 'CONICCENTER', 'CONICREDUCED', 'SYSTEMTYPE', 'SOLVE',
  'GAUSSSTEPS', 'GAUSSSTEP', 'GAUSSOP', 'LUDECOMP', 'QRDECOMP', 'CHOLESKY', 'SVD', 'SINGULARVALUES', 'GRAMSCHMIDT', 'LEASTSQUARES',
  'DOT', 'CROSS', 'VECANGLE', 'PROJECT', 'ITERATE', 'STEADYSTATE',
]);

/** The special card each function would use in the diagram. */
export const CARDS: Record<string, FnCard> = {
  IF: 'casos', IFS: 'casos', IFERROR: 'casos', IFNA: 'casos', SWITCH: 'casos', CHOOSE: 'casos',
  VLOOKUP: 'tabla', HLOOKUP: 'tabla', MATCH: 'tabla', INDEX: 'tabla', ADDRESS: 'tabla',
  SUM: 'sumatoria', SUMIF: 'sumatoria', SUMPRODUCT: 'sumatoria', PRODUCT: 'sumatoria',
};

/** Which factor a decomposition gives: LU(A; "U") → U. */
const texPart = (n: Node, def: string) => (n.t === 'str' && /^[A-ZΣ]$/i.test(n.v.trim()) ? n.v.trim().toUpperCase() : def);

/** A value that needs no parentheses after a function's name: sen x, but sen(x + y). */
const atomic = (n: Node) => n.t === 'ref' || n.t === 'num' || n.t === 'name' || n.t === 'range';

/** A function written by its name before its argument, as textbooks do: sen θ, ln x. */
const apply = (op: string): BookWriter => (h) => {
  const a = h.args[0];
  if (!a) return op;
  return a.t === 'par' ? `${op}${h.go(a)}` : atomic(a) ? `${op} ${h.go(a)}` : `${op}\\left(${h.go(a)}\\right)`;
};

/** A function of a list of values: max(a, b, c). */
const ofList = (op: string): BookWriter => (h) => `${op}\\left(${h.args.map(h.go).join(',\\ ')}\\right)`;

/** A text criterion of SUMAR.SI or CONTAR.SI as math: ">=10" → ≥ 10, "Acero" → = «Acero». */
function criterion(h: Writing, n: Node | undefined): string {
  if (!n) return '';
  if (n.t !== 'str') return `= ${h.go(n)}`;
  const m = /^(<>|>=|<=|=|<|>)(.*)$/.exec(n.v.trim());
  const sym: Record<string, string> = { '<>': '\\neq', '>=': '\\geq', '<=': '\\leq', '=': '=', '<': '<', '>': '>' };
  const value = (v: string) => (/^-?\d+([.,]\d+)?$/.test(v.trim()) ? v.trim().replace(',', '{,}') : `\\text{«${v.replace(/[\\{}$#%&_^~]/g, '')}»}`);
  return m ? `${sym[m[1]]} ${value(m[2])}` : `= ${value(n.v)}`;
}

/** One row per branch: value & condition. */
const cases = (rows: [string, string][]) => `\\begin{cases} ${rows.map(([v, c]) => `${v} & ${c}`).join(' \\\\ ')} \\end{cases}`;

/** A logical connective, with parentheses around a different one inside (a ∧ (b ∨ c)). */
const connective = (op: string, self: string): BookWriter => (h) =>
  h.args.map((a) => (a.t === 'fn' && ['AND', 'OR', 'XOR'].includes(a.f) && a.f !== self ? `\\left(${h.go(a)}\\right)` : h.go(a))).join(` ${op} `);

/** How a textbook writes each function. A function not here is written as the sheet does. */
export const BOOK: Record<string, BookWriter> = {
  POWER: (h) => `${h.base(h.args[0])}^{${h.inner(h.args[1])}}`,
  SQRT: (h) => `\\sqrt{${h.go(h.args[0])}}`,
  PI: () => '\\pi',
  ABS: (h) => `\\left|${h.go(h.args[0])}\\right|`,
  EXP: (h) => `e^{${h.go(h.args[0])}}`,
  // Arithmetic, number theory and matrices, written the way a textbook does.
  MOD: (h) => `${h.wrap(h.args[0])} \\bmod ${h.wrap(h.args[1])}`,
  QUOTIENT: (h) => `\\left\\lfloor \\frac{${h.inner(h.args[0])}}{${h.inner(h.args[1])}} \\right\\rfloor`,
  FACT: (h) => `${h.base(h.args[0])}!`,
  COMBIN: (h) => `\\binom{${h.go(h.args[0])}}{${h.go(h.args[1])}}`,
  GCD: (h) => `\\operatorname{mcd}\\left(${h.args.map(h.go).join(',\\ ')}\\right)`,
  LCM: (h) => `\\operatorname{mcm}\\left(${h.args.map(h.go).join(',\\ ')}\\right)`,
  TOTIENT: (h) => `\\varphi\\left(${h.go(h.args[0])}\\right)`,
  DIVCOUNT: (h) => `\\tau\\left(${h.go(h.args[0])}\\right)`,
  DIVSUM: (h) => `\\sigma\\left(${h.go(h.args[0])}\\right)`,
  ISDIVISIBLE: (h) => `${h.wrap(h.args[1])} \\mid ${h.wrap(h.args[0])}`,
  MODPOW: (h) => `${h.base(h.args[0])}^{${h.inner(h.args[1])}} \\bmod ${h.wrap(h.args[2])}`,
  FIBONACCI: (h) => `F_{${h.go(h.args[0])}}`,
  MDETERM: (h) => `\\det ${h.base(h.args[0])}`,
  // Properties of a matrix, as a linear algebra course writes them.
  MRANK: (h) => `\\operatorname{rg}\\left(${h.go(h.args[0])}\\right)`,
  MNULLITY: (h) => `\\operatorname{nul}\\left(${h.go(h.args[0])}\\right)`,
  MTRACE: (h) => `\\operatorname{tr}\\left(${h.go(h.args[0])}\\right)`,
  MNORM: (h) => `\\left\\lVert ${h.go(h.args[0])} \\right\\rVert_F`,
  MPOWER: (h) => `${h.base(h.args[0])}^{${h.inner(h.args[1])}}`,
  MUNIT: (h) => `\\boldsymbol{I}_{${h.go(h.args[0])}}`,
  RREF: (h) => `\\operatorname{escalonada}\\left(${h.go(h.args[0])}\\right)`,
  NULLSPACE: (h) => `\\ker ${h.base(h.args[0])}`,
  EIGENVALUES: (h) => `\\lambda\\left(${h.go(h.args[0])}\\right)`,
  EIGENVECTORS: (h) => `\\boldsymbol{v}\\left(${h.go(h.args[0])}\\right)`,
  CHARPOLY: (h) => `\\det\\left(${h.go(h.args[0])} - \\lambda \\boldsymbol{I}\\right)`,
  MINPOLY: (h) => `m_{${h.go(h.args[0])}}(\\lambda)`,
  JORDAN: (h) => `\\boldsymbol{J}_{${h.go(h.args[0])}}`,
  SIGNATURE: (h) => `\\operatorname{sig}\\left(${h.go(h.args[0])}\\right)`,
  ISSYMMETRIC: (h) => `\\text{¿}${h.go(h.args[0])} = ${h.base(h.args[0])}^{\\mathsf{T}}\\text{?}`,
  ISINVERTIBLE: (h) => `\\text{¿}\\det ${h.base(h.args[0])} \\neq 0\\text{?}`,
  ISORTHOGONAL: (h) => `\\text{¿}${h.base(h.args[0])}^{\\mathsf{T}} ${h.go(h.args[0])} = \\boldsymbol{I}\\text{?}`,
  ISDIAGONALIZABLE: (h) => `\\text{¿}${h.go(h.args[0])} \\text{ diagonalizable?}`,
  ISPOSDEF: (h) => `\\text{¿}${h.go(h.args[0])} \\succ 0\\text{?}`,
  // Decompositions, vectors and Aᵏx.
  LUDECOMP: (h) => `\\boldsymbol{${texPart(h.at(1), 'L')}}\\left(${h.go(h.args[0])} = \\boldsymbol{L}\\boldsymbol{U}\\right)`,
  QRDECOMP: (h) => `\\boldsymbol{${texPart(h.at(1), 'Q')}}\\left(${h.go(h.args[0])} = \\boldsymbol{Q}\\boldsymbol{R}\\right)`,
  SVD: (h) => `\\boldsymbol{${texPart(h.at(1), 'U').replace(/^[SΣ]$/, '\\Sigma')}}\\left(${h.go(h.args[0])} = \\boldsymbol{U}\\boldsymbol{\\Sigma}\\boldsymbol{V}^{\\mathsf{T}}\\right)`,
  CHOLESKY: (h) => `\\boldsymbol{L}\\left(${h.go(h.args[0])} = \\boldsymbol{L}\\boldsymbol{L}^{\\mathsf{T}}\\right)`,
  SINGULARVALUES: (h) => `\\sigma\\left(${h.go(h.args[0])}\\right)`,
  GRAMSCHMIDT: (h) => `\\operatorname{GS}\\left(${h.go(h.args[0])}\\right)`,
  LEASTSQUARES: (h) => `\\underset{x}{\\operatorname{arg\\,min}} \\left\\lVert ${h.go(h.args[0])}\\,x - ${h.go(h.at(1))} \\right\\rVert`,
  GAUSSSTEPS: (h) => `\\operatorname{Gauss}\\left(${h.go(h.args[0])}\\right)`,
  GAUSSSTEP: (h) => `\\operatorname{Gauss}_{${h.inner(h.at(1))}}\\left(${h.go(h.args[0])}\\right)`,
  GAUSSOP: (h) => `\\operatorname{op}_{${h.inner(h.at(1))}}\\left(${h.go(h.args[0])}\\right)`,
  DOT: (h) => `${h.go(h.args[0])} \\cdot ${h.go(h.at(1))}`,
  CROSS: (h) => `${h.go(h.args[0])} \\times ${h.go(h.at(1))}`,
  VECANGLE: (h) => `\\angle\\left(${h.go(h.args[0])},\\ ${h.go(h.at(1))}\\right)`,
  PROJECT: (h) => `\\operatorname{proy}_{${h.go(h.at(1))}} ${h.go(h.args[0])}`,
  ITERATE: (h) => `${h.base(h.args[0])}^{k} ${h.go(h.at(1))},\\ k = 0 \\ldots ${h.inner(h.at(2))}`,
  STEADYSTATE: (h) => `\\boldsymbol{\\pi}\\left(${h.go(h.args[0])}\\right)`,
  // Complex numbers, as written in a course: Re z, Im z, |z|, arg z, z̄, e^z…
  COMPLEX: (h) => `${h.wrap(h.args[0])} + ${h.wrap(h.args[1] ?? { t: 'num', v: 0 } as Node)}\\,i`,
  IMREAL: (h) => `\\operatorname{Re}\\left(${h.go(h.args[0])}\\right)`,
  IMAGINARY: (h) => `\\operatorname{Im}\\left(${h.go(h.args[0])}\\right)`,
  IMABS: (h) => `\\left|${h.go(h.args[0])}\\right|`,
  IMARGUMENT: (h) => `\\arg\\left(${h.go(h.args[0])}\\right)`,
  IMCONJUGATE: (h) => `\\overline{${h.go(h.args[0])}}`,
  IMSUM: (h) => h.args.map(h.wrap).join(' + '),
  IMSUB: (h) => `${h.wrap(h.args[0])} - ${h.wrap(h.args[1])}`,
  IMPRODUCT: (h) => h.args.map(h.wrap).join(' \\cdot '),
  IMDIV: (h) => `\\dfrac{${h.go(h.args[0])}}{${h.go(h.args[1])}}`,
  IMPOWER: (h) => `${h.base(h.args[0])}^{${h.inner(h.args[1])}}`,
  IMSQRT: (h) => `\\sqrt{${h.go(h.args[0])}}`,
  IMEXP: (h) => `e^{${h.inner(h.args[0])}}`,
  IMLN: (h) => `\\ln\\left(${h.go(h.args[0])}\\right)`,
  IMSIN: (h) => `\\sin\\left(${h.go(h.args[0])}\\right)`,
  IMCOS: (h) => `\\cos\\left(${h.go(h.args[0])}\\right)`,
  ZETA: (h) => `\\zeta\\left(${h.go(h.args[0])}\\right)`,
  IMGAMMA: (h) => `\\Gamma\\left(${h.go(h.args[0])}\\right)`,
  ZHARDY: (h) => `Z\\left(${h.go(h.args[0])}\\right)`,
  LDIRICHLET: (h) => `L\\left(${h.go(h.args[0])},\\ \\chi_{${h.inner(h.at(1))}}\\right)`,
  CCR: (h) => `\\operatorname{CCR}\\left(${h.go(h.args[0])}\\right)`,
  IMROOTS: (h) => `\\sqrt[${h.inner(h.args[1])}]{${h.go(h.args[0])}}`,
  IMPOLAR: (h) => `\\left|${h.go(h.args[0])}\\right|\\angle\\arg\\left(${h.go(h.args[0])}\\right)`,
  IMFROMPOLAR: (h) => `${h.wrap(h.args[0])}\\,e^{i\\,${h.inner(h.args[1])}}`,
  // Conics by their matrix and linear systems A·x = b.
  CONICTYPE: (h) => `\\operatorname{tipo}\\left(${h.go(h.args[0])}\\right)`,
  CONICCENTER: (h) => `\\operatorname{centro}\\left(${h.go(h.args[0])}\\right)`,
  CONICREDUCED: (h) => `\\operatorname{reducida}\\left(${h.go(h.args[0])}\\right)`,
  MINVERSE: (h) => `${h.base(h.args[0])}^{-1}`,
  TRANSPOSE: (h) => `${h.base(h.args[0])}^{\\mathsf{T}}`,
  // INDICE(M; i; j) is the entry M_{i,j}; a 0 takes the whole row or column (M_{•,j}).
  // Σ of an element-by-element product, when the ranges aren't plain columns (∘ multiplies term by term).
  SUMPRODUCT: (h) => `\\sum \\left(${h.args.map(h.go).join(' \\circ ')}\\right)`,
  MMULT: (h) => `${h.go(h.args[0])}\\,${h.go(h.args[1])}`,
  SYSTEMTYPE: (h) => `\\operatorname{tipo}\\left(${system(h)}\\right)`,
  SOLVE: (h) => `\\operatorname{sol}\\left(${system(h)}\\right)`,
  // INDICE(M; i; j) is the entry M_{i,j}; a 0 takes the whole row or column (M_{•,j}).
  INDEX: (h) => `${h.base(h.args[0])}_{${h.args.slice(1).map((x) => (x.t === 'num' && x.v === 0 ? '\\bullet' : h.go(x))).join(',')}}`,

  // Logic: cases for the conditionals, ∧ ∨ ¬ ⊕ for the connectives.
  IF: (h) => cases([[h.go(h.args[1] ?? { t: 'num', v: 0, src: '0' }), `\\text{si } ${h.go(h.args[0])}`], [h.go(h.args[2] ?? { t: 'bool', v: false }), '\\text{si no}']]),
  IFERROR: (h) => cases([[h.go(h.at(0)), '\\text{si se puede calcular}'], [h.go(h.at(1)), '\\text{si da error}']]),
  IFNA: (h) => cases([[h.go(h.at(0)), '\\text{si lo encuentra}'], [h.go(h.at(1)), '\\text{si no lo encuentra}']]),
  IFS: (h) => {
    const rows: [string, string][] = [];
    for (let i = 0; i + 1 < h.args.length; i += 2) {
      const c = h.args[i];
      rows.push([h.go(h.args[i + 1]), c.t === 'bool' && c.v ? '\\text{si no}' : `\\text{si } ${h.go(c)}`]);
    }
    return cases(rows);
  },
  SWITCH: (h) => {
    const e = h.go(h.at(0));
    const rows: [string, string][] = [];
    let i = 1;
    for (; i + 1 < h.args.length; i += 2) rows.push([h.go(h.args[i + 1]), `\\text{si } ${e} = ${h.go(h.args[i])}`]);
    if (i < h.args.length) rows.push([h.go(h.args[i]), '\\text{si no}']);
    return cases(rows);
  },
  AND: connective('\\land', 'AND'),
  OR: connective('\\lor', 'OR'),
  XOR: connective('\\oplus', 'XOR'),
  NOT: (h) => `\\lnot ${atomic(h.at(0)) || h.at(0).t === 'par' || h.at(0).t === 'fn' ? h.go(h.at(0)) : `\\left(${h.go(h.at(0))}\\right)`}`,

  // Trigonometry and logarithms, with the Spanish names textbooks use here (sen, tg).
  SIN: apply('\\operatorname{sen}'),
  COS: apply('\\cos'),
  TAN: apply('\\operatorname{tg}'),
  COT: apply('\\operatorname{cotg}'),
  SEC: apply('\\sec'),
  CSC: apply('\\operatorname{cosec}'),
  ASIN: apply('\\operatorname{arcsen}'),
  ACOS: apply('\\arccos'),
  ATAN: apply('\\operatorname{arctg}'),
  ACOT: apply('\\operatorname{arccotg}'),
  // ATAN2(x; y) is the angle of the point (x, y): arctg(y / x) in the right quadrant.
  ATAN2: (h) => `\\operatorname{arctg}\\frac{${h.inner(h.at(1))}}{${h.inner(h.at(0))}}`,
  SINH: apply('\\operatorname{senh}'),
  COSH: apply('\\cosh'),
  TANH: apply('\\operatorname{tgh}'),
  COTH: apply('\\coth'),
  ASINH: apply('\\operatorname{arcsenh}'),
  ACOSH: apply('\\operatorname{arccosh}'),
  ATANH: apply('\\operatorname{arctgh}'),
  LN: apply('\\ln'),
  LOG10: apply('\\log_{10}'),
  LOG: (h) => apply(`\\log_{${h.args[1] ? h.inner(h.args[1]) : '10'}}`)(h),
  DEGREES: (h) => `${h.wrap(h.at(0))} \\cdot \\frac{180^\\circ}{\\pi}`,
  RADIANS: (h) => `${h.wrap(h.at(0))} \\cdot \\frac{\\pi}{180^\\circ}`,
  SIGN: apply('\\operatorname{sgn}'),
  SQRTPI: (h) => `\\sqrt{${h.wrap(h.at(0))}\\,\\pi}`,
  FACTDOUBLE: (h) => `${h.base(h.at(0))}!!`,
  PERMUT: (h) => `\\frac{${h.base(h.at(0))}!}{\\left(${h.go(h.at(0))} - ${h.go(h.at(1))}\\right)!}`,

  // Aggregates: Σ, ∏, the mean as x̄, the median as x̃, Σ with a condition.
  SUM: (h) => (h.args.length === 1 ? `\\sum ${h.go(h.args[0])}` : h.args.map(h.go).join(' + ')),
  PRODUCT: (h) => (h.args.length === 1 ? `\\prod ${h.go(h.args[0])}` : h.args.map(h.wrap).join(' \\cdot ')),
  SUMSQ: (h) => (h.args.length === 1 ? `\\sum ${h.base(h.args[0])}^{2}` : h.args.map((a) => `${h.base(a)}^{2}`).join(' + ')),
  AVERAGE: (h) => `\\overline{${h.args.map(h.go).join(',\\ ')}}`,
  MEDIAN: (h) => `\\widetilde{${h.args.map(h.go).join(',\\ ')}}`,
  MAX: ofList('\\max'),
  MIN: ofList('\\min'),
  MAXA: ofList('\\max'),
  MINA: ofList('\\min'),
  SUMIF: (h) => `\\sum_{${h.go(h.at(0))} ${criterion(h, h.args[1])}} ${h.go(h.args[2] ?? h.at(0))}`,
  COUNTIF: (h) => `\\#\\left\\{${h.go(h.at(0))} ${criterion(h, h.args[1])}\\right\\}`,
  AVERAGEIF: (h) => `\\overline{${h.go(h.args[2] ?? h.at(0))}}_{\\,${h.go(h.at(0))} ${criterion(h, h.args[1])}}`,

  // Rounding: ⌈x⌉, ⌊x⌋, and rounding to n digits.
  ROUND: (h) => `\\operatorname{red}_{${h.inner(h.args[1] ?? { t: 'num', v: 0, src: '0' })}}\\left(${h.go(h.at(0))}\\right)`,
  ROUNDUP: (h) => `\\left\\lceil ${h.go(h.at(0))} \\right\\rceil_{${h.inner(h.args[1] ?? { t: 'num', v: 0, src: '0' })}}`,
  ROUNDDOWN: (h) => `\\left\\lfloor ${h.go(h.at(0))} \\right\\rfloor_{${h.inner(h.args[1] ?? { t: 'num', v: 0, src: '0' })}}`,
  INT: (h) => `\\left\\lfloor ${h.go(h.at(0))} \\right\\rfloor`,
  TRUNC: (h) => `\\operatorname{trunc}${h.args[1] ? `_{${h.inner(h.args[1])}}` : ''}\\left(${h.go(h.at(0))}\\right)`,
  CEILING: (h) => multiple(h, 'lceil', 'rceil'),
  'CEILING.MATH': (h) => multiple(h, 'lceil', 'rceil'),
  'CEILING.PRECISE': (h) => multiple(h, 'lceil', 'rceil'),
  FLOOR: (h) => multiple(h, 'lfloor', 'rfloor'),
  'FLOOR.MATH': (h) => multiple(h, 'lfloor', 'rfloor'),
  'FLOOR.PRECISE': (h) => multiple(h, 'lfloor', 'rfloor'),
  MROUND: (h) => `${h.wrap(h.at(1))} \\left[ \\frac{${h.inner(h.at(0))}}{${h.inner(h.at(1))}} \\right]`,

  // Numbers: p ∈ ℙ, 2 ∣ n, the divisors of n.
  ISPRIME: (h) => `${h.wrap(h.at(0))} \\in \\mathbb{P}`,
  ISEVEN: (h) => `2 \\mid ${h.wrap(h.at(0))}`,
  ISODD: (h) => `2 \\nmid ${h.wrap(h.at(0))}`,
  ISPERFECT: (h) => `\\sigma\\left(${h.go(h.at(0))}\\right) = 2${h.wrap(h.at(0))}`,
  DIVISORS: (h) => `\\left\\{ d : d \\mid ${h.wrap(h.at(0))} \\right\\}`,

  // Statistics: s, σ, s², σ², r, the fitted value ŷ.
  STDEV: ofList('s'),
  'STDEV.S': ofList('s'),
  STDEVA: ofList('s'),
  'STDEV.P': ofList('\\sigma'),
  STDEVP: ofList('\\sigma'),
  VAR: ofList('s^{2}'),
  'VAR.S': ofList('s^{2}'),
  'VAR.P': ofList('\\sigma^{2}'),
  VARP: ofList('\\sigma^{2}'),
  CORREL: ofList('r'),
  PEARSON: ofList('r'),
  RSQ: ofList('r^{2}'),
  // PENDIENTE(y; x) and INTERSECCION.EJE(y; x): the m and b of the line y = m x + b.
  SLOPE: (h) => `m_{${h.go(h.at(0))} \\sim ${h.go(h.at(1))}}`,
  INTERCEPT: (h) => `b_{${h.go(h.at(0))} \\sim ${h.go(h.at(1))}}`,
  FORECAST: (h) => `\\hat{y}\\left(${h.go(h.at(0))}\\right)`,
  'FORECAST.LINEAR': (h) => `\\hat{y}\\left(${h.go(h.at(0))}\\right)`,
  TREND: (h) => `\\hat{y}\\left(${h.go(h.args[2] ?? h.at(1))}\\right)`,

  // The hydrogen atom, as a physics course writes it: R_{n,l}(r), ψ_{n,l,m}(x, y, z), E_n.
  HRADIAL: (h) => `R_{${h.inner(h.at(0))},${h.inner(h.at(1))}}\\left(${h.go(h.at(2))}\\right)`,
  HPSI: (h) => `\\psi_{${h.args.slice(0, 3).map(h.inner).join(',')}}\\left(${h.args.slice(3).map(h.go).join(',\\ ')}\\right)`,
  HENERGY: (h) => `E_{${h.inner(h.at(0))}}`,
};

/** CEILING(x; m) as m⌈x/m⌉ (⌈x⌉ without m). */
function multiple(h: Writing, open: string, close: string): string {
  const x = h.at(0), m = h.args[1];
  return m ? `${h.wrap(m)} \\left\\${open} \\frac{${h.inner(x)}}{${h.inner(m)}} \\right\\${close}` : `\\left\\${open} ${h.go(x)} \\right\\${close}`;
}

/** A linear system A·x = b, or the augmented matrix [A|b]. */
function system(h: Writing): string {
  return h.args.length > 1 ? `${h.go(h.args[0])}\\,\\boldsymbol{x} = ${h.go(h.args[1])}` : `\\left[${h.go(h.args[0])}\\right]`;
}
