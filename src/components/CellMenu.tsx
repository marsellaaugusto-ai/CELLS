import { colName, rectLabel, type Rect } from '../model/address';
import type { Sheet } from '../model/types';
import type { Edit } from '../state/workbook';
import type { PasteHow } from './useEditTools';
import { ContextMenu, SubMenu } from './ContextMenu';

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
  /** Pegado especial of what was copied in Cells: only the values, only the formats, or transposed. */
  pasteSpecial(how: PasteHow): void;
  group(): void;
  format(): void;
  /** Opens Datos → Limpiar datos (Quitar duplicados, Texto en columnas). */
  cleanData(): void;
  /** Opens Insertar función for the active cell. */
  insertFunction(): void;
  /** Taps / clicks add blocks to the selection (Shift + F8), for when there's no Ctrl at hand. */
  addMode?: boolean;
  toggleAddMode?(): void;
  /** The active cell as a slider: none (it can become one), stopped, or playing. */
  slider: 'none' | 'stopped' | 'playing' | null;
  onSlider(action: 'make' | 'remove' | 'toggle'): void;
  /** Opens Tamaño de las celdas (square cells, presets or a size of one's own). */
  cellSize(): void;
  /** A 3D view of the block: its relief (a continuous surface) or one bar per cell. */
  view3d(kind: 'table' | 'bars'): void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Hides the rows/columns of the selection, or shows the hidden ones inside it (or all of them). */
export function hideEdit(sheet: Sheet, rect: Rect, axis: 'row' | 'col', hide: boolean): Edit {
  const key = axis === 'row' ? 'hiddenRows' : 'hiddenCols';
  const [a, b] = axis === 'row' ? [rect.r0, rect.r1] : [rect.c0, rect.c1];
  const now = sheet.layout?.[key] ?? [];
  const inside = now.filter((i) => i >= a && i <= b);
  const next = hide ? [...new Set([...now, ...Array.from({ length: b - a + 1 }, (_, i) => a + i)])].sort((x, y) => x - y) : inside.length ? now.filter((i) => i < a || i > b) : [];
  return { type: 'layout', sheetId: sheet.id, patch: { [key]: next } };
}

/** Inserts or deletes whole rows/columns: `at` and `count` from the selection. */
export function structureEdit(sheet: Sheet, rect: Rect, axis: 'row' | 'col', kind: 'insert' | 'delete', where: 'before' | 'after' = 'before'): Edit {
  const [a, b] = axis === 'row' ? [rect.r0, rect.r1] : [rect.c0, rect.c1];
  return { type: 'structure', sheetId: sheet.id, axis, kind, at: kind === 'insert' && where === 'after' ? b + 1 : a, count: b - a + 1 };
}

