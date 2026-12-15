import { rectLabel, type Rect } from '../model/address';
import { filterExtent, filteredRows, filterFor, type AutoFilter } from '../model/autoFilter';
import type { Sheet, Value } from '../model/types';
import type { Edit } from '../state/workbook';
import { Card } from './ui';

// Datos → Filtros: puts the ▾ buttons on a block's header row, says how many rows are seen,
// and shows every row again or takes the filters away. Each column is filtered from its ▾.

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  rect: Rect;
  edit(e: Edit): void;
}

export function FiltersCard({ sheet, values, rect, edit }: Props) {
  const f = sheet.layout?.autoFilter;
  const save = (next: AutoFilter | undefined) => edit({ type: 'layout', sheetId: sheet.id, patch: { autoFilter: next } });

  if (!f) {
    const next = filterFor(sheet, values, rect);
    return (
      <Card title="Filtros">
        <button type="button" className="pill" onClick={() => save(next)}>
          Poner filtros en {rectLabel(next.ref)}
        </button>
        <p>
          Cada título de la fila {next.ref.r0 + 1} recibe un botón ▾ para ordenar y elegir qué valores se ven. Atajo: <kbd>Ctrl</kbd>+<kbd>Mayús</kbd>+<kbd>L</kbd>.
        </p>
      </Card>
    );
  }
  const ext = filterExtent(sheet, values, f);
  const total = ext.r1 - ext.r0;
  const hidden = filteredRows(sheet, values, f).size;
  const active = Object.keys(f.cols ?? {}).length;
  return (
    <Card title="Filtros" cell={rectLabel(ext)} join=" en ">
      <p role="status" className="af-count-line">
        {active ? `Se ven ${total - hidden} de ${total} filas (filtran ${active} ${active === 1 ? 'columna' : 'columnas'}).` : `Se ven las ${total} filas.`}
      </p>
      <div className="row">
        <button type="button" className="pill" disabled={!active} onClick={() => save({ ref: f.ref })}>
          Mostrar todo
        </button>
        <button type="button" className="pill" onClick={() => save(undefined)}>
          Quitar filtros
        </button>
      </div>
    </Card>
  );
}
