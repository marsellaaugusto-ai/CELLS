// The equation diagram on the page, drawn by motor-esquemas (our own engine, copied in
// src/vendor/motor-esquemas): a pill for each number, a card for each formula, wires from where a
// value is made to where it is used. The scene comes from the engine's Cells adapter
// (escenaDesdeCells) with the cells of a Dag (equations/motor.ts); Cells calculates, the engine
// draws. Dragging a number recalculates with the Dag while it moves and, when it is let go, the
// number is written in the sheet.

import { crearEscena, escenaDesdeCells, type Configuracion, type Escena, type DatosEscena } from '../vendor/motor-esquemas';
import '../vendor/motor-esquemas/estilos';
import type { Workbook, Value } from '../model/types';
import type { Finding } from './audit';
import type { Dag, DagCell } from './dag';
import { diagramCells, type DiagramCells } from './motor';
import { programGroups } from './programGroups';
import type { TexStyle } from '../notation/tex';
import { parseSliderFormula } from '../model/sliderFormula';

/** The skins the equation diagram offers: R2 «Plano técnico» and R3 «Circuito» (R4 is the programs'). */
export const DIAGRAM_SKINS = ['r2', 'r3'] as const;
export type DiagramSkin = (typeof DIAGRAM_SKINS)[number];

/** The book's settings for the diagram, read safely (the skin is R2 or R3). */
export function lookOf(wb: Workbook): Partial<Configuracion> & { piel: DiagramSkin } {
  const saved = (wb.esquema ?? {}) as Partial<Configuracion>;
  return { ...saved, piel: saved.piel === 'r2' ? 'r2' : 'r3' };
}

export interface MotorMounted {
  /** The scene's own element (what is exported). */
  el: HTMLElement;
  /** Resolves once everything is drawn (fonts, cards, wires). */
  ready: Promise<void>;
  escena: Escena;
  cells: DiagramCells;
  /** Gives a number a value (typed by hand) and recalculates the diagram only. */
  setValue(id: string, x: number): void;
  /** The sheet calculated again with the same formulas: its values, without drawing anew. */
  update(wb: Workbook, dag: Dag, computed: Record<string, Record<string, Value>>): void;
  dispose(): void;
}

export interface MountOptions {
  look: Partial<Configuracion>;
  findings?: Finding[];
  style?: TexStyle;
  theme?: 'light' | 'dark';
  /** Draw the «Personalizar» button (not when exporting). */
  panel?: boolean;
  /** The diagram scrolls with the panel around it, not on its own. */
  scroll?: boolean;
  /** A card was touched or «Ir a la celda» chosen: its cell. */
  onSelect?(cell: DagCell): void;
  /** The settings changed from the engine's panel or with Ctrl + wheel. */
  onLook?(c: Configuracion): void;
  /** Cards move by hand; where they were left (by the engine's ids). */
  move?: boolean;
  positions?: DatosEscena['posiciones'];
  onMoved?(pos: NonNullable<DatosEscena['posiciones']>): void;
  folded?: string[];
  /** Cards that call a program and show it open (the engine's ids). */
  opened?: string[];
  /** One was opened or closed, from Cells' menu (escena.abrir) or the engine's: those open now. */
  onOpened?(ids: string[]): void;
  onFolded?(ids: string[]): void;
  /** A number's range typed by hand, by the Dag's name. */
  ranges?: Record<string, { min: number; max: number; step: number }>;
  /** A number was let go after a drag: write it in its cell. */
  onCommit?(cell: DagCell, x: number): void;
  /** A number was touched without dragging it (the Dag's name). */
  onTapDato?(name: string): void;
  /** The small chart's place beside a value (the Dag's name). */
  onSpark?(name: string, place: HTMLElement): void;
}

/** The scene's values from a Dag's calculation: every formula's result, by the engine's id. */
function sceneValues(cells: DiagramCells, outputs: Record<string, number | null>, errors: Record<string, string>, data: Record<string, number>) {
  const v: Record<string, number | string> = {};
  for (const [name, x] of Object.entries(data)) if (cells.ids[name]) v[cells.ids[name]] = x;
  for (const [name, x] of Object.entries(outputs)) if (cells.ids[name] && x !== null && Number.isFinite(x)) v[cells.ids[name]] = Number(x.toPrecision(6));
  for (const [name, e] of Object.entries(errors)) if (cells.ids[name]) v[cells.ids[name]] = e;
  return v;
}

