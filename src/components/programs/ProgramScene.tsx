import { useEffect, useMemo, useRef } from 'react';
import { crearEscena, type Configuracion, type PosicionNodo } from '../../vendor/motor-esquemas';
import '../../vendor/motor-esquemas/estilos';
import { frameValues, programScene } from '../../programs/motorScene';
import type { RunResult } from '../../programs/run';
import type { Program } from '../../programs/types';
import { readPref, writePref } from '../../storage/prefs';

// The program drawn by motor-esquemas in its R4 skin («marco con juntas»): the same nodes, values
// and frames as the editor's canvas, where they are on it, with the engine's cards, frames and
// wires. Cards move by their title (the canvas follows); touching one goes back to the canvas with
// that node selected; a frame's menu goes through its rounds (Recorrer). The engine's settings
// (notation, palette…) open from its gear button and are kept in this browser.

const PREF = 'cells:pgMotorConfig';

export function ProgramScene({ program, run, theme, onPick, onMove }: {
  program: Program;
  run: RunResult | null;
  theme: 'light' | 'dark';
  /** A card or a pill was touched: its node. */
  onPick(id: string): void;
  /** Nodes were moved by hand: where each outer node was left (canvas pixels). */
  onMove?(pos: Record<string, PosicionNodo>): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const move = useRef(onMove);
  move.current = onMove;
  const scene = useMemo(() => programScene(program, run), [program, run]);
  // The scene without its positions: moving a card by hand doesn't draw it all again.
  const sceneKey = useMemo(() => JSON.stringify({ ...scene, posiciones: undefined }), [scene]);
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
      alMover: (pos) => move.current?.(pos),
      alCambiarConfig: (c) => writePref(PREF, { ...c, piel: undefined, tema: undefined }),
    });
    el.replaceChildren(esc.raiz);
    esc.ponerValores(frameValues(program, run));
    // The engine finishes its drawing (measures, wires, joints) once `listo` is asked for.
    void esc.listo;
    return () => esc.raiz.remove();
    // Positions moved here come back in `program`: the scene is drawn again only when something else changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneKey, theme]);
  return <div className="pg-scene" ref={box} aria-label="El programa en R4" />;
}
