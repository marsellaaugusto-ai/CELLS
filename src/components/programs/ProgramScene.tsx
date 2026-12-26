import { useEffect, useMemo, useRef } from 'react';
import { crearEscena, type Configuracion, type Escena, type PosicionNodo, type RecorridoMarco } from '../../vendor/motor-esquemas';
import '../../vendor/motor-esquemas/estilos';
import { chartId, chartPlace, chartSpot, setPath } from '../../programs/framePath';
import { frameValues, programScene } from '../../programs/motorScene';
import type { RunResult } from '../../programs/run';
import { isFrame, type Program } from '../../programs/types';
import { readPref, writePref } from '../../storage/prefs';

// The program drawn by motor-esquemas in its R4 skin («marco con juntas»): the same nodes, values
// and frames as the editor's canvas, where they are on it, with the engine's cards, frames and
// wires. Cards move by their title (the canvas follows); touching one goes back to the canvas with
// that node selected; a frame's menu goes through its rounds (Recorrer) and shows the chart of
// them, which is saved with the program. The engine's settings
// (notation, palette…) open from its gear button and are kept in this browser.

const PREF = 'cells:pgMotorConfig';

/** The outer frames' charts, as the book has them: what each shows and where it was left. */
const chartsOf = (p: Program) => new Map(p.nodes.filter(isFrame).filter((f) => !f.parent).map((f) => [f.id, { path: JSON.stringify(f.path), at: JSON.stringify(f.pathAt) }]));

export function ProgramScene({ program, run, theme, onPick, onMove, onPath, onRound }: {
  program: Program;
  run: RunResult | null;
  theme: 'light' | 'dark';
  /** A card or a pill was touched: its node. */
  onPick(id: string): void;
  /** Nodes were moved by hand: where each outer node was left (canvas pixels). */
  onMove?(pos: Record<string, PosicionNodo>): void;
  /** A frame's chart was shown or changed, or taken away (null). */
  onPath?(frame: string, r: RecorridoMarco | null): void;
  /** A round of a frame was chosen, from 0 (null: back to the end). */
  onRound?(frame: string, k: number | null): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const move = useRef(onMove);
  move.current = onMove;
  const path = useRef(onPath);
  path.current = onPath;
  const round = useRef(onRound);
  round.current = onRound;
  const latest = useRef(program);
  latest.current = program;
  const drawn = useRef<{ scene: Escena; charts: ReturnType<typeof chartsOf> } | null>(null);
  const held = useRef(false);
  const scene = useMemo(() => programScene(program, run), [program, run]);
  // The scene without its positions and its charts: moving a card by hand or changing a chart doesn't draw it all again.
  const sceneKey = useMemo(() => JSON.stringify({ ...scene, posiciones: undefined, marcos: scene.marcos?.map((m) => ({ ...m, recorrido: undefined })) }), [scene]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ids = new Set(program.nodes.map((n) => n.id));
    const saved = readPref<Partial<Configuracion>>(PREF, {});
    const esc = crearEscena(scene, {
      // A program has many nodes: compact and a bit smaller than the Esquema, unless chosen otherwise.
      densidad: 'compacta',
      escala: 0.85,
      ...saved,
      piel: 'r4',
      pieles: ['r4'],
      tema: theme === 'dark' ? 'oscuro' : 'claro',
      // Cells calculates the program: the engine only shows the values of its run.
      recalcular: false,
      alTocar: (id) => ids.has(id) && pick.current(id),
      mover: !!move.current,
      alMover: (pos) => {
        for (const [id, c] of drawn.current?.charts ?? []) {
          const at = chartPlace(pos, id);
          if (at) c.at = JSON.stringify(at);
        }
        move.current?.(pos);
      },
      // Also called when the change came from here (below): what the book already has is no change.
      alCambiarRecorrido: (id, r) => {
        const next = setPath(latest.current, id, r);
        const c = chartsOf(next).get(id);
        if (c) drawn.current?.charts.set(id, c);
        if (next !== latest.current) path.current?.(id, r);
      },
      alElegirVuelta: (id, k) => round.current?.(id, k),
      alCambiarConfig: (c) => writePref(PREF, { ...c, piel: undefined, tema: undefined }),
    });
    drawn.current = { scene: esc, charts: chartsOf(program) };
    el.replaceChildren(esc.raiz);
    esc.ponerValores(frameValues(program, run));
    if (held.current) el.focus({ preventScroll: true });
    return () => {
      // Drawn again with the keyboard in it: it stays in the drawing (for the next Ctrl+Z).
      held.current = esc.raiz.contains(el.ownerDocument.activeElement) || el.ownerDocument.activeElement === el;
      esc.raiz.remove();
    };
    // Positions moved here come back in `program`: the scene is drawn again only when something else changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneKey, theme]);
  // A chart changed elsewhere (undo, another person): the scene shows it, and keeps its focus and its round.
  useEffect(() => {
    const d = drawn.current, el = box.current;
    if (!d || !el) return;
    const doc = el.ownerDocument, inside = el.contains(doc.activeElement);
    for (const f of program.nodes.filter(isFrame)) {
      const now = chartsOf(program).get(f.id), was = d.charts.get(f.id);
      if (!now || !was || (now.path === was.path && now.at === was.at)) continue;
      d.charts.set(f.id, now);
      // (with its place too, when that is what changed: null puts it beside its frame)
      d.scene.ponerRecorrido(f.id, f.path ?? null, now.at === was.at ? undefined : chartSpot(f)[chartId(f.id)] ?? null);
    }
    // (the engine makes the frame again, and the keyboard was in the one before: it stays in the drawing, for the next Ctrl+Z)
    if (inside && !el.contains(doc.activeElement)) el.focus({ preventScroll: true });
  }, [program]);
  return <div className="pg-scene" ref={box} tabIndex={-1} aria-label="El programa en R4" />;
}
