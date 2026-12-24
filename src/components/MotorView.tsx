import { useEffect, useMemo, useRef } from 'react';
import { crearEscena, escenaDesdeCells, type Configuracion } from '../vendor/motor-esquemas-2';
import '../vendor/motor-esquemas-2/estilos';
import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import type { DagCell } from '../equations/dag';
import type { Finding } from '../equations/audit';
import { motorCells } from '../equations/motor';
import { readPref, writePref } from '../storage/prefs';

// The new Esquema, drawn by the main of motor-esquemas (src/vendor/motor-esquemas-2) instead of
// the older copy. Shown behind the «Esquema nuevo» option, to compare the two drawings. Its skin is
// R2 or R3, chosen in Cells' strip (R4 is the programs' look); the engine's other settings
// (horizontal or vertical cards, notation, palette…) open from its gear button and are kept in
// this browser.

interface Props {
  wb: Workbook;
  evaluation: Evaluation;
  root: DagCell;
  roots?: DagCell[];
  depth: number;
  theme: 'dark' | 'light';
  /** The audit's findings, marked on the cards they belong to. */
  findings?: Finding[] | null;
  onSelect(cell: DagCell): void;
  /** The skin: R2 «Plano técnico» or R3 «Circuito». */
  piel: MotorPiel;
  /** The skin was changed from the engine's own panel. */
  onPiel(p: MotorPiel): void;
}

export type MotorPiel = 'r2' | 'r3';

const PREF = 'cells:motorConfig';

export function MotorView({ wb, evaluation, root, roots, depth, theme, findings, onSelect, piel, onPiel }: Props) {
  const box = useRef<HTMLDivElement>(null);
  // The callbacks change on every render of App: kept in a ref, so the scene isn't drawn again for that.
  const calls = useRef({ onSelect, onPiel });
  calls.current = { onSelect, onPiel };
  const scheme = useMemo(
    () => motorCells(wb, evaluation.values, roots?.length ? roots : [root], { depth, maxFormulas: roots && roots.length > 1 ? 40 : 30, findings: findings ?? undefined }),
    [wb, evaluation, root, roots, depth, findings],
  );
  useEffect(() => {
    const el = box.current;
    if (!el || !scheme.celdas.some((c) => c.formula)) return;
    // «Ir a la celda» on a card gives the address as shown: B7, or 'Hoja 2'!B7
    const byRef = new Map(scheme.celdas.map((c) => [c.ref ?? c.clave, { sheetId: c.hoja, key: c.clave }]));
    const saved = readPref<Partial<Configuracion>>(PREF, {});
    const scene = crearEscena(escenaDesdeCells(scheme), {
      ...saved,
      piel,
      tema: theme === 'dark' ? 'oscuro' : 'claro',
      alIrACelda: (ref) => {
        const cell = byRef.get(ref);
        if (cell) calls.current.onSelect(cell);
      },
      alCambiarConfig: (c) => {
        writePref(PREF, { ...c, tema: undefined, piel: undefined });
        if (c.piel === 'r2' || c.piel === 'r3') calls.current.onPiel(c.piel);
      },
    });
    el.replaceChildren(scene.raiz);
    return () => scene.raiz.remove();
  }, [scheme, theme, piel]);

  if (!scheme.celdas.some((c) => c.formula)) return <p className="eq-empty">Elegí una celda con una fórmula para ver su esquema.</p>;
  return (
    <div className="motor-view">
      <div ref={box} />
      {scheme.cut > 0 && <p className="eq-cut">{scheme.cut === 1 ? 'Una fórmula quedó afuera' : `${scheme.cut} fórmulas quedaron afuera`} por la profundidad o el tamaño del esquema.</p>}
    </div>
  );
}
