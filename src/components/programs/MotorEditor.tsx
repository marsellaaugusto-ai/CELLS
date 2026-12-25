import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { abrirMenu, crearEditor, type Configuracion, type Editor, type EstadoEditor } from '../../vendor/motor-esquemas';
import '../../vendor/motor-esquemas/estilos';
import { newId } from '../../model/types';
import { cellsCalc } from '../../programs/motorCalc';
import { fromEngine, limits, toEngine, type EngineInput, type EngineProgram } from '../../programs/motorEditor';
import { variableProblem } from '../../programs/ports';
import { PROGRAM_TEMPLATES, programFrom } from '../../programs/templates';
import type { Program } from '../../programs/types';
import { readPref, writePref } from '../../storage/prefs';
import { afterRelease } from '../afterRelease';

// motor-esquemas' node editor (R4) on a program of the book: nodes written as text («y = 2*x»),
// joined by name. Cells reads the formulas and calculates them (motorCalc.ts), turns the program
// into the engine's and back (motorEditor.ts), and adds what is its own: the templates in the bar,
// the inputs and the Gráfico (children) under the diagram. Each change is saved in the book with
// one edit; a change made elsewhere (undo, another person) starts the editor again with it.

const PREF = 'cells:pgMotorConfig';
const contents = (p: Pick<Program, 'nodes' | 'wires'>) => JSON.stringify([p.nodes, p.wires]);
/** Which program the editor's one was made from: a template loaded in it is another. */
const origin = (p: EngineProgram) => p.base.nodes.map((n) => n.id).join();

export function MotorEditor({ program, change, functions, theme, children }: {
  program: Program;
  change(fn: (p: Program) => Program): void;
  functions: Parameters<typeof cellsCalc>[0];
  theme: 'light' | 'dark';
  /** Under the diagram: the Gráfico, with its comparisons. */
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [shown, setShown] = useState<EngineProgram | null>(null);
  const calc = useMemo(() => cellsCalc(functions), [functions]);
  const live = useRef({ calc, change });
  live.current = { calc, change };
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
    const made = crearEditor(live.current.calc.withSamples(first), {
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
            const fits = PROGRAM_TEMPLATES.map((t) => ({ t, p: programFrom(t, []) })).filter((x) => !limits(x.p).length);
            abrirMenu(r.left, r.bottom + 4, 'Plantillas', [{
              items: fits.map(({ t, p }) => ({ tipo: 'accion', etiqueta: t.title, accion: () => void ed.cargar(live.current.calc.withSamples(toEngine(p).program)) })),
            }], ed.escena().raiz);
          };
          place.append(b);
        },
        // Called with every change, on the same element: React draws in it what is new.
        panel: (place, state: EstadoEditor) => {
          setHost(place);
          setShown(state.programa as EngineProgram);
        },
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
    };
    el.addEventListener('keydown', own);
    return () => el.removeEventListener('keydown', own);
  }, []);

  const setInputs = (entradas: EngineInput[]) => {
    if (shown) editor.current?.cargar(live.current.calc.withSamples({ ...shown, entradas }));
  };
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
      {host && shown && !why.length && createPortal(
        <div className="pg-engine-panel">
          <Inputs list={shown.entradas} onChange={setInputs} />
          {children}
        </div>,
        host,
      )}
    </>
  );
}

/** The program's inputs with their trial value: the engine's editor draws them but has no way to change them. */
function Inputs({ list, onChange }: { list: EngineInput[]; onChange(list: EngineInput[]): void }) {
  const [name, setName] = useState('');
  const problem = !name ? null : variableProblem(name) ?? (list.some((e) => e.nombre.toLowerCase() === name.toLowerCase()) ? `Ya hay una entrada «${name}»` : null);
  return (
    <div className="pg-engine-inputs" role="group" aria-label="Entradas del programa">
      <strong>Entradas</strong>
      {list.map((e) => (
        <label key={e.id}>
          <span>{e.nombre}</span>
          <input
            key={e.sample}
            defaultValue={e.sample}
            aria-label={`Valor de prueba de ${e.nombre}`}
            onKeyDown={(k) => k.key === 'Enter' && k.currentTarget.blur()}
            onBlur={(b) => {
              const sample = b.currentTarget.value.trim();
              if (sample !== e.sample) afterRelease(() => onChange(list.map((x) => (x.id === e.id ? { ...x, sample } : x))));
            }}
          />
          <button type="button" className="pg-tool" aria-label={`Sacar la entrada ${e.nombre}`} title="Sacar esta entrada" onClick={() => onChange(list.filter((x) => x.id !== e.id))}>×</button>
        </label>
      ))}
      <form
        onSubmit={(s) => {
          s.preventDefault();
          if (!name || problem) return;
          onChange([...list, { id: newId(), nombre: name, sample: '1' }]);
          setName('');
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value.trim())} placeholder="otra entrada" aria-label="Nombre de otra entrada" aria-invalid={!!problem} />
        <button type="submit" className="pg-add" disabled={!name || !!problem}>Agregar entrada</button>
        {problem && <span className="pg-bad">{problem}</span>}
      </form>
    </div>
  );
}
