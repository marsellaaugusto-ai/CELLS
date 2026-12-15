import type { ReactNode } from 'react';
import type { Peer } from '../collab/presence';
import { ModeIcon } from './ModeIcon';
import { foldKey, useFold } from './fold';

export type ModeId = 'guia' | 'celda' | 'archivo' | 'datos' | 'formato' | 'formulas' | 'graficos' | 'ecuacion' | 'programas' | 'explorar' | 'compartir' | 'vista';
export type Theme = 'dark' | 'light';

export interface Mode {
  id: ModeId;
  label: string;
  /** What the panel is for, in one line: shown under its title and in Ctrl+K. */
  about: string;
  /** Icon and section-title color. */
  color: string;
  /** Header fill; dark enough for white text. */
  strong: string;
  /** Active pill / selected background. */
  tint: string;
  /** Light mode: section-title color (readable on white) and selected background. */
  inkLight: string;
  tintLight: string;
}

// In the order of the work: start, load, calculate, review, explore, present, and share (or teach).
// Vista isn't on the rail with the others: the gear at the rail's foot opens it. Programas is on
// the right rail, with the charts and 3D views (its editor goes beside the sheet).
export const MODES: Mode[] = [
  { id: 'guia', label: 'Guía', about: 'Ejemplos para abrir y cómo empezar.', color: '#f26d6d', strong: '#b83b3b', tint: '#3f2222', inkLight: '#b03434', tintLight: '#fbe0e0' },
  { id: 'celda', label: 'Celda', about: 'Todo lo de la celda elegida: su valor, su forma exacta, su deslizador y la regla de sus datos.', color: '#5fb3f5', strong: '#2c78b8', tint: '#1c3146', inkLight: '#226aa8', tintLight: '#dbeafb' },
  { id: 'archivo', label: 'Archivo', about: 'Abrir un Excel o CSV, descargar, tus libros y sus versiones.', color: '#4b9ff0', strong: '#2a6fc0', tint: '#1d3047', inkLight: '#1f62b8', tintLight: '#dce9fb' },
  { id: 'formulas', label: 'Fórmulas', about: 'Todas las funciones, por tema, y cómo escribirlas.', color: '#e8743b', strong: '#b0501e', tint: '#40261a', inkLight: '#a84b1b', tintLight: '#fde4d6' },
  { id: 'datos', label: 'Datos', about: 'Recalcular, cálculo iterativo, dólar e inflación desde internet (Fuentes), libros enlazados, ordenar, quitar duplicados, texto en columnas y fijar filas o columnas.', color: '#5cc26a', strong: '#2f8f3a', tint: '#1f3a27', inkLight: '#2b7a35', tintLight: '#dcf0de' },
  { id: 'ecuacion', label: 'Ecuación', about: 'Revisar: el esquema de variables y fórmulas, y qué alimenta a qué.', color: '#ef7fb0', strong: '#a33d6e', tint: '#3b1f2e', inkLight: '#9c2f62', tintLight: '#fbe1ec' },
  { id: 'programas', label: 'Programas', about: 'Programas con nodos y cables para cálculos que se repiten (Collatz, Herón, órbitas); cada uno se usa en la hoja como una función.', color: '#7c8cf8', strong: '#4655c2', tint: '#232848', inkLight: '#3a48b4', tintLight: '#e2e6fd' },
  { id: 'explorar', label: 'Explorar', about: 'Mover los datos y ver qué pasa: deslizadores, buscar objetivo, Solver, tablas de sensibilidad, escenarios, tornado y Monte Carlo.', color: '#b5d335', strong: '#66780f', tint: '#2f3517', inkLight: '#5a6a0c', tintLight: '#eef5d3' },
  { id: 'formato', label: 'Formato', about: 'Colores, bordes, números, unidades y combinar celdas.', color: '#2bb5c9', strong: '#1c7c8a', tint: '#163a40', inkLight: '#12707d', tintLight: '#d5f1f4' },
  { id: 'graficos', label: 'Gráficos', about: 'Gráficos 2D, lienzos de funciones y vistas 3D. Se ven en el panel de la derecha.', color: '#e9b326', strong: '#8a640b', tint: '#3d3217', inkLight: '#7d5a07', tintLight: '#fbf1cf' },
  { id: 'compartir', label: 'Compartir', about: 'Guardar en la nube, editar con otros, armar ejercicios para alumnos y proteger celdas en grupos.', color: '#a77de0', strong: '#6b44a8', tint: '#2e2440', inkLight: '#6440a0', tintLight: '#ece2f8' },
  { id: 'vista', label: 'Vista', about: 'Tema, espaciado, fuente y qué mostrar.', color: '#9aa5b1', strong: '#55606e', tint: '#26303c', inkLight: '#4b5563', tintLight: '#e3e8ee' },
];

