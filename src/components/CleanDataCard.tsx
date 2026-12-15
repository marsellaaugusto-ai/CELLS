import { useState } from 'react';
import { colName, rectLabel, toKey, type Rect } from '../model/address';
import { removeDuplicates, splitColumn } from '../model/cleanData';
import type { Sheet, Value } from '../model/types';
import type { Edit } from '../state/workbook';
import { ask, notify } from './Notices';
import { Card } from './ui';

// Datos → Limpiar datos: Quitar duplicados and Texto en columnas on the selected block.

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  rect: Rect;
  edit(e: Edit): void;
}

const SEPS = [
  { id: ',', label: 'Coma' },
  { id: ';', label: 'Punto y coma' },
  { id: '\t', label: 'Tabulación' },
  { id: ' ', label: 'Espacio' },
  { id: 'other', label: 'Otro' },
];

export function CleanDataCard({ sheet, values, rect, edit }: Props) {
  const [header, setHeader] = useState(true);
  // Columns left out of the comparison (all count by default).
  const [skip, setSkip] = useState<number[]>([]);
  const [sep, setSep] = useState(';');
  const [other, setOther] = useState('');
  const [merge, setMerge] = useState(false);
  const rows = rect.r1 - rect.r0 + 1;
  const cols = Array.from({ length: Math.min(rect.c1 - rect.c0 + 1, 26) }, (_, i) => rect.c0 + i);
  const title = (c: number) => {
    const v = header ? values[toKey(rect.r0, c)] : null;
    return typeof v === 'string' && v.trim() ? `${colName(c)} · ${v.trim().slice(0, 18)}` : `Columna ${colName(c)}`;
  };
  const on = cols.filter((c) => !skip.includes(c));

  const dedupe = () => {
    const out = removeDuplicates(sheet, values, rect, on, header);
    if (!out.removed) return notify('No hay filas repetidas en la selección.');
    edit({ type: 'replaceRect', sheetId: sheet.id, rect, cells: out.cells });
    notify(`Se ${out.removed === 1 ? 'quitó 1 fila repetida' : `quitaron ${out.removed} filas repetidas`}; quedan ${out.kept}.`);
  };

  const separator = sep === 'other' ? other : sep;
  const split = async () => {
    const out = splitColumn(sheet, rect, separator, merge);
    if (out.width < 2) return notify('Ninguna celda tiene ese separador.');
    if (out.covered.length && !(await ask(`Se van a reemplazar ${out.covered.length === 1 ? 'la celda' : `${out.covered.length} celdas`} ${out.covered.slice(0, 6).join(', ')}${out.covered.length > 6 ? '…' : ''}.`, 'Reemplazar'))) return;
    edit({ type: 'paste', sheetId: sheet.id, r: rect.r0, c: rect.c0, rows: out.rows });
    notify(`Separado en ${out.width} columnas.`);
  };
  const oneCol = rect.c0 === rect.c1;

  return (
    <Card title="Limpiar datos" cell={rectLabel(rect)} join=" de ">
      <h4 className="clean-head">Quitar duplicados</h4>
      <label className="check">
        <input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /> La primera fila son títulos
      </label>
      {cols.length > 1 && (
        <fieldset className="clean-cols">
          <legend>Comparar por</legend>
          {cols.map((c) => (
            <label key={c} className="check">
              <input type="checkbox" checked={!skip.includes(c)} onChange={(e) => setSkip(e.target.checked ? skip.filter((x) => x !== c) : [...skip, c])} /> {title(c)}
            </label>
          ))}
        </fieldset>
      )}
      <button type="button" className="pill" disabled={rows < 2 || !on.length} onClick={dedupe}>
        Quitar duplicados
      </button>
      <p>{rows < 2 ? 'Seleccioná una tabla de varias filas.' : 'Deja la primera de cada fila repetida y sube las demás. Mayúsculas y minúsculas cuentan igual.'}</p>

      <h4 className="clean-head">Texto en columnas</h4>
      <div className="row">
        <label>
          Separador{' '}
          <select className="field" aria-label="Separador" value={sep} onChange={(e) => setSep(e.target.value)}>
            {SEPS.map((s) => (
              <option key={s.label} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {sep === 'other' && <input className="field" aria-label="Otro separador" maxLength={5} value={other} onChange={(e) => setOther(e.target.value)} style={{ width: 70 }} />}
      </div>
      <label className="check">
        <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} /> Separadores seguidos cuentan como uno
      </label>
      <button type="button" className="pill" disabled={!oneCol || !separator} onClick={split}>
        Separar en columnas
      </button>
      <p>{oneCol ? 'Corta cada celda donde está el separador y pone las partes a la derecha.' : 'Seleccioná una sola columna.'}</p>
    </Card>
  );
}
