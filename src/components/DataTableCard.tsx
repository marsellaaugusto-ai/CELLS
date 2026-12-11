import { useState } from 'react';
import { rectLabel, toKey, type Rect } from '../model/address';
import { dataTable } from '../engine/dataTable';
import type { Sheet, Workbook } from '../model/types';
import type { Edit } from '../state/workbook';
import { Card } from './ui';

// Explorar → Tabla de sensibilidad: the results of a model for a list of values of one input
// (or a grid of two), written in the table in one step. Like Excel's data table, but the answers
// are values: pressing Calcular again brings them up to date.

const cellKey = (text: string) => {
  const m = /^\s*\$?([A-Za-z]{1,3})\$?(\d+)\s*$/.exec(text);
  return m ? `${m[1].toUpperCase()}${m[2]}` : null;
};

export function DataTableCard({ wb, sheet, rect, edit }: { wb: Workbook; sheet: Sheet; rect: Rect; edit(e: Edit): void }) {
  const [rowInput, setRowInput] = useState('');
  const [colInput, setColInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const run = () => {
    const row = rowInput.trim() ? cellKey(rowInput) : undefined;
    const col = colInput.trim() ? cellKey(colInput) : undefined;
    if (row === null || col === null) return setMsg('Escribí las celdas de entrada como B2.');
    const r = dataTable(wb, { sheetId: sheet.id, rect, rowInput: row, colInput: col });
    if (!r.ok) return setMsg(r.why);
    const rows: string[][] = [];
    const keys = new Map(r.cells.map((c) => [c.key, c.value]));
    // The answers as one paste over the inside of the table (one undo).
    const inner = { r0: rect.r0 + 1, c0: rect.c0 + 1 };
    for (let rr = inner.r0; rr <= rect.r1; rr++) {
      const line: string[] = [];
      for (let cc = inner.c0; cc <= rect.c1; cc++) {
        const key = toKey(rr, cc);
        const v = keys.get(key);
        line.push(v === undefined ? sheet.cells[key]?.raw ?? '' : typeof v === 'number' ? String(v) : v === null ? '' : typeof v === 'object' ? '' : String(v));
      }
      rows.push(line);
    }
    edit({ type: 'paste', sheetId: sheet.id, r: inner.r0, c: inner.c0, rows });
    setMsg(`Listo: ${r.cells.length} resultados en ${rectLabel(rect)} (${r.runs} recálculos). Si cambiás el modelo, tocá Calcular de nuevo.`);
  };
  return (
    <Card title="Tabla de sensibilidad">
      <p>
        Cómo cambia un resultado (el VAN, la cuota) con una o dos entradas (la tasa, el plazo). Seleccioná la tabla: con dos
        entradas, la fórmula del resultado en la esquina, los valores de una arriba y los de la otra a la izquierda; con una, sus
        valores en la primera columna y las fórmulas en la primera fila.
      </p>
      <div className="seek-grid">
        <label>
          Valores de arriba van a
          <input className="field" placeholder="B2 (opcional)" aria-label="Celda de entrada de la fila" value={rowInput} onChange={(e) => setRowInput(e.target.value)} />
        </label>
        <label>
          Valores de la izquierda van a
          <input className="field" placeholder="B1 (opcional)" aria-label="Celda de entrada de la columna" value={colInput} onChange={(e) => setColInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} />
        </label>
      </div>
      <button type="button" className="pill" style={{ alignSelf: 'flex-start' }} onClick={run}>
        Calcular con {rectLabel(rect)}
      </button>
      {msg && <p role="status">{msg}</p>}
    </Card>
  );
}
