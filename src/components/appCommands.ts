// The commands the Ctrl+K search offers, built from what the app holds right now: its panels,
// the book's sheets and canvases, the examples, the functions and the usual actions.

import { ALL_FUNCTIONS } from '../engine/functionCatalog';
import { EXAMPLES } from '../examples';
import type { Workbook } from '../model/types';
import type { CanvasSpec } from '../canvas/types';
import { canvasTitle } from '../canvas/types';
import type { Command } from './commands';
import { MODES, type ModeId } from './ui';
import type { CellGroup } from '../model/groups';
import { rectLabel } from '../model/address';

export interface CommandContext {
  wb: Workbook;
  sheetId: string;
  openPanel(id: ModeId): void;
  setSheet(id: string): void;
  showCanvas(sheetId: string, spec: CanvasSpec): void;
  newCanvas(): void;
  openExample(build: () => Promise<Workbook>): void;
  insertFunction(name: string): void;
  undo(): void;
  redo(): void;
  newBook(): void;
  exportXlsx(): void;
  exportCsv(): void;
  print(): void;
  context(): void;
  toggleNotation(): void;
  toggleTheme(): void;
  /** The current sheet's groups; grouping the selection, opening and undoing one. */
  groups: CellGroup[];
  selection: string;
  makeGroup(): void;
  editGroup(g: CellGroup): void;
  ungroup(g: CellGroup): void;
  makeSlider(): void;
  playSliders(): void;
  activeKey: string;
  cellSize(): void;
  recalc(): void;
  toggleStep(): void;
  toggleExact(): void;
  exact: boolean;
  /** A 3D view of the selection, when it is a block. */
  view3d?(kind: 'table' | 'bars'): void;
}


export function buildCommands(x: CommandContext): Command[] {
  const out: Command[] = [
    { id: 'undo', group: 'Acción', title: 'Deshacer', hint: 'Ctrl+Z', run: x.undo },
    { id: 'redo', group: 'Acción', title: 'Rehacer', hint: 'Ctrl+Y', run: x.redo },
    { id: 'canvas', group: 'Acción', title: 'Nuevo lienzo', hint: 'Funciones, puntos o vectores de la selección', keywords: 'graficar dibujar plano', run: x.newCanvas },
    { id: 'book', group: 'Acción', title: 'Libro nuevo', keywords: 'crear vacio', run: x.newBook },
    { id: 'xlsx', group: 'Acción', title: 'Descargar como Excel (.xlsx)', keywords: 'exportar guardar', run: x.exportXlsx },
    { id: 'csv', group: 'Acción', title: 'Descargar la hoja como CSV', keywords: 'exportar', run: x.exportCsv },
    { id: 'context', group: 'Acción', title: 'Análisis de contexto: la fila y la columna en un mapa de calor (Alt+C)', keywords: 'errores atípicos fuera de rango revisar datos unidades calor', run: x.context },
    { id: 'print', group: 'Acción', title: 'Imprimir o guardar como PDF (Ctrl+P)', keywords: 'pdf papel página vista previa', run: x.print },
    { id: 'open', group: 'Acción', title: 'Abrir un archivo de Excel o CSV', keywords: 'importar xlsx', run: () => x.openPanel('archivo') },
    { id: 'notation', group: 'Acción', title: 'Mostrar u ocultar la notación', hint: 'La fórmula escrita como matemática', keywords: 'latex katex', run: x.toggleNotation },
    { id: 'seek', group: 'Acción', title: 'Buscar objetivo', hint: 'Qué valor de un dato hace que una fórmula llegue a un número', keywords: 'goal seek despejar solver objetivo', run: () => x.openPanel('explorar') },
    { id: 'theme', group: 'Acción', title: 'Cambiar entre tema claro y oscuro', keywords: 'modo noche dia', run: x.toggleTheme },
  ];
  out.push({ id: 'group', group: 'Acción', title: `Agrupar ${x.selection}`, hint: 'Protege las celdas de cambios sin querer; siguen calculando', keywords: 'grupo proteger bloquear congelar', run: x.makeGroup });
  out.push({ id: 'slider', group: 'Acción', title: `Convertir ${x.activeKey} en deslizador`, hint: 'Mueve el número entre un mínimo y un máximo, a mano o reproduciéndolo', keywords: 'slider animar animación parámetro', run: x.makeSlider });
  out.push({ id: 'size', group: 'Acción', title: `Tamaño de las celdas de ${x.selection}`, hint: 'Cuadradas, rectangulares o un ancho y alto propios', keywords: 'ancho alto columna fila cuadrado simulacion', run: x.cellSize });
  out.push({ id: 'recalc', group: 'Acción', title: 'Recalcular (F9)', hint: 'Con el cálculo iterativo, sigue iterando desde los valores actuales', keywords: 'calcular iteracion', run: x.recalc });
  out.push({ id: 'exact', group: 'Acción', title: x.exact ? 'Resultados en decimales' : 'Resultados exactos: fracciones, π, √', hint: '1/3 en vez de 0,333…; también en Programas y en la barra de abajo', keywords: 'fraccion exacto racional pi raiz decimal cas simbolico', run: x.toggleExact });
  out.push({ id: 'step', group: 'Acción', title: 'Cálculo paso a paso: una pasada por F9', hint: 'Para ver cómo converge un cálculo iterativo', keywords: 'iteracion iterativo f9 paso', run: x.toggleStep });
  if (x.view3d) {
    out.push({ id: 'v3table', group: 'Acción', title: `Ver ${x.selection} en 3D: relieve`, hint: 'Cada celda es una altura (superficie continua)', keywords: 'superficie tres dimensiones grafico', run: () => x.view3d!('table') });
    out.push({ id: 'v3bars', group: 'Acción', title: `Ver ${x.selection} en 3D: barras`, hint: 'Una barra por celda (discreto)', keywords: 'tres dimensiones grafico', run: () => x.view3d!('bars') });
  }
  out.push({ id: 'play', group: 'Acción', title: 'Reproducir todos los deslizadores', keywords: 'slider animar play', run: x.playSliders });
  for (const g of x.groups) {
    out.push({ id: `edit:${g.id}`, group: 'Acción', title: `Editar el grupo ${g.name}`, hint: rectLabel(g.rect), keywords: 'grupo abrir', run: () => x.editGroup(g) });
    out.push({ id: `ungroup:${g.id}`, group: 'Acción', title: `Desagrupar ${g.name}`, hint: rectLabel(g.rect), keywords: 'grupo quitar', run: () => x.ungroup(g) });
  }
  for (const m of MODES) out.push({ id: m.id, group: 'Panel', title: `Panel ${m.label}`, hint: m.about, run: () => x.openPanel(m.id) });
  for (const s of x.wb.sheets) {
    if (s.id !== x.sheetId) out.push({ id: s.id, group: 'Hoja', title: `Hoja ${s.name}`, run: () => x.setSheet(s.id) });
    (s.layout?.canvases ?? []).forEach((c, i) =>
      out.push({ id: c.id, group: 'Lienzo', title: canvasTitle(c, i), hint: `En la hoja ${s.name}`, keywords: 'lienzo', run: () => x.showCanvas(s.id, c) }),
    );
  }
  for (const ex of EXAMPLES) out.push({ id: ex.id, group: 'Ejemplo', title: ex.title, hint: ex.about, keywords: ex.subject, run: () => x.openExample(ex.build) });
  for (const f of ALL_FUNCTIONS)
    out.push({ id: f.name, group: 'Función', title: f.args === undefined ? f.name : `${f.name}(${f.args})`, hint: f.help, run: () => x.insertFunction(f.name) });
  return out;
}
