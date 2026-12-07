import type { Node } from '../equations/parse';
import { rectOfRange } from './pieces';

// Matrices in the notation. A range read as a whole matrix (the argument of MINVERSA, MMULT,
// TRANSPONER, MDETERM, or any block of several rows and columns) is written in bold, the way
// textbooks write matrices and vectors: K·u = F, A⁻¹, Bᵀ. The cell that spills a matrix stands
// for the whole matrix too, so its equation reads  X = A⁻¹·B  and not  E1 = …

/** Functions whose arguments are whole matrices. */
const MATRIX_FUNCTIONS = new Set([
  'MMULT', 'MINVERSE', 'TRANSPOSE', 'MDETERM', 'MRANK', 'MNULLITY', 'MTRACE', 'MNORM', 'MPOWER', 'RREF', 'NULLSPACE',
  'EIGENVALUES', 'EIGENVECTORS', 'CHARPOLY', 'MINPOLY', 'JORDAN', 'SIGNATURE',
  'ISSYMMETRIC', 'ISINVERTIBLE', 'ISORTHOGONAL', 'ISDIAGONALIZABLE', 'ISPOSDEF',
  'CONICTYPE', 'CONICCENTER', 'CONICREDUCED', 'SYSTEMTYPE', 'SOLVE',
  'GAUSSSTEPS', 'GAUSSSTEP', 'GAUSSOP', 'LUDECOMP', 'QRDECOMP', 'CHOLESKY', 'SVD', 'SINGULARVALUES', 'GRAMSCHMIDT', 'LEASTSQUARES',
  'DOT', 'CROSS', 'VECANGLE', 'PROJECT', 'ITERATE', 'STEADYSTATE',
]);

/** The range nodes of a formula that stand for a whole matrix (or vector). */
export function matrixRanges(tree: Node): Set<Node> {
  const out = new Set<Node>();
  const visit = (n: Node, inMatrixFn: boolean) => {
    if (n.t === 'range') {
      const r = rectOfRange(n);
      if (inMatrixFn || (r.r0 !== r.r1 && r.c0 !== r.c1)) out.add(n);
      return;
    }
    if (n.t === 'fn') n.args.forEach((a) => visit(a, MATRIX_FUNCTIONS.has(n.f)));
    else if (n.t === 'op') [n.a, n.b].forEach((x) => visit(x, inMatrixFn));
    else if (n.t === 'neg' || n.t === 'par' || n.t === 'pct') visit(n.a, inMatrixFn);
  };
  visit(tree, false);
  return out;
}

/** A name written as a matrix: bold, keeping any subscript (K_{glob} → 𝐊_glob). */
export function asMatrix(tex: string): string {
  // An address (\mathrm{[A1:C3]}, \mathrm{E}): bold upright, since \boldsymbol leaves \mathrm thin.
  if (tex.startsWith('\\mathrm{')) return `\\mathbf{${tex.slice(8)}`;
  const sub = /^\{?(.*?)\}?(_\{.*\})$/.exec(tex);
  return sub ? `\\boldsymbol{${sub[1]}}${sub[2]}` : `\\boldsymbol{${tex}}`;
}
