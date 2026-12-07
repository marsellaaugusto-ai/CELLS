import type { ReactNode } from 'react';
import ICON from '../assets/icon.svg';
import type { Peer } from '../collab/presence';

export type ModeId = 'guia' | 'archivo' | 'datos' | 'formato' | 'formulas' | 'graficos' | 'ecuacion' | 'conectar' | 'vista';
export type Theme = 'dark' | 'light';

export interface Mode {
  id: ModeId;
  label: string;
  /** Triangle and section-title color. */
  color: string;
  /** Header fill; dark enough for white text. */
  strong: string;
  /** Active pill / selected background. */
  tint: string;
  /** Light mode: section-title color (readable on white) and selected background. */
  inkLight: string;
  tintLight: string;
}

export const MODES: Mode[] = [
  { id: 'guia', label: 'Guía', color: '#f26d6d', strong: '#b83b3b', tint: '#3f2222', inkLight: '#b03434', tintLight: '#fbe0e0' },
  { id: 'archivo', label: 'Archivo', color: '#4b9ff0', strong: '#2a6fc0', tint: '#1d3047', inkLight: '#1f62b8', tintLight: '#dce9fb' },
  { id: 'datos', label: 'Datos', color: '#5cc26a', strong: '#2f8f3a', tint: '#1f3a27', inkLight: '#2b7a35', tintLight: '#dcf0de' },
  { id: 'formato', label: 'Formato', color: '#2bb5c9', strong: '#1c7c8a', tint: '#163a40', inkLight: '#12707d', tintLight: '#d5f1f4' },
  { id: 'formulas', label: 'Fórmulas', color: '#e8743b', strong: '#b0501e', tint: '#40261a', inkLight: '#a84b1b', tintLight: '#fde4d6' },
  { id: 'graficos', label: 'Gráficos', color: '#e9b326', strong: '#8a640b', tint: '#3d3217', inkLight: '#7d5a07', tintLight: '#fbf1cf' },
  { id: 'ecuacion', label: 'Ecuación', color: '#ef7fb0', strong: '#a33d6e', tint: '#3b1f2e', inkLight: '#9c2f62', tintLight: '#fbe1ec' },
  { id: 'conectar', label: 'Conectar', color: '#a77de0', strong: '#6b44a8', tint: '#2e2440', inkLight: '#6440a0', tintLight: '#ece2f8' },
  { id: 'vista', label: 'Vista', color: '#9aa5b1', strong: '#55606e', tint: '#26303c', inkLight: '#4b5563', tintLight: '#e3e8ee' },
];

export function Triangle({ color }: { color: string }) {
  return (
    <svg width="22" height="20" viewBox="0 0 22 20" aria-hidden="true">
      <path d="M11 2 L20 18 L2 18 Z" fill={color} />
    </svg>
  );
}

export function Rail({
  mode,
  panelOpen,
  onMode,
  theme,
  onToggleTheme,
}: {
  mode: ModeId;
  panelOpen: boolean;
  onMode(m: ModeId): void;
  theme: Theme;
  onToggleTheme(): void;
}) {
  return (
    <nav className="rail" aria-label="Modos">
      <div className="brand">
        <img src={ICON} width="28" height="28" alt="" />
        Cells
      </div>
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          className="rail-btn"
          aria-current={m.id === mode && panelOpen ? 'page' : undefined}
          title={m.id === mode && panelOpen ? 'Clic para ocultar el panel' : undefined}
          onClick={() => onMode(m.id)}
        >
          <Triangle color={m.color} />
          {m.label}
        </button>
      ))}
      <div className="rail-spacer" />
      <button
        type="button"
        className="rail-btn theme-btn"
        aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
        onClick={onToggleTheme}
      >
        {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
      </button>
    </nav>
  );
}

export function ModeHead({ index, label, onCollapse }: { index: number; label: string; onCollapse?(): void }) {
  return (
    <div className="mode-head">
      <span className="num">{String(index).padStart(2, '0')}</span>
      <h1>{label}</h1>
      {onCollapse && (
        <button type="button" className="mode-collapse" aria-label="Ocultar el panel" title="Ocultar el panel (se vuelve a abrir desde la barra de la izquierda)" onClick={onCollapse}>
          «
        </button>
      )}
    </div>
  );
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function Toggle({ on, onChange, children }: { on: boolean; onChange(v: boolean): void; children: ReactNode }) {
  return (
    <button type="button" className="toggle" aria-pressed={on} onClick={() => onChange(!on)}>
      <span className="track">
        <span className="knob" />
      </span>
      {children}
    </button>
  );
}

export function PlayIcon() {
  return (
    <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true">
      <path d="M1 1 L9 6 L1 11 Z" fill="currentColor" />
    </svg>
  );
}

/** Who has this workbook open right now, for the sheet's header strip. */
export function People({ me, peers }: { me: Peer; peers: Peer[] }) {
  return (
    <ul className="people" aria-label="Personas en este libro">
      <li>
        <span className="dot" style={{ background: me.color }} />
        Vos
      </li>
      {peers.map((p) => (
        <li key={p.id}>
          <span className="dot" style={{ background: p.color }} />
          {p.name}
        </li>
      ))}
    </ul>
  );
}

function SunIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  );
}
