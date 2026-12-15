import { useMemo, useState, useSyncExternalStore } from 'react';
import { exactComplexText, exactDisplay, onExactDisplay } from '../../engine/exact';
import { complexLabel, parseComplex } from '../../engine/complex';
import { PRODUCER_COLORS } from '../../equations/lines';
import { trajectoryOf, type Trajectory } from '../../programs/trajectory';
import { shortValue } from '../../programs/sample';
import type { FrameTrace } from '../../programs/run';
import type { IterateNode, Program, PValue, SheetLink } from '../../programs/types';
import { trajectoryColumns } from '../../programs/toSheet';
import { analyze } from '../../programs/structure';
import { colName } from '../../model/address';
import { ToSheetButton } from '../images/placeContext';
import type { Scrub } from './Recorrer';
import { TrajectoryPlot, type Series } from './Trajectory';

/**
 * Gráfico → A la hoja: `make` builds the rows for where they go; written at the active cell (or
 * at `at`, a table already there). Says where they went, or null when they couldn't be written.
 */
export type ToSheet = (make: (at: { r: number; c: number }) => { rows: string[][]; live: boolean }, at?: { sheetId: string; r: number; c: number }) => { sheetId: string; r: number; c: number } | null;

/** At most this many other starting values to compare. */
export const MAX_COMPARE = 40;

/**
 * The starting values written in the box: one, or several separated by «;» or spaces
 * (1+2i; 6+4i 5), or a run of whole numbers (1..20). Null when one of them isn't a number.
 */
export function startsIn(text: string): string[] | null {
  const out: string[] = [];
  for (const part of text.split(/[;\s]+/).filter(Boolean)) {
    const run = part.match(/^(-?\d+)\.\.(-?\d+)$/);
    if (run) {
      const a = Number(run[1]), b = Number(run[2]);
      const step = a <= b ? 1 : -1;
      for (let x = a; step > 0 ? x <= b : x >= b; x += step) {
        if (out.length >= MAX_COMPARE) break;
        out.push(String(x));
      }
      continue;
    }
    if (!parseComplex(part)) return null;
    out.push(part);
  }
  return out;
}
// Their colors, in fixed order: the Ecuación palette without the blues and violets near the mode's.
const COMPARE_COLORS = PRODUCER_COLORS.filter((c) => c.name !== 'Violeta' && c.name !== 'Azul');

/** The states of the Iterar frames that have something to draw, as «frame · state». */
export function plottable(program: Program, values: Map<string, PValue>): { frame: IterateNode; state: string; trajectory: Trajectory }[] {
  return program.nodes.flatMap((f) =>
    f.kind === 'iterate'
      ? f.states.flatMap((s) => {
          const t = trajectoryOf(values.get(`${f.id}:hist:${s}`));
          return t ? [{ frame: f, state: s, trajectory: t }] : [];
        })
      : [],
  );
}

/** «16 pasos · condición cumplida», from what a frame's ports gave. */
function summary(values: Map<string, PValue> | null, frame: string): string {
  if (!values) return '';
  const steps = values.get(`${frame}:pasos`), why = values.get(`${frame}:motivo`);
  return [steps !== undefined ? `${shortValue(steps)} ${steps === 1 ? 'paso' : 'pasos'}` : '', why !== undefined ? shortValue(why, 40) : ''].filter(Boolean).join(' · ');
}

/**
 * Gráfico: the panel beside the canvas. The path of the sample's values, and of other starting
 * values to compare (kept with the program), each in its color; the state to draw is chosen when
 * there are several.
 */
