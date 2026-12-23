import { useMemo } from 'react';
import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { parseKey } from '../model/address';
import { elementSources, matrixValues, sheetMatrices, type ElementView, type Matrix } from '../equations/matrixModel';
import { dims, gridHtml, type Mark } from '../equations/matrixGrid';
import { texToPlain } from '../equations/names';

const KIND: Record<Matrix['kind'], string> = {
  formula: 'escrita por una fórmula matricial',
  assembled: 'armada celda por celda',
  field: 'bloque con una fórmula copiada (un campo)',
};
const HOW: Record<string, string> = { fila: 'la fila', columna: 'la columna', traspuesta: 'la entrada traspuesta', celdas: 'las celdas', toda: 'toda la matriz' };

/** The matrices of a sheet and the entry at a cell, kept while the book stays the same. */
export function useMatrixView(wb: Workbook, evaluation: Evaluation, sheetId: string, key: string): { ms: Matrix[]; view: ElementView | null } {
  const sheet = wb.sheets.find((s) => s.id === sheetId);
  const ms = useMemo(() => (sheet ? sheetMatrices(wb, evaluation.values, evaluation.spills, sheet) : []), [wb, evaluation, sheet]);
  const view = useMemo(() => (sheet ? elementSources(sheet, ms, key) : null), [sheet, ms, key]);
  return { ms, view };
}

const plain = (tex: string) => texToPlain(tex.replace(/\\(boldsymbol|mathbf)\{/g, '{'));

/** Marks of some cells inside a matrix, by "i,j". */
function marksOf(m: Matrix, cells: string[], mark: Mark, into = new Map<string, Mark>()) {
  for (const k of cells) {
    const { r, c } = parseKey(k);
    into.set(`${r - m.rect.r0 + 1},${c - m.rect.c0 + 1}`, mark);
  }
  return into;
}

/**
 * Over the cell diagram, when the cell is an entry of a matrix: the matrix with the entry marked,
 * and the matrices it comes from with their cells marked (the row and column of an MMULT, the
 * entries of k₁ and k₂ that add up, the neighbours of a stencil). A button shows the whole matrix.
 */
export function MatrixStrip({ evaluation, view, whole, setWhole }: { evaluation: Evaluation; view: ElementView; whole: boolean; setWhole(v: boolean): void }) {
  const m = view.matrix;
  const name = plain(m.symbol);
  const own = marksOf(m, [], 'self');
  own.set(`${view.i},${view.j}`, 'self');
  const fromSelf = view.sources.filter((s) => s.matrix === m);
  fromSelf.forEach((s) => marksOf(m, s.cells, 'a', own));
  own.set(`${view.i},${view.j}`, 'self');
  const big = Math.max(m.rows, m.cols) > 12;
  const others = view.sources.filter((s) => s.matrix && s.matrix !== m);
  const loose = view.sources.filter((s) => !s.matrix);
  return (
    <div className="matrix-strip" aria-label="Matriz de la celda">
      <div className="matrix-head">
        <b>{whole ? name : `${name}${view.i},${view.j}`}</b>
        <span>
          {whole ? `${name} ${dims(m.rows, m.cols)} · ${m.range} · ${KIND[m.kind]}` : `entrada (${view.i}, ${view.j}) de ${name} ${dims(m.rows, m.cols)} · ${KIND[m.kind]}`}
        </span>
        <button type="button" className="pill" aria-pressed={whole} onClick={() => setWhole(!whole)}>
          {whole ? 'Ver la entrada' : 'Ver toda la matriz'}
        </button>
      </div>
      {!whole && (
        <div className="matrix-grids">
          <figure>
            <figcaption>
              {name} · dónde está{fromSelf.length ? ' y los vecinos que usa' : ''}
            </figcaption>
            <div dangerouslySetInnerHTML={{ __html: gridHtml(matrixValues(evaluation.values, m), { marks: own, around: big ? { i: view.i, j: view.j, radius: 4 } : undefined }) }} />
          </figure>
          {others.map((s, k) => {
            const mx = s.matrix!;
            const marks = marksOf(mx, s.cells, k % 2 ? 'b' : 'a');
            const bigX = Math.max(mx.rows, mx.cols) > 12;
            const first = parseKey(s.cells[0] ?? mx.range.split(':')[0]);
            return (
              <figure key={mx.id + s.how}>
                <figcaption>
                  {plain(mx.symbol)} {dims(mx.rows, mx.cols)} · {HOW[s.how]}
                </figcaption>
                <div dangerouslySetInnerHTML={{ __html: gridHtml(matrixValues(evaluation.values, mx), { marks, around: bigX ? { i: first.r - mx.rect.r0 + 1, j: first.c - mx.rect.c0 + 1, radius: 4 } : undefined }) }} />
              </figure>
            );
          })}
          {loose.length > 0 && (
            <figure>
              <figcaption>otras celdas</figcaption>
              <div className="matrix-loose">{loose.flatMap((s) => s.cells).slice(0, 12).join(', ')}</div>
            </figure>
          )}
        </div>
      )}
    </div>
  );
}
