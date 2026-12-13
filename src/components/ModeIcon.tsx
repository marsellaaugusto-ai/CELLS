import type { ReactNode } from 'react';
import type { DockTab } from './dock/dockState';

// The rails' drawings: one small picture per mode, in the mode's color, that says what it is for.
// Drawn for Cells (line drawings on a 24 × 24 grid, the color only on the part that matters).

type Draw = (c: string) => ReactNode;

const MODE_ICONS: Record<string, Draw> = {
  // A compass: it finds the way around the app.
  guia: (c) => (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 5l2.6 7H9.4z" fill={c} stroke={c} />
      <path d="M9.4 12h5.2L12 19z" />
    </>
  ),
  // Sheets of a book, one on top of the other.
  archivo: (c) => (
    <>
      <path d="M7 6V4.2A1.2 1.2 0 0 1 8.2 3h10.6A1.2 1.2 0 0 1 20 4.2v12.6a1.2 1.2 0 0 1-1.2 1.2H17" />
      <rect x="4" y="6" width="13" height="15" rx="1.2" />
      <path d="M4 11h13M4 16h13M9 6v15" stroke={c} />
    </>
  ),
  // f x
  formulas: (c) => (
    <>
      <path d="M5 20c1.5 0 2-1 2.3-3l1.4-10C9 5 9.6 4 11 4M5.5 9h6" />
      <path d="M13 12l6 7M19 12l-6 7" stroke={c} strokeWidth={2} />
    </>
  ),
  // A table with its header row.
  datos: (c) => (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M3 4h18v4H3z" fill={c} stroke={c} />
      <path d="M3 12h18M3 16h18M9 8v12M15 8v12" />
    </>
  ),
  // A balance: both sides equal.
  ecuacion: (c) => (
    <>
      <path d="M12 4v16M8 20h8M5 7h14" />
      <path d="M5 7l-2.5 6h5z" />
      <path d="M19 7l-2.5 6h5z" fill={c} stroke={c} />
    </>
  ),
  // Nodes joined by wires.
  programas: (c) => (
    <>
      <rect x="2" y="4" width="6" height="5" rx="1.2" />
      <rect x="2" y="15" width="6" height="5" rx="1.2" />
      <rect x="16" y="9.5" width="6" height="5" rx="1.2" fill={c} stroke={c} />
      <path d="M8 6.5c4 0 4 5.5 8 5.5M8 17.5c4 0 4-5.5 8-5.5" />
    </>
  ),
  // A magnifier over a few data points.
  explorar: (c) => (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <path d="M15 15l5.5 5.5" strokeWidth={2.4} />
      <circle cx="7.6" cy="12" r="1.2" fill={c} stroke={c} />
      <circle cx="10.2" cy="9.2" r="1.2" fill={c} stroke={c} />
      <circle cx="12.6" cy="7.4" r="1.2" fill={c} stroke={c} />
    </>
  ),
  // A letter over a bar of color.
  formato: (c) => (
    <>
      <path d="M6.5 15.5L12 3l5.5 12.5M8.6 11h6.8" />
      <rect x="4" y="18" width="16" height="3" rx="1" fill={c} stroke={c} />
    </>
  ),
  // A line chart with its points.
  graficos: (c) => (
    <>
      <path d="M3 3v18h18" />
      <path d="M6 16l4-5 4 3 5-8" stroke={c} strokeWidth={1.9} />
      <circle cx="10" cy="11" r="1.3" fill={c} stroke={c} />
      <circle cx="14" cy="14" r="1.3" fill={c} stroke={c} />
    </>
  ),
  // Two links of a chain.
  conectar: (c) => (
    <>
      <path d="M10 14a4 4 0 0 1 0-5.6l2.8-2.8a4 4 0 0 1 5.6 5.6L17 12.6" stroke={c} strokeWidth={1.9} />
      <path d="M14 10a4 4 0 0 1 0 5.6l-2.8 2.8a4 4 0 0 1-5.6-5.6L7 11.4" />
    </>
  ),
  // A mortarboard.
  ensenar: (c) => (
    <>
      <path d="M2 9l10-5 10 5-10 5z" fill={c} stroke={c} />
      <path d="M6 11v5c3 2.5 9 2.5 12 0v-5M21 9.5v5" />
    </>
  ),
  // The screen in panes.
  vista: (c) => (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M3 9h18M10 9v11" />
      <path d="M3.8 9.8h5.4v9.4H3.8z" fill={c} stroke="none" />
    </>
  ),
};

const DOCK_ICONS: Record<DockTab, Draw> = {
  // Axes and a curve, with a point on it.
  graficos: (c) => (
    <>
      <path d="M4 3v17h17" />
      <path d="M6 17c3-10 6-12 13-12" stroke={c} strokeWidth={1.9} />
      <circle cx="12" cy="8.3" r="1.3" fill={c} stroke={c} />
    </>
  ),
  // A frame with a free stroke.
  lienzos: (c) => (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M6 16c3-7 5 2 8-4s4 1 4 1" stroke={c} strokeWidth={1.9} />
    </>
  ),
  // Three axes and a point in space.
  vistas3d: (c) => (
    <>
      <path d="M12 13V3M12 13l-8.5 5M12 13l8.5 5" />
      <path d="M15.5 7.5v5.6M15.5 13.1H12" strokeDasharray="1.4 2" />
      <circle cx="15.5" cy="7.5" r="2" fill={c} stroke={c} />
    </>
  ),
};

/** Each right-rail tab's color. */
export const DOCK_COLORS: Record<DockTab, string> = { graficos: '#e9b326', lienzos: '#ef7fb0', vistas3d: '#a77de0' };

const Svg = ({ children }: { children: ReactNode }) => (
  <svg className="rail-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

export function ModeIcon({ mode, color }: { mode: string; color: string }) {
  const draw = MODE_ICONS[mode];
  return <Svg>{draw ? draw(color) : <path d="M12 3L21 20H3z" fill={color} stroke="none" />}</Svg>;
}

export function DockIcon({ tab }: { tab: DockTab }) {
  return <Svg>{DOCK_ICONS[tab](DOCK_COLORS[tab])}</Svg>;
}
