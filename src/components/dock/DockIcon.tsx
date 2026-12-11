import type { DockTab } from './dockState';

/** The rail's small drawings: columns for charts, a curve for canvases, a box for 3D. */
export function DockIcon({ tab }: { tab: DockTab }) {
  const common = { width: 22, height: 20, viewBox: '0 0 22 20', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (tab === 'graficos')
    return (
      <svg {...common}>
        <path d="M3 17h16" />
        <rect x="5" y="9" width="3" height="8" rx="0.8" fill="#e9b326" stroke="none" />
        <rect x="10" y="4" width="3" height="13" rx="0.8" fill="#4b9ff0" stroke="none" />
        <rect x="15" y="11" width="3" height="6" rx="0.8" fill="#5cc26a" stroke="none" />
      </svg>
    );
  if (tab === 'lienzos')
    return (
      <svg {...common}>
        <path d="M2 10h18M11 2v16" opacity="0.45" />
        <path d="M2 15c3-10 6-10 9-5s6 5 9-5" stroke="#ef7fb0" strokeWidth={2} />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M11 2l8 4v8l-8 4-8-4V6z" />
      <path d="M3 6l8 4 8-4M11 10v8" opacity="0.6" />
      <path d="M11 2l8 4-8 4-8-4z" fill="#a77de0" stroke="none" opacity="0.5" />
    </svg>
  );
}
