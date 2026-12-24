// The right dock: a slim rail at the right edge with the sheet's charts, canvases and 3D views,
// the book's programs,
// and the panel it opens (folds and widens like the left one).

export type DockTab = 'graficos' | 'lienzos' | 'vistas3d' | 'programas';

export const DOCK_TABS: { id: DockTab; label: string; title: string }[] = [
  { id: 'graficos', label: '2D', title: 'Gráficos de la hoja' },
  { id: 'lienzos', label: 'Lienzos', title: 'Lienzos de funciones' },
  { id: 'vistas3d', label: '3D', title: 'Vistas 3D' },
  { id: 'programas', label: 'Programas', title: 'Programas' },
];

export interface DockState {
  open: boolean;
  tab: DockTab;
  /** The chart, canvas or view to bring into view when the panel opens. */
  focus?: string | null;
}

export const isDockTab = (t: unknown): t is DockTab => DOCK_TABS.some((d) => d.id === t);

/** The Gráficos panel's section that edits a chart: «Editar» in the dock opens it. */
export const CHART_EDIT_CARD = 'editar-grafico';
