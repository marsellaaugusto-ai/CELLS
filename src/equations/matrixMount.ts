// A whole matrix drawn with motor-esquemas: one card for the matrix, with its equation and its
// values as a grid, and the matrices (and loose cells) it is made from as pills with their grids
// and sizes. The «whole matrix» view of the cell diagram.

import { crearEscena, simboloCells, txt, type Configuracion, type Dato, type DatosTarjeta, type Matriz } from '../vendor/motor-esquemas';
import '../vendor/motor-esquemas/estilos';
import type { Value, Workbook } from '../model/types';
import { toKey } from '../model/address';
import { elementSources, matrixValues, type Matrix } from './matrixModel';
import { dims } from './matrixGrid';
import { formulaNode, plainSymbol } from './levelMount';
import type { TexStyle } from '../notation/tex';

const KIND: Record<Matrix['kind'], string> = {
  formula: 'fórmula matricial',
  assembled: 'armada celda por celda',
  field: 'una fórmula copiada en todo el bloque',
};

/** The matrices a matrix is made from, over all its entries (with how many entries read each). */
export function matrixInputs(wb: Workbook, ms: Matrix[], m: Matrix): { matrices: Matrix[]; loose: string[] } {
  const sheet = wb.sheets.find((s) => s.id === m.sheetId)!;
  const found = new Set<Matrix>(), loose = new Set<string>();
  for (let r = m.rect.r0; r <= m.rect.r1; r++)
    for (let c = m.rect.c0; c <= m.rect.c1; c++) {
      const v = elementSources(sheet, ms, toKey(r, c));
      for (const s of v?.sources ?? []) {
        if (s.matrix && s.matrix !== m) found.add(s.matrix);
        if (!s.matrix) s.cells.forEach((k) => loose.add(k));
      }
      if (m.kind === 'formula') return { matrices: [...found], loose: [...loose] }; // one formula: the first entry says it all
    }
  return { matrices: [...found], loose: [...loose].slice(0, 12) };
}

/** A matrix's numbers as the engine takes them (an empty or text entry: 0, said in its help). */
const grid = (values: Record<string, Record<string, Value>>, m: Matrix): Matriz => matrixValues(values, m).map((r) => r.map((x) => x ?? 0));

export function mountMatrix(
  slot: HTMLElement,
  wb: Workbook,
  values: Record<string, Record<string, Value>>,
  ms: Matrix[],
  m: Matrix,
  look: Partial<Configuracion> & { theme?: 'light' | 'dark' },
  _style: TexStyle = 'libro', // eslint-disable-line @typescript-eslint/no-unused-vars
): () => void {
  const { matrices, loose } = matrixInputs(wb, ms, m);
  const vals = values[m.sheetId] ?? {};
  const datos: Dato[] = [
    ...matrices.map((x) => ({ id: x.id, simbolo: simboloCells(plainSymbol(x.symbol)), valor: grid(values, x), ayuda: `${x.label} · ${x.range} · ${dims(x.rows, x.cols)}` })),
    ...loose.map((k) => {
      const v = vals[k];
      return { id: `cell:${k}`, simbolo: txt(k), valor: typeof v === 'number' ? v : String(v ?? '') };
    }),
  ];
  const symbol = simboloCells(plainSymbol(m.symbol));
  const card: DatosTarjeta = {
    id: m.id,
    titulo: `${m.label || m.range} · ${dims(m.rows, m.cols)} · ${KIND[m.kind]}`,
    codigo: m.range,
    color: 'c0',
    entradas: [...matrices.map((x) => ({ de: x.id, simbolo: simboloCells(plainSymbol(x.symbol)) })), ...loose.map((k) => ({ de: `cell:${k}`, simbolo: txt(k) }))],
    // One formula: the engine writes its symbol and the matrices it reads; assembled or a field: what it is made from.
    ecuacion: (m.kind === 'formula' && m.anchor ? formulaNode(wb, values, m.sheetId, m.anchor) : null) ?? txt(m.kind === 'formula' ? (m.anchor ? `${m.anchor} · fórmula matricial` : m.range) : `armada con ${[...matrices.map((x) => plainSymbol(x.symbol)), ...loose].join(', ') || 'números'}`),
    resultado: { simbolo: symbol, valor: grid(values, m) },
  };
  const { theme, ...cfg } = look;
  const escena = crearEscena({ datos, tarjetas: [card] }, { ...cfg, pieles: ['r2', 'r3'], tema: theme === 'dark' ? 'oscuro' : 'claro', desplazar: false, recalcular: false });
  slot.replaceChildren(escena.raiz);
  // The engine finishes its drawing (measures, wires) once `listo` is asked for.
  void escena.listo;
  return () => escena.raiz.remove();
}