export function CellMenu({ x, y, on, sheet, rect, edit, onClose, copy, paste, clear, pasteSpecial, group, format, cleanData, insertFunction, addMode, toggleAddMode, slider, onSlider, cellSize, view3d }: CellMenuProps) {
  const hidden = (axis: 'row' | 'col') => (sheet.layout?.[axis === 'row' ? 'hiddenRows' : 'hiddenCols'] ?? []).length > 0;
  const rows = rect.r1 - rect.r0 + 1, cols = rect.c1 - rect.c0 + 1;
  const rowWords = rows === 1 ? `la fila ${rect.r0 + 1}` : `las filas ${rect.r0 + 1} a ${rect.r1 + 1}`;
  const colWords = cols === 1 ? `la columna ${colName(rect.c0)}` : `las columnas ${colName(rect.c0)} a ${colName(rect.c1)}`;
  const run = (e: Edit) => edit(e);
  return (
    <ContextMenu x={x} y={y} onClose={onClose}>
      <button type="button" onClick={() => copy(true)}>Cortar <kbd>Ctrl+X</kbd></button>
      <button type="button" onClick={() => copy(false)}>Copiar <kbd>Ctrl+C</kbd></button>
      <button type="button" onClick={paste}>Pegar <kbd>Ctrl+V</kbd></button>
      <SubMenu label="Pegar especial">
        <button type="button" onClick={() => pasteSpecial('values')}>Pegar solo valores <kbd>Ctrl+Mayús+V</kbd></button>
        <button type="button" onClick={() => pasteSpecial('formats')}>Pegar solo el formato</button>
        <button type="button" onClick={() => pasteSpecial('transpose')}>Pegar transpuesto</button>
      </SubMenu>
      <hr />
      <SubMenu label="Insertar">
        {on !== 'col' && <button type="button" onClick={() => run(structureEdit(sheet, rect, 'row', 'insert', 'before'))}>Insertar {plural(rows, 'fila', 'filas')} arriba</button>}
        {on !== 'col' && <button type="button" onClick={() => run(structureEdit(sheet, rect, 'row', 'insert', 'after'))}>Insertar {plural(rows, 'fila', 'filas')} abajo</button>}
        {on !== 'row' && <button type="button" onClick={() => run(structureEdit(sheet, rect, 'col', 'insert', 'before'))}>Insertar {plural(cols, 'columna', 'columnas')} a la izquierda</button>}
        {on !== 'row' && <button type="button" onClick={() => run(structureEdit(sheet, rect, 'col', 'insert', 'after'))}>Insertar {plural(cols, 'columna', 'columnas')} a la derecha</button>}
      </SubMenu>
      <SubMenu label="Eliminar">
        {on !== 'col' && <button type="button" onClick={() => run(structureEdit(sheet, rect, 'row', 'delete'))}>Eliminar {rowWords}</button>}
        {on !== 'row' && <button type="button" onClick={() => run(structureEdit(sheet, rect, 'col', 'delete'))}>Eliminar {colWords}</button>}
      </SubMenu>
      {on === 'row' && <button type="button" onClick={() => run(hideEdit(sheet, rect, 'row', true))}>Ocultar {rowWords}</button>}
      {on === 'col' && <button type="button" onClick={() => run(hideEdit(sheet, rect, 'col', true))}>Ocultar {colWords}</button>}
      {on !== 'col' && hidden('row') && <button type="button" onClick={() => run(hideEdit(sheet, rect, 'row', false))}>Mostrar las filas ocultas</button>}
      {on !== 'row' && hidden('col') && <button type="button" onClick={() => run(hideEdit(sheet, rect, 'col', false))}>Mostrar las columnas ocultas</button>}
      <hr />
      <button type="button" onClick={clear}>Borrar el contenido <kbd>Supr</kbd></button>
      <button type="button" onClick={() => run({ type: 'clearFormat', sheetId: sheet.id, rect })}>Borrar solo el formato</button>
      {on === 'cell' && (rows > 1 || cols === 1) && (
        <SubMenu label="Ordenar y limpiar">
          {rows > 1 && <button type="button" onClick={() => run({ type: 'sortRows', sheetId: sheet.id, rect, byCol: rect.c0, desc: false })}>Ordenar {rectLabel(rect)} de A a Z</button>}
          {rows > 1 && <button type="button" onClick={() => run({ type: 'sortRows', sheetId: sheet.id, rect, byCol: rect.c0, desc: true })}>Ordenar {rectLabel(rect)} de Z a A</button>}
          {rows > 1 && <button type="button" onClick={cleanData}>Quitar duplicados…</button>}
          {cols === 1 && <button type="button" onClick={cleanData}>Texto en columnas…</button>}
        </SubMenu>
      )}
      {on === 'cell' && <button type="button" onClick={group}>Agrupar {rectLabel(rect)} (proteger)</button>}
      {on === 'cell' && (slider === 'none' || slider === null) && <button type="button" onClick={() => onSlider('make')}>Convertir en deslizador</button>}
      {on === 'cell' && (slider === 'stopped' || slider === 'playing') && (
        <SubMenu label="Deslizador">
          <button type="button" onClick={() => onSlider('toggle')}>{slider === 'playing' ? 'Pausar el deslizador' : 'Reproducir el deslizador'}</button>
          <button type="button" onClick={() => onSlider('remove')}>Quitar el deslizador</button>
        </SubMenu>
      )}
      {on === 'cell' && <button type="button" onClick={insertFunction}>Insertar función… <kbd>Mayús+F3</kbd></button>}
      {toggleAddMode && (
        <button type="button" onClick={() => { toggleAddMode(); onClose(); }}>
          {addMode ? 'Dejar de agregar a la selección' : 'Agregar otra selección'} <kbd>Mayús+F8</kbd>
        </button>
      )}
      {on === 'row' && Object.keys(sheet.layout?.rowHeights ?? {}).some((k) => +k >= rect.r0 && +k <= rect.r1) && (
        <button
          type="button"
          onClick={() => run({ type: 'layout', sheetId: sheet.id, patch: { rowHeights: Object.fromEntries(Object.entries(sheet.layout?.rowHeights ?? {}).filter(([k]) => +k < rect.r0 || +k > rect.r1)) } })}
        >
          Volver al alto normal
        </button>
      )}
      <hr />
      {on === 'cell' && rows > 1 && cols > 1 && (
        <SubMenu label="Ver en 3D">
          <button type="button" onClick={() => { view3d('table'); onClose(); }}>Ver {rectLabel(rect)} en 3D: relieve</button>
          <button type="button" onClick={() => { view3d('bars'); onClose(); }}>Ver {rectLabel(rect)} en 3D: barras</button>
        </SubMenu>
      )}
      <button type="button" onClick={cellSize}>Tamaño de las celdas…</button>
      <button type="button" onClick={format}>Formato…</button>
    </ContextMenu>
  );
}