/** Mounts the diagram of `dag` inside `slot` (replacing what was there). */
export function mountMotor(slot: HTMLElement, wb: Workbook, computed: Record<string, Record<string, Value>>, dag: Dag, opts: MountOptions): MotorMounted {
  let cells = diagramCells(wb, computed, dag, { findings: opts.findings, style: opts.style });
  const scene = escenaDesdeCells(cells);
  // The numbers of the Dag are dragged; a formula past the depth limit (a datum here) is not.
  const params = dag.state.parameters as Record<string, { min_value: number; max_value: number; step: number }>;
  let current = dag;
  let values = { ...(dag.state.values as Record<string, number>) };
  for (const d of scene.datos) {
    const name = cells.names[d.id];
    const p = name && params[name];
    const cell = name ? dag.paramCell[name] : undefined;
    const raw = cell ? wb.sheets.find((s) => s.id === cell.sheetId)?.cells[cell.key]?.raw ?? '' : '';
    // a typed number or a slider; another formula (past the depth limit) is not dragged
    if (!p || (raw.startsWith('=') && !parseSliderFormula(raw)) || typeof d.valor !== 'number') continue;
    const typed = opts.ranges?.[name];
    d.ajuste = { min: typed?.min ?? p.min_value, max: typed?.max ?? p.max_value, paso: typed?.step ?? p.step };
  }
  if (opts.positions) scene.posiciones = opts.positions;
  // A card that calls a program can show it beside it (Cells' menu → «Ver COLLATZ por dentro»).
  // The run is asked for when the card is opened: with the values of that moment.
  let groups = programGroups(wb, computed, cells);
  for (const t of scene.tarjetas) {
    const first = groups[t.id];
    if (first) t.grupo = { get nombre() { return (groups[t.id] ?? first).nombre; }, get escena() { return (groups[t.id] ?? first).escena; } };
  }

  const recalc = (end: boolean) => {
    const r = current.recompute(values);
    escena.ponerValores(sceneValues(cells, r.outputs, r.errors, values));
    for (const [name, ok] of Object.entries(r.verdicts)) if (cells.ids[name]) escena.ponerEstado(cells.ids[name], ok);
    if (end) escena.revelar([]);
  };

  const escena = crearEscena(scene, {
    ...opts.look,
    pieles: [...DIAGRAM_SKINS],
    tema: opts.theme === 'dark' ? 'oscuro' : opts.theme === 'light' ? 'claro' : opts.look.tema,
    conPanel: opts.panel !== false,
    desplazar: opts.scroll ?? false,
    // Cells calculates: the engine only shows the values it is given.
    recalcular: false,
    mover: opts.move,
    alMover: (pos) => opts.onMoved?.(pos),
    plegadas: opts.folded,
    abiertos: opts.opened,
    alAbrir: (ids) => opts.onOpened?.(ids),
    alPlegar: (ids) => opts.onFolded?.(ids),
    alCambiarConfig: (c) => opts.onLook?.(c),
    alIrACelda: (ref) => {
      const c = cells.celdas.find((x) => (x.ref ?? x.clave) === ref);
      if (c) opts.onSelect?.({ sheetId: c.hoja, key: c.clave });
    },
    alTocar: (id) => {
      const name = cells.names[id];
      if (name && dag.paramCell[name] && !dag.formulaCell[name]) return opts.onTapDato?.(name);
      const [sheetId, key] = [id.slice(0, id.indexOf('!')), id.slice(id.indexOf('!') + 1)];
      if (sheetId && key && !key.includes(':')) opts.onSelect?.({ sheetId, key });
    },
    alCambiarDato: (id, x, fin) => {
      const name = cells.names[id];
      if (!name) return;
      values = { ...values, [name]: x };
      recalc(fin);
      // while it moves, what depends on it shows its numbers
      if (!fin) escena.revelar(escena.dependientes(id));
      const cell = current.paramCell[name];
      if (fin && cell) opts.onCommit?.(cell, x);
    },
    chispa: (id, lugar) => {
      const name = cells.names[id];
      if (name) opts.onSpark?.(name, lugar);
    },
  });
  // The checks of the Dag (a formula that answers VERDADERO or FALSO).
  const verdicts = (dag.state.verdicts ?? {}) as Record<string, boolean>;
  for (const [name, ok] of Object.entries(verdicts)) if (cells.ids[name]) escena.ponerEstado(cells.ids[name], ok);
  slot.replaceChildren(escena.raiz);

  return {
    el: escena.raiz,
    ready: escena.listo,
    escena,
    cells,
    setValue: (name, x) => {
      values = { ...values, [name]: x };
      recalc(true);
    },
    update: (book, next, comp) => {
      current = next;
      cells = diagramCells(book, comp, next, { findings: opts.findings, style: opts.style });
      groups = programGroups(book, comp, cells);
      values = { ...(next.state.values as Record<string, number>) };
      recalc(true);
    },
    dispose: () => escena.raiz.remove(),
  };
}
