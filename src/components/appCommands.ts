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
}

const PANEL_HINTS: Partial<Record<ModeId, string>> = {
  guia: 'Ejemplos y cómo empezar',
  archivo: 'Abrir Excel o CSV, descargar, mis libros',
  datos: 'Ordenar, filtrar, cálculo iterativo',
  formato: 'Colores, bordes, números, combinar celdas',
  formulas: 'Todas las funciones, por tema',
  graficos: 'Gráficos y lienzos de funciones',
  ecuacion: 'El esquema de variables y fórmulas',
  conectar: 'Guardar en la nube y editar con otros',
  vista: 'Tema, espaciado, encabezados',
};

export function buildCommands(x: CommandContext): Command[] {
  const out: Command[] = [
    { id: 'undo', group: 'Acción', title: 'Deshacer', hint: 'Ctrl+Z', run: x.undo },
    { id: 'redo', group: 'Acción', title: 'Rehacer', hint: 'Ctrl+Y', run: x.redo },
    { id: 'canvas', group: 'Acción', title: 'Nuevo lienzo', hint: 'Funciones, puntos o vectores de la selección', keywords: 'graficar dibujar plano', run: x.newCanvas },
    { id: 'book', group: 'Acción', title: 'Libro nuevo', keywords: 'crear vacio', run: x.newBook },
    { id: 'xlsx', group: 'Acción', title: 'Descargar como Excel (.xlsx)', keywords: 'exportar guardar', run: x.exportXlsx },
    { id: 'csv', group: 'Acción', title: 'Descargar la hoja como CSV', keywords: 'exportar', run: x.exportCsv },
    { id: 'open', group: 'Acción', title: 'Abrir un archivo de Excel o CSV', keywords: 'importar xlsx', run: () => x.openPanel('archivo') },
    { id: 'notation', group: 'Acción', title: 'Mostrar u ocultar la notación', hint: 'La fórmula escrita como matemática', keywords: 'latex katex', run: x.toggleNotation },
    { id: 'seek', group: 'Acción', title: 'Buscar objetivo', hint: 'Qué valor de un dato hace que una fórmula llegue a un número', keywords: 'goal seek despejar solver objetivo', run: () => x.openPanel('datos') },
    { id: 'theme', group: 'Acción', title: 'Cambiar entre tema claro y oscuro', keywords: 'modo noche dia', run: x.toggleTheme },
  ];
  out.push({ id: 'group', group: 'Acción', title: `Agrupar ${x.selection}`, hint: 'Protege las celdas de cambios sin querer; siguen calculando', keywords: 'grupo proteger bloquear congelar', run: x.makeGroup });
  out.push({ id: 'slider', group: 'Acción', title: `Convertir ${x.activeKey} en deslizador`, hint: 'Mueve el número entre un mínimo y un máximo, a mano o reproduciéndolo', keywords: 'slider animar animación parámetro', run: x.makeSlider });
  out.push({ id: 'play', group: 'Acción', title: 'Reproducir todos los deslizadores', keywords: 'slider animar play', run: x.playSliders });
  for (const g of x.groups) {
    out.push({ id: `edit:${g.id}`, group: 'Acción', title: `Editar el grupo ${g.name}`, hint: rectLabel(g.rect), keywords: 'grupo abrir', run: () => x.editGroup(g) });
    out.push({ id: `ungroup:${g.id}`, group: 'Acción', title: `Desagrupar ${g.name}`, hint: rectLabel(g.rect), keywords: 'grupo quitar', run: () => x.ungroup(g) });
  }
  for (const m of MODES) out.push({ id: m.id, group: 'Panel', title: `Panel ${m.label}`, hint: PANEL_HINTS[m.id], run: () => x.openPanel(m.id) });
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
