import { colName, rectLabel, type Rect } from '../model/address';
import type { Sheet } from '../model/types';
import type { Edit } from '../state/workbook';
import { ContextMenu } from './ContextMenu';

// The right-click menu of the sheet, as in Excel and Sheets: cut, copy and paste; insert and
// delete rows or columns (all the formulas of the book follow); clear, sort, group and format.
// On a row number or a column letter it shows only what applies to whole rows or columns.

export type MenuOn = 'cell' | 'row' | 'col';

export interface CellMenuProps {
  x: number;
  y: number;
  on: MenuOn;
  sheet: Sheet;
  rect: Rect;
  edit(e: Edit): void;
  onClose(): void;
  copy(cut: boolean): void;
  paste(): void;
  clear(): void;
  group(): void;
  format(): void;
  /** The active cell as a slider: none (it can become one), stopped, or playing. */
  slider: 'none' | 'stopped' | 'playing' | null;
  onSlider(action: 'make' | 'remove' | 'toggle'): void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Inserts or deletes whole rows/columns: `at` and `count` from the selection. */
export function structureEdit(sheet: Sheet, rect: Rect, axis: 'row' | 'col', kind: 'insert' | 'delete', where: 'before' | 'after' = 'before'): Edit {
  const [a, b] = axis === 'row' ? [rect.r0, rect.r1] : [rect.c0, rect.c1];
  return { type: 'structure', sheetId: sheet.id, axis, kind, at: kind === 'insert' && where === 'after' ? b + 1 : a, count: b - a + 1 };
}

export function CellMenu({ x, y, on, sheet, rect, edit, onClose, copy, paste, clear, group, format, slider, onSlider }: CellMenuProps) {
  const rows = rect.r1 - rect.r0 + 1, cols = rect.c1 - rect.c0 + 1;
  const rowWords = rows === 1 ? `la fila ${rect.r0 + 1}` : `las filas ${rect.r0 + 1} a ${rect.r1 + 1}`;
  const colWords = cols === 1 ? `la columna ${colName(rect.c0)}` : `las columnas ${colName(rect.c0)} a ${colName(rect.c1)}`;
  const run = (e: Edit) => edit(e);
  return (
    <ContextMenu x={x} y={y} onClose={onClose}>
      <button type="button" onClick={() => copy(true)}>Cortar <kbd>Ctrl+X</kbd></button>
      <button type="button" onClick={() => copy(false)}>Copiar <kbd>Ctrl+C</kbd></button>
      <button type="button" onClick={paste}>Pegar <kbd>Ctrl+V</kbd></button>
      <hr />
      {on !== 'col' && (
        <>
          <button type="button" onClick={() => run(structureEdit(sheet, rect, 'row', 'insert', 'before'))}>Insertar {plural(rows, 'fila', 'filas')} arriba</button>
          <button type="button" onClick={() => run(structureEdit(sheet, rect, 'row', 'insert', 'after'))}>Insertar {plural(rows, 'fila', 'filas')} abajo</button>
        </>
      )}
      {on !== 'row' && (
        <>
          <button type="button" onClick={() => run(structureEdit(sheet, rect, 'col', 'insert', 'before'))}>Insertar {plural(cols, 'columna', 'columnas')} a la izquierda</button>
          <button type="button" onClick={() => run(structureEdit(sheet, rect, 'col', 'insert', 'after'))}>Insertar {plural(cols, 'columna', 'columnas')} a la derecha</button>
        </>
      )}
      {on !== 'col' && <button type="button" onClick={() => run(structureEdit(sheet, rect, 'row', 'delete'))}>Eliminar {rowWords}</button>}
      {on !== 'row' && <button type="button" onClick={() => run(structureEdit(sheet, rect, 'col', 'delete'))}>Eliminar {colWords}</button>}
      <hr />
      <button type="button" onClick={clear}>Borrar el contenido <kbd>Supr</kbd></button>
      {on === 'cell' && rows > 1 && (
        <>
          <button type="button" onClick={() => run({ type: 'sortRows', sheetId: sheet.id, rect, byCol: rect.c0, desc: false })}>Ordenar {rectLabel(rect)} de A a Z</button>
          <button type="button" onClick={() => run({ type: 'sortRows', sheetId: sheet.id, rect, byCol: rect.c0, desc: true })}>Ordenar {rectLabel(rect)} de Z a A</button>
        </>
      )}
      {on === 'cell' && <button type="button" onClick={group}>Agrupar {rectLabel(rect)} (proteger)</button>}
      {on === 'cell' && slider === 'none' && <button type="button" onClick={() => onSlider('make')}>Convertir en deslizador</button>}
      {on === 'cell' && (slider === 'stopped' || slider === 'playing') && (
        <>
          <button type="button" onClick={() => onSlider('toggle')}>{slider === 'playing' ? 'Pausar el deslizador' : 'Reproducir el deslizador'}</button>
          <button type="button" onClick={() => onSlider('remove')}>Quitar el deslizador</button>
        </>
      )}
      <button type="button" onClick={format}>Formato…</button>
    </ContextMenu>
  );
}
