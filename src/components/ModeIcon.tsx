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
  // One cell of a grid, picked out.
  celda: (c) => (
    <>
      <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <rect x="9" y="9" width="6" height="6" fill={c} stroke={c} />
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
  // A sheet handed to two people: sharing it, editing together, or a class.
  compartir: (c) => (
    <>
      <rect x="8" y="2.5" width="8" height="9" rx="1.2" />
      <path d="M8 6h8M11 6v5.5" />
      <path d="M9.5 12.5l-2.5 1.2M14.5 12.5l2.5 1.2" stroke={c} />
      <circle cx="5" cy="15" r="2.2" fill={c} stroke={c} />
      <path d="M1.5 21.5c0-2.2 1.6-3.6 3.5-3.6s3.5 1.4 3.5 3.6" />
      <circle cx="19" cy="15" r="2.2" />
      <path d="M15.5 21.5c0-2.2 1.6-3.6 3.5-3.6s3.5 1.4 3.5 3.6" />
    </>
  ),
  // A gear: how the app looks (theme, spacing, font, what to show).
  vista: (c) => (
    <>
      <path d="M19.03 10.43L21.52 10.76L21.52 13.24L19.03 13.57L18.08 15.86L19.61 17.85L17.85 19.61L15.86 18.08L13.57 19.03L13.24 21.52L10.76 21.52L10.43 19.03L8.14 18.08L6.15 19.61L4.39 17.85L5.92 15.86L4.97 13.57L2.48 13.24L2.48 10.76L4.97 10.43L5.92 8.14L4.39 6.15L6.15 4.39L8.14 5.92L10.43 4.97L10.76 2.48L13.24 2.48L13.57 4.97L15.86 5.92L17.85 4.39L19.61 6.15L18.08 8.14Z" />
      <circle cx="12" cy="12" r="3" fill={c} stroke={c} />
    </>
  ),
};

const DOCK_ICONS: Record<DockTab, Draw> = {
  programas: () => null,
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

DOCK_ICONS.programas = MODE_ICONS.programas;

/** Each right-rail tab's color. */
export const DOCK_COLORS: Record<DockTab, string> = { graficos: '#e9b326', lienzos: '#ef7fb0', vistas3d: '#a77de0', programas: '#7c8cf8' };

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