export function Rail({ mode, panelOpen, onMode }: { mode: ModeId; panelOpen: boolean; onMode(m: ModeId): void }) {
  const here = (id: ModeId) => (id === mode && panelOpen ? 'page' : undefined);
  const vista = MODES.find((m) => m.id === 'vista')!;
  return (
    <nav className="rail" aria-label="Modos">
      {MODES.filter((m) => m.id !== 'vista' && m.id !== 'programas').map((m) => (
        <button
          key={m.id}
          type="button"
          className="rail-btn"
          aria-current={here(m.id)}
          title={here(m.id) ? `${m.label}: clic para ocultar el panel` : `${m.label}: ${m.about}`}
          onClick={() => onMode(m.id)}
        >
          <ModeIcon mode={m.id} color={m.color} />
          <span className="rail-label">{m.label}</span>
        </button>
      ))}
      <div className="rail-spacer" />
      <button
        type="button"
        className="rail-btn gear-btn"
        aria-label="Vista"
        aria-current={here('vista')}
        title={here('vista') ? 'Clic para ocultar el panel' : `Vista: ${vista.about.charAt(0).toLowerCase()}${vista.about.slice(1)}`}
        onClick={() => onMode('vista')}
      >
        <ModeIcon mode="vista" color={vista.color} />
      </button>
    </nav>
  );
}

export function ModeHead({ index, label, about, onCollapse }: { index: number; label: string; about?: string; onCollapse?(): void }) {
  return (
    <>
    <div className="mode-head">
      <span className="num">{String(index).padStart(2, '0')}</span>
      <h1>{label}</h1>
      {onCollapse && (
        <button type="button" className="mode-collapse" aria-label="Ocultar el panel" title="Ocultar el panel (se vuelve a abrir desde la barra de la izquierda)" onClick={onCollapse}>
          «
        </button>
      )}
    </div>
    {about && <p className="mode-about">{about}</p>}
    </>
  );
}

/**
 * A section of a panel. Inside a panel its title folds and opens it (see fold.tsx); `id` keeps it
 * the same section when its title changes (by default, the title without the cell it names).
 */
export function Card({ title, children, id, cell, join = ' · ' }: {
  title: string;
  children: ReactNode;
  id?: string;
  /** The cell or block the section is about: a small chip at the title's right, the same in every section. */
  cell?: string;
  /** What joins title and cell when read aloud (hidden on screen): «Validación de A1», «Unidad · A1». */
  join?: string;
}) {
  const fold = useFold();
  const chip = cell ? (
    <>
      <span className="sr-join">{join}</span>
      <span className="card-cell">{cell}</span>
    </>
  ) : null;
  if (!fold) {
    return (
      <section className="card">
        <h2 className={cell ? 'card-title-cell' : undefined}>{title}{chip}</h2>
        {children}
      </section>
    );
  }
  const key = id ?? foldKey(title);
  fold.register(key);
  const open = fold.isOpen(key);
  const pinned = fold.accordion && fold.pinned(key);
  return (
    <section className={`card fold${open ? '' : ' folded'}`}>
      <div className="card-head">
        <h2>
          <button type="button" className="card-toggle" aria-expanded={open} onClick={() => fold.toggle(key)}>
            <svg className="card-chev" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M3 1.5 L7 5 L3 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {title}
            {chip}
          </button>
        </h2>
        {fold.accordion && (
          <button
            type="button"
            className="card-pin"
            aria-pressed={pinned}
            aria-label={pinned ? `Soltar ${key}` : `Fijar ${key} abierta`}
            title={pinned ? 'Fijada: queda abierta al abrir otras. Clic para soltarla.' : 'Fijar abierta: queda abierta al abrir otras secciones'}
            onClick={() => fold.togglePin(key)}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M4 1.5h4l-.6 3.3 2.1 2.2H2.5l2.1-2.2z M6 7v4" fill={pinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>
      {open && children}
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