export function TrajectoryPanel({ program, values, traces, scrub, setScrub, onClose, runFrom, walk, setWalk, setSample, setCompare, setLink, toSheet, theme }: {
  program: Program;
  values: Map<string, PValue>;
  traces: Map<string, FrameTrace>;
  scrub: Scrub | null;
  setScrub(s: Scrub | null): void;
  onClose(): void;
  /** The program run with another first input: the values on its ports. */
  runFrom(start: string): Map<string, PValue> | null;
  /** The compared starting value Recorrer goes through (`values` are its run), or null: the sample. */
  walk: string | null;
  setWalk(start: string | null): void;
  /** Changes the sample (the program's first input's «valor de prueba»). */
  setSample(v: string): void;
  setCompare(list: string[]): void;
  /** Keeps (or forgets) where the live table is, so adding a starting value adds its column. */
  setLink(link: SheetLink | undefined): void;
  toSheet?: ToSheet;
  theme: 'light' | 'dark';
}) {
  const [focus, setFocus] = useState<number | null>(null);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const all = plottable(program, values);
  const [pick, setPick] = useState(0);
  const [draft, setDraft] = useState('');
  const [bad, setBad] = useState(false);
  // The frame Recorrer looks at goes first.
  const fromScrub = scrub ? all.findIndex((a) => a.frame.id === scrub.frame) : -1;
  const chosen = all[pick] && (fromScrub < 0 || all[pick].frame.id === scrub?.frame) ? all[pick] : all[Math.max(0, fromScrub)];
  const compare = program.compare ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const fractions = useSyncExternalStore(onExactDisplay, exactDisplay);
  // Every starting value: the sample's first, then the compared ones. The one Recorrer goes
  // through already ran (`values`); the others run here.
  const sample = analyze(program).inputs[0]?.sample ?? '';
  const starts = [sample, ...compare];
  const walkIndex = walk === null ? 0 : Math.max(0, 1 + compare.indexOf(walk));
  const runs = useMemo(() => starts.map((start, i) => (i === walkIndex ? null : runFrom(start))), [starts.join('|'), walkIndex, runFrom]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!chosen)
    return (
      <aside className="pg-plot-panel" aria-label="Gráfico del recorrido">
        <Bar all={all} chosen={chosen} setPick={setPick} onClose={onClose} />
        <p className="pg-muted pg-plot-empty">Cuando el programa tenga un marco Iterar, acá se dibuja el recorrido de sus valores: cada valor un punto y una flecha al siguiente.</p>
      </aside>
    );

  const hist = `${chosen.frame.id}:hist:${chosen.state}`;
  const valuesOf = (i: number) => (i === walkIndex ? values : runs[i]);
  const paths = starts.map((_, i) => trajectoryOf(valuesOf(i)?.get(hist)));
  const series: Series[] = [];
  const legend: { key: string; label: string; color: string; about: string; index: number; start: number }[] = [];
  starts.forEach((start, i) => {
    const c = COMPARE_COLORS[(i - 1 + COMPARE_COLORS.length) % COMPARE_COLORS.length];
    const color = i === 0 ? 'var(--mode)' : theme === 'dark' ? c.dark : c.light;
    const t = paths[i];
    const key = i === 0 ? 'main' : `${i - 1}:${start}`;
    const label = i === 0 && t ? complexLabel(t.points[0], 6) : start;
    if (t) series.push({ key, label, color, trajectory: t });
    legend.push({ key, label, color, about: t ? summary(valuesOf(i), chosen.frame.id) : 'no se pudo calcular', index: i - 1, start: i });
  });
  const walked = Math.max(0, series.findIndex((x) => x.key === legend[walkIndex]?.key));
  /** Recorrer (and the canvas) go through the i-th starting value. */
  const walkTo = (i: number) => setWalk(i === 0 ? null : starts[i]);
  // Exacto on, but the path went on long enough with decimals for them to round: no fraction fits.
  const walkedPath = paths[walkIndex];
  const rounded = fractions && !!walkedPath && !walkedPath.texts && walkedPath.points.some((z) => !(Number.isInteger(z.re) && Number.isInteger(z.im)) && !exactComplexText(z));

  const link = program.sheetLink?.frame === chosen.frame.id && program.sheetLink.state === chosen.state ? program.sheetLink : undefined;
  /** The columns for these starting values (padded with empty ones to clear a column taken away). */
  const columns = (starts: string[], paths: (Trajectory | null)[], width = starts.length) => (at: { r: number; c: number }) => {
    const t = trajectoryColumns(program, chosen.frame.id, chosen.state, starts, paths, at, colName);
    return { live: t.live, rows: t.rows.map((row) => [...row, ...Array(Math.max(0, width - row.length)).fill('')]) };
  };
  /** A starting value added or taken away: the live table in the sheet follows. */
  const changeCompare = (list: string[]) => {
    setCompare(list);
    setFocus(null);
    setHidden(new Set());
    if (link && toSheet) toSheet(columns([sample, ...list], [], 1 + Math.max(list.length, compare.length)), link);
  };
  const exportData = () => {
    if (!toSheet) return;
    const make = columns(starts, paths);
    let live = false;
    const at = toSheet((pos) => {
      const t = make(pos);
      live = t.live;
      return t;
    });
    if (at) setLink(live ? { ...at, frame: chosen.frame.id, state: chosen.state } : undefined);
  };
  const toggle = (i: number) => {
    const next = new Set(hidden);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setHidden(next);
    if (focus === i) setFocus(null);
  };

  const add = () => {
    const list = startsIn(draft.trim());
    if (!list || !list.length) {
      setBad(!!draft.trim());
      return;
    }
    changeCompare([...new Set([...compare, ...list])].slice(0, MAX_COMPARE));
    setDraft('');
    setBad(false);
  };

  return (
    <aside className="pg-plot-panel" aria-label="Gráfico del recorrido" data-program-plot={program.id}>
      <Bar all={all} chosen={chosen} setPick={setPick} onClose={onClose} />
      <TrajectoryPlot
        series={series}
        state={chosen.state}
        current={scrub?.frame === chosen.frame.id ? scrub.k : null}
        walked={walked}
        onPick={(s, k) => {
          // A point of another path: Recorrer goes through that one, at that round.
          const i = legend.find((l) => l.key === series[s].key)?.start ?? 0;
          const rounds = i === walkIndex ? (traces.get(chosen.frame.id)?.rounds.length ?? 1) : series[s].trajectory.points.length;
          if (i !== walkIndex) walkTo(i);
          setScrub({ frame: chosen.frame.id, k: Math.max(0, Math.min(k, rounds - 1)) });
        }}
        focus={focus}
        setFocus={setFocus}
        hidden={hidden}
      />
      {toSheet && (
        <div className="pg-plot-export">
          <button type="button" className="pill" onClick={exportData} title="Una columna por valor inicial, desde la celda activa. Si una salida del programa da este historial, son fórmulas: siguen al programa, y los valores que agregues acá se suman a la hoja.">
            Datos a la hoja
          </button>
          <ToSheetButton kind="trajectory" id={program.id} title={`Recorrido de ${chosen.state} · ${program.name}`} label="Imagen a la hoja" />
          {link && (
            <span className="pg-muted pg-plot-link">
              en vivo en {colName(link.c)}
              {link.r + 1}
              <button type="button" className="pg-tool" title="Dejar de sumar columnas a la hoja (las que están quedan)" aria-label="Dejar de seguir la tabla de la hoja" onClick={() => setLink(undefined)}>
                ×
              </button>
            </span>
          )}
        </div>
      )}
      <div className="pg-compare">
        <strong className="pg-compare-title">Comparar valores iniciales</strong>
        <ul className="pg-legend" aria-label="Recorridos">
          {legend.map((l) => {
            // The series index in the drawing (a compared value that couldn't run has none).
            const s = series.findIndex((x) => x.key === l.key);
            return (
            <li key={l.key} className={[s >= 0 && focus === s ? 'pg-legend-on' : s >= 0 && hidden.has(s) ? 'pg-legend-off' : '', l.start === walkIndex ? 'pg-legend-walk' : ''].filter(Boolean).join(' ') || undefined}>
              <input type="checkbox" className="pg-legend-show" aria-label={`Mostrar ${l.label}`} title="Mostrar u ocultar este recorrido" checked={s >= 0 && !hidden.has(s)} disabled={s < 0} onChange={() => toggle(s)} />
              {l.index < 0 && editing !== null ? (
                <form
                  className="pg-legend-edit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = editing.trim();
                    if (v && parseComplex(v)) {
                      setSample(v);
                      setEditing(null);
                    }
                  }}
                >
                  <input
                    className={`field${editing.trim() && !parseComplex(editing.trim()) ? ' pg-field-bad' : ''}`}
                    aria-label="Valor de prueba"
                    value={editing}
                    autoFocus
                    spellCheck={false}
                    onChange={(e) => setEditing(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                  />
                  <button type="submit" className="pill">Usar</button>
                </form>
              ) : (
              <button type="button" className="pg-legend-pick" aria-label={`Resaltar ${l.label}`} aria-pressed={focus === s} disabled={s < 0 || hidden.has(s)} title="Resaltar este recorrido (sus vueltas numeradas); otro clic: ver todos" onClick={() => setFocus(focus === s ? null : s)}>
                <i className="pg-swatch" style={{ background: l.color }} />
                <span className="pg-legend-start">{l.label}</span>
              </button>
              )}
              {l.index < 0 && editing === null && (
                <button type="button" className="pg-tool" aria-label="Cambiar el valor de prueba" title="Cambiar el valor de prueba (el de la Entrada)" onClick={() => setEditing(sample)}>
                  ✎
                </button>
              )}
              <span className="pg-muted pg-legend-about">
                {l.index < 0 ? `valor de prueba · ${l.about}` : l.about}
                {l.start === walkIndex && series.length > 1 ? ' · en Recorrer' : ''}
              </span>
              {l.start !== walkIndex && s >= 0 && (
                <button type="button" className="pill pg-legend-walk-btn" aria-label={`Recorrer ${l.label}`} title="Recorrer las vueltas de este valor inicial (el lienzo muestra sus valores)" onClick={() => walkTo(l.start)}>
                  Recorrer
                </button>
              )}
              {l.index >= 0 && (
                <button type="button" className="pg-tool" aria-label={`Quitar ${l.label}`} title="Quitar" onClick={() => changeCompare(compare.filter((_, j) => j !== l.index))}>
                  ×
                </button>
              )}
            </li>
            );
          })}
        </ul>
        {compare.length < MAX_COMPARE ? (
          <form
            className="pg-compare-add"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <input
              className={`field${bad ? ' pg-field-bad' : ''}`}
              aria-label="Otro valor inicial"
              title="Uno o varios, separados por ; o espacios (1+2i; 6+4i), o una serie de enteros: 1..20"
              placeholder="otros valores: 1+2i; 6+4i o 1..20"
              value={draft}
              spellCheck={false}
              onChange={(e) => {
                setDraft(e.target.value);
                setBad(false);
              }}
            />
            <button type="submit" className="pill">
              Agregar
            </button>
          </form>
        ) : (
          <p className="pg-plot-note">Hasta {MAX_COMPARE} valores para comparar.</p>
        )}
        {bad && <p className="pg-plot-note pg-bad">Escribí números separados por ; o espacios (7; 2,5; 1+2i) o una serie como 1..20.</p>}
        {rounded && (
          <p className="pg-plot-note">
            Con Fracción, algunos valores siguen en decimal: después de muchas vueltas con decimales se redondean y ya no son una fracción exacta. Para que lo sean todos, marcá «fracciones exactas» en el marco Iterar.
          </p>
        )}
      </div>
    </aside>
  );
}

function Bar({ all, chosen, setPick, onClose }: { all: ReturnType<typeof plottable>; chosen: ReturnType<typeof plottable>[number] | undefined; setPick(i: number): void; onClose(): void }) {
  return (
    <div className="pg-plot-bar">
      <strong>Gráfico</strong>
      {all.length > 1 && chosen && (
        <select className="pg-select" aria-label="Qué dibujar" value={all.indexOf(chosen)} onChange={(e) => setPick(Number(e.target.value))}>
          {all.map((a, i) => (
            <option key={`${a.frame.id}:${a.state}`} value={i}>
              {(a.frame.label || 'Iterar') + ' · ' + a.state}
            </option>
          ))}
        </select>
      )}
      <button type="button" className="pg-tool" aria-label="Cerrar el gráfico" title="Cerrar" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
