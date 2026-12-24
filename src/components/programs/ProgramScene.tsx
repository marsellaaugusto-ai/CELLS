import { useEffect, useMemo, useRef } from 'react';
import { crearEscena, type Configuracion } from '../../vendor/motor-esquemas-2';
import '../../vendor/motor-esquemas-2/estilos';
import { programScene } from '../../programs/motorScene';
import type { RunResult } from '../../programs/run';
import type { Program } from '../../programs/types';
import { readPref, writePref } from '../../storage/prefs';

// The program drawn by motor-esquemas in its R4 skin («marco con juntas»): the same nodes, values
// and frames as the editor's canvas, with the engine's cards, frames and wires. Only to look at:
// touching a card goes back to the canvas with that node selected. The engine's settings (cards
// across or down, notation, palette…) open from its gear button and are kept in this browser.

const PREF = 'cells:pgMotorConfig';

export function ProgramScene({ program, run, theme, onPick }: {
  program: Program;
  run: RunResult | null;
  theme: 'light' | 'dark';
  /** A card or a pill was touched: its node. */
  onPick(id: string): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const scene = useMemo(() => programScene(program, run), [program, run]);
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
      tema: theme === 'dark' ? 'oscuro' : 'claro',
      // Cells calculates the program: the engine only shows the values of its run.
      recalcular: false,
      alTocar: (id) => ids.has(id) && pick.current(id),
      alCambiarConfig: (c) => writePref(PREF, { ...c, piel: undefined, tema: undefined }),
    });
    el.replaceChildren(esc.raiz);
    // The fonts arrive after the first drawing: the cards are measured again then.
    let gone = false;
    void document.fonts?.ready.then(() => !gone && esc.redibujar());
    return () => {
      gone = true;
      esc.raiz.remove();
    };
  }, [scene, theme, program.nodes]);
  return <div className="pg-scene" ref={box} aria-label="El programa en R4" />;
}
