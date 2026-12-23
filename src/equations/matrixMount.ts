// A whole matrix drawn with motor-esquemas: one card for the matrix, with its equation and its
// values as a grid, and the matrices (and loose cells) it is made from as pills with their grids
// and sizes. The «whole matrix» view of the cell diagram.

import '../vendor/motor-esquemas/esquema.css';
import { crearEsquema, type DefDato, type DefTarjeta } from '../vendor/motor-esquemas';
import { loadKatex, texToHtml } from '../notation/katex';
import type { Value, Workbook } from '../model/types';
import { toKey } from '../model/address';
import { cellEquation } from './levels';
import { elementSources, matrixValues, type Matrix } from './matrixModel';
import { dims, gridHtml } from './matrixGrid';
import type { MotorLook } from './motorMount';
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

export function mountMatrix(slot: HTMLElement, wb: Workbook, values: Record<string, Record<string, Value>>, ms: Matrix[], m: Matrix, look: MotorLook, style: TexStyle = 'libro'): () => void {
  const box = document.createElement('div');
  box.className = 'cm-diagram';
  slot.replaceChildren(box);
  let gone = false;
  void (async () => {
    const katex = await loadKatex();
    if (gone) return;
    const tex = (t: string) => texToHtml(katex, t, false);
    const { matrices, loose } = matrixInputs(wb, ms, m);
    const first = m.anchor ?? `${m.range.split(':')[0]}`;
    const eq = cellEquation(wb, values, m.sheetId, first, style);
    const vals = values[m.sheetId] ?? {};
    const datos: DefDato[] = [
      ...matrices.map((x) => {
        const el = document.createElement('span');
        el.className = 'cm-dato cm-matrix-pill';
        el.innerHTML = `<span class="cm-matrix-name">${tex(x.symbol)}<small>${dims(x.rows, x.cols)}</small></span>${gridHtml(matrixValues(values, x), { maxNumbers: 6 })}`;
        return { id: x.id, el, ayuda: `${x.label} · ${x.range}` };
      }),
      ...loose.map((k) => {
        const el = document.createElement('span');
        el.className = 'cm-dato';
        const v = vals[k];
        el.innerHTML = `<b>${k}</b><span class="cm-eq">=</span><b class="cm-val">${typeof v === 'number' ? v.toLocaleString('es-AR', { maximumFractionDigits: 4 }) : String(v ?? '')}</b>`;
        return { id: `cell:${k}`, el };
      }),
    ];
    const ec = document.createElement('span');
    ec.className = 'cm-ec';
    if (m.kind === 'formula') ec.innerHTML = tex(eq ? `\\displaystyle ${m.symbol} = ${eq.tex}` : m.symbol);
    else {
      // Assembled or a field: no one formula for the whole matrix. Say what it is made from,
      // and give one entry's equation as an example.
      const from = matrices.map((x) => x.symbol).join(',\\ ');
      const head = from ? `${m.symbol} \\leftarrow ${from}` : m.symbol;
      ec.innerHTML = `<div>${tex(`\\displaystyle ${head}`)}</div>${eq ? `<div class="cm-example">por ejemplo ${tex(`${eq.symbol} = ${eq.tex}`)}</div>` : ''}`;
    }
    const res = document.createElement('span');
    res.className = 'cm-res';
    res.innerHTML = gridHtml(matrixValues(values, m), { maxNumbers: 8 });
    const card: DefTarjeta = {
      id: m.id,
      titulo: `${m.label || m.range} · ${dims(m.rows, m.cols)} · ${KIND[m.kind]}`,
      codigo: m.range,
      entradas: [...matrices.map((x) => ({ id: x.id, html: `${tex(x.symbol)} <small>${dims(x.rows, x.cols)}</small>` })), ...loose.map((k) => ({ id: `cell:${k}`, html: k }))],
      ecuacion: ec,
      resultado: res,
      salida: tex(m.symbol),
    };
    const esq = crearEsquema(datos, [card], { piel: look.piel, modo: look.modo, division: look.division, clase: 'cm-esquema' });
    box.append(esq.el);
  })();
  return () => {
    gone = true;
    box.remove();
  };
}
