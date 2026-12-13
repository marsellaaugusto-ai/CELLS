import { useMemo, useState } from 'react';
import { complexLabel, parseComplex } from '../../engine/complex';
import { PRODUCER_COLORS } from '../../equations/lines';
import { trajectoryOf, type Trajectory } from '../../programs/trajectory';
import { shortValue } from '../../programs/sample';
import type { FrameTrace } from '../../programs/run';
import type { IterateNode, Program, PValue } from '../../programs/types';
import type { Scrub } from './Recorrer';
import { TrajectoryPlot, type Series } from './Trajectory';

/** At most this many other starting values to compare. */
const MAX_COMPARE = 6;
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
export function TrajectoryPanel({ program, values, traces, scrub, setScrub, onClose, runFrom, setCompare, theme }: {
  program: Program;
  values: Map<string, PValue>;
  traces: Map<string, FrameTrace>;
  scrub: Scrub | null;
  setScrub(s: Scrub | null): void;
  onClose(): void;
  /** The program run with another first input: the values on its ports. */
  runFrom(start: string): Map<string, PValue> | null;
  setCompare(list: string[]): void;
  theme: 'light' | 'dark';
}) {
  const all = plottable(program, values);
  const [pick, setPick] = useState(0);
  const [draft, setDraft] = useState('');
  const [bad, setBad] = useState(false);
  // The frame Recorrer looks at goes first.
  const fromScrub = scrub ? all.findIndex((a) => a.frame.id === scrub.frame) : -1;
  const chosen = all[pick] && (fromScrub < 0 || all[pick].frame.id === scrub?.frame) ? all[pick] : all[Math.max(0, fromScrub)];
  const compare = program.compare ?? [];
  const others = useMemo(() => compare.map((start) => ({ start, values: runFrom(start) })), [compare.join('|'), runFrom]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!chosen)
    return (
      <aside className="pg-plot-panel" aria-label="Gráfico del recorrido">
        <Bar all={all} chosen={chosen} setPick={setPick} onClose={onClose} />
        <p className="pg-muted pg-plot-empty">Cuando el programa tenga un marco Iterar, acá se dibuja el recorrido de sus valores: cada valor un punto y una flecha al siguiente.</p>
      </aside>
    );

  const hist = `${chosen.frame.id}:hist:${chosen.state}`;
  const mainStart = complexLabel(chosen.trajectory.points[0], 6);
  const series: Series[] = [{ key: 'main', label: mainStart, color: 'var(--mode)', trajectory: chosen.trajectory }];
  const legend = [{ key: 'main', label: mainStart, color: 'var(--mode)', about: summary(values, chosen.frame.id), index: -1 }];
  others.forEach((o, i) => {
    const c = COMPARE_COLORS[i % COMPARE_COLORS.length];
    const color = theme === 'dark' ? c.dark : c.light;
    const t = o.values ? trajectoryOf(o.values.get(hist)) : null;
    if (t) series.push({ key: `${i}:${o.start}`, label: o.start, color, trajectory: t });
    legend.push({ key: `${i}:${o.start}`, label: o.start, color, about: t ? summary(o.values, chosen.frame.id) : 'no se pudo calcular', index: i });
  });

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    if (!parseComplex(text)) {
      setBad(true);
      return;
    }
    setCompare([...compare, text].slice(0, MAX_COMPARE));
    setDraft('');
    setBad(false);
  };

  return (
    <aside className="pg-plot-panel" aria-label="Gráfico del recorrido">
      <Bar all={all} chosen={chosen} setPick={setPick} onClose={onClose} />
      <TrajectoryPlot
        series={series}
        state={chosen.state}
        current={scrub?.frame === chosen.frame.id ? scrub.k : null}
        onPick={(k) => setScrub({ frame: chosen.frame.id, k: Math.max(0, Math.min(k, (traces.get(chosen.frame.id)?.rounds.length ?? 1) - 1)) })}
      />
      <div className="pg-compare">
        <strong className="pg-compare-title">Comparar valores iniciales</strong>
        <ul className="pg-legend" aria-label="Recorridos">
          {legend.map((l) => (
            <li key={l.key}>
              <i className="pg-swatch" style={{ background: l.color }} />
              <span className="pg-legend-start">{l.label}</span>
              <span className="pg-muted pg-legend-about">{l.index < 0 ? `valor de prueba · ${l.about}` : l.about}</span>
              {l.index >= 0 && (
                <button type="button" className="pg-tool" aria-label={`Quitar ${l.label}`} title="Quitar" onClick={() => setCompare(compare.filter((_, j) => j !== l.index))}>
                  ×
                </button>
              )}
            </li>
          ))}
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
              placeholder="otro valor inicial: 1+2i"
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
        {bad && <p className="pg-plot-note pg-bad">Escribí un número: 7, 2,5 o 1+2i.</p>}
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
