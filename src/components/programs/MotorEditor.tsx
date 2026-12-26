import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { abrirMenu, crearEditor, type Configuracion, type Editor } from '../../vendor/motor-esquemas';
import '../../vendor/motor-esquemas/estilos';
import { cellsCalc } from '../../programs/motorCalc';
import { exactIds, fromEngine, limits, toEngine, type EngineProgram } from '../../programs/motorEditor';
import { PROGRAM_TEMPLATES, programFrom } from '../../programs/templates';
import type { Program } from '../../programs/types';
import { readPref, writePref } from '../../storage/prefs';

// motor-esquemas' node editor (R4) on a program of the book: nodes written as text («y = 2*x»),
// joined by name. Cells reads the formulas and calculates them (motorCalc.ts), turns the program
// into the engine's and back (motorEditor.ts), and adds what is its own: the templates in the bar
// and the Gráfico (children) under the diagram. The inputs, the cases and the frames are changed in
// the engine's own menus (right click). Each change is saved in the book with
// one edit; a change made elsewhere (undo, another person) starts the editor again with it.

const PREF = 'cells:pgMotorConfig';
const contents = (p: Pick<Program, 'nodes' | 'wires'>) => JSON.stringify([p.nodes, p.wires]);
/** Which program the editor's one was made from: a template loaded in it is another. */
const origin = (p: EngineProgram) => p.base.nodes.map((n) => n.id).join();

export function MotorEditor({ program, change, functions, theme, onRound, children }: {
  program: Program;
  change(fn: (p: Program) => Program): void;
  functions: Parameters<typeof cellsCalc>[0];
  theme: 'light' | 'dark';
  /** A round of a frame was chosen, from 0 (null: back to the end). */
  onRound?(frame: string, k: number | null): void;
  /** Under the diagram: the Gráfico, with its comparisons. */
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  /** The program being calculated: the editor's, or the first one while the editor is being made. */
  const current = useRef<EngineProgram | null>(null);
  const calc = useMemo(
    () => cellsCalc(functions, () => {
      const p = (editor.current?.programa() as EngineProgram | undefined) ?? current.current;
      return p ? exactIds(p) : new Set();
    }),
    [functions],
  );
  const live = useRef({ calc, change, onRound });
  live.current = { calc, change, onRound };
  /** What the book has from this editor: when the program comes back like this there is nothing to do. */
  const saved = useRef('');
  const why = useMemo(() => limits(program), [program]);
  const now = contents(program);
  const drawnTheme = useRef(theme);

  useEffect(() => {
    const el = box.current;
    if (!el || why.length) {
      editor.current = null;
      saved.current = '';
      return;
    }
    if (editor.current && saved.current === now && drawnTheme.current === theme) return;
    drawnTheme.current = theme;
    saved.current = now;
    const { program: first } = toEngine(program);
    let from = origin(first);
    const look = readPref<Partial<Configuracion>>(PREF, {});
    editor.current = null;
    current.current = live.current.calc.withSamples(first);
    const made = crearEditor(current.current, {
      densidad: 'compacta',
      escala: 0.85,
      ...look,
      piel: 'r4',
      pieles: ['r4'],
      tema: theme === 'dark' ? 'oscuro' : 'claro',
      titulo: program.name,
      recalcular: false,
      mover: true,
      calculoPropio: { leer: (...a) => live.current.calc.leer(...a), calcular: (n, v) => live.current.calc.calcular(n, v) },
      alCambiarConfig: (c) => writePref(PREF, { ...c, piel: undefined, tema: undefined }),
      alElegirVuelta: (id, k) => live.current.onRound?.(id, k),
      alCambiar: (p) => {
        const ep = p as EngineProgram;
        const next = fromEngine(ep);
        saved.current = contents(next);
        // A template brings its own compared values; else those of the book stay (the Gráfico changes them there).
        const loaded = origin(ep) !== from;
        from = origin(ep);
        live.current.change((cur) => ({ ...cur, nodes: next.nodes, wires: next.wires, ...(loaded ? { compare: next.compare, sheetLink: undefined } : {}) }));
      },
      agregados: {
        barra: (place, ed) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'pg-add pg-engine-templates';
          b.textContent = 'Plantillas ▾';
          b.title = 'Cambia el programa entero por una plantilla (se puede deshacer)';
          b.onclick = () => {
            const r = b.getBoundingClientRect();
            abrirMenu(r.left, r.bottom + 4, 'Plantillas', [{
              items: PROGRAM_TEMPLATES.map((t) => ({ tipo: 'accion', etiqueta: t.title, accion: () => void ed.cargar(live.current.calc.withSamples(toEngine(programFrom(t, [])).program)) })),
            }], ed.escena().raiz);
          };
          place.append(b);
        },
        menuMarco: (id, ed) => {
          const p = ed.programa() as EngineProgram;
          const m = p.marcos.find((x) => x.id === id);
          if (!m || m.tipo === 'paraCada') return [];
          return [{
            items: [{
              tipo: 'casilla',
              etiqueta: 'Fracciones exactas',
              valor: !!m.exacto,
              alCambiar: (on) => void ed.cargar({ ...p, marcos: p.marcos.map((x) => (x.id === id ? { ...x, exacto: on || undefined } : x)) } as EngineProgram),
            }],
          }];
        },
        // Called with every change, on the same element: React draws in it.
        panel: setHost,
      },
    });
    editor.current = made;
    el.replaceChildren(made.raiz);
    made.redibujar();
    // `program` by its contents; the editor stays while they are its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, theme, why.length]);

  // Undo and redo with the keyboard are the editor's own here (it saves what they leave), not the sheet's too.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const own = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase()) && e.defaultPrevented) e.stopPropagation();
      // (a key that changed the program drew it again, and the node that had the keyboard is gone: it stays in the editor, for the next one)
      if (el.ownerDocument.activeElement === el.ownerDocument.body) el.querySelector<HTMLElement>('.edt')?.focus({ preventScroll: true });
    };
    el.addEventListener('keydown', own);
    return () => el.removeEventListener('keydown', own);
  }, []);

  const hidden = useMemo(() => (why.length ? [] : toEngine(program).hidden), [program, why.length]);

  return (
    <>
      {why.length > 0 && (
        <div className="pg-engine-no" role="status">
          <p>Este programa no se puede editar en R4: {why.join('; ')}.</p>
          <p>Seguí editándolo en el lienzo.</p>
        </div>
      )}
      {hidden.length > 0 && <p className="pg-engine-note">No se ven acá, pero se guardan igual: {hidden.join(', ')}.</p>}
      <div className="pg-engine" ref={box} hidden={why.length > 0} aria-label="Editor en R4" role="group" />
      {host && !why.length && createPortal(<div className="pg-engine-panel">{children}</div>, host)}
    </>
  );
}
