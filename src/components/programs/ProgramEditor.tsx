import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { Workbook } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { EXTRA_FUNCTIONS } from '../../engine/functions';
import { programFunctions } from '../../programs/functions';
import { runProgram } from '../../programs/run';
import { analyze } from '../../programs/structure';
import { sampleValues } from '../../programs/sample';
import { popoutKeys } from '../displays/hostDoc';
import { setPath } from '../../programs/framePath';
import { addNode, bounds, freeSpot, connect, deleteNode, descendants, disconnect, duplicateNode, isInside, stepName, moveNode, moveNodes, newNode, resizeFrame, updateNode } from '../../programs/edit';
import { frameMin, loopPath, nodeWidth, portSpot, wirePath } from '../../programs/layout';
import { varTex } from '../../programs/tex';
import { MathTex } from '../MathTex';
import { wireColors } from './wireColors';
import type { LineOptions } from '../../equations/lines';
import { isFrame, type FrameNode, type NodeKind, type Program, type ProgramNode } from '../../programs/types';
import { clampZoom, usePinchZoom, ZoomControl } from '../Zoom';
import { dragSeparator } from '../dragSeparator';
import { readPref, writePref } from '../../storage/prefs';
import { NodeCard, KIND_NAME } from './NodeCard';
import { FrameBox, FramePorts } from './FrameBox';
import type { WireStart } from './PortDot';
import { Recorrer, type Scrub } from './Recorrer';
import { MotorEditor } from './MotorEditor';
import { ProgramScene } from './ProgramScene';
import { QuickAdd } from './QuickAdd';
import { plottable, TrajectoryPanel, type ToSheet } from './TrajectoryPanel';
import { nameOf, quickNode, quickStep, type QuickFrom } from '../../programs/quick';

/** The canvas's zoom: from far enough to see a large program to close enough to read every detail. */
const PG_ZOOM = { min: 0.25, max: 4 };
/** Below this the names on the nodes can't be read: fitting a program stops here (and it scrolls). */
const READABLE = 0.75;
const ADD: NodeKind[] = ['input', 'value', 'formula', 'cases', 'stop', 'iterate', 'each', 'output'];
const ADD_HELP: Record<NodeKind, string> = {
  input: 'Un argumento de la función: =PROGRAMA(A1) le da el valor de A1',
  value: 'Un valor fijo: 2, 1+2i, {1;2;3}',
  formula: 'Cualquier fórmula de la hoja; sus variables (n, x, z…) son sus entradas',
  cases: 'Elige una fórmula según la primera condición que se cumple',
  stop: 'Corta las vueltas de un Iterar cuando su condición se cumple, antes de la vuelta',
  iterate: 'Repite lo que tiene adentro: cada vuelta, el valor nuevo pasa a ser el actual',
  each: 'Hace lo de adentro una vez por cada elemento de una lista',
  output: 'Un resultado del programa',
};

type Drag =
  | { kind: 'move'; id: string; dx: number; dy: number; startX: number; startY: number; ratio: number }
  | { kind: 'resize'; id: string; w: number; h: number; startX: number; startY: number; ratio: number; w0: number; h0: number }
  | { kind: 'wire'; start: WireStart; x: number; y: number };

/** Programas: the program drawn as nodes and wires, tried with its sample values as it is edited. */
export function ProgramEditor({ wb, program, edit, onCreate, theme = 'light', lines, toSheet }: {
  wb: Workbook;
  program: Program | undefined;
  edit(e: Edit): void;
  onCreate(): void;
  /** Wire colors have a light and a dark version, as in the Ecuación diagram. */
  theme?: 'light' | 'dark';
  /** Line types for each color, shared with the Ecuación diagram. */
  lines?: LineOptions;
  /** Gráfico → A la hoja: writes a table at the active cell (or at `at`), and says where. */
  toSheet?: ToSheet;
}) {
  const [zoom, setZoomState] = useState(() => readPref<number>('cells:pgZoom', 1));
  const setZoom = (z: number) => {
    setZoomState(z);
    writePref('cells:pgZoom', z);
  };
  const [selected, setSelected] = useState<{ node?: string; wire?: string }>({});
  const [drag, setDrag] = useState<Drag | null>(null);
  const [looked, setScrub] = useState<Scrub | null>(null);
  /** The starting value Recorrer and the canvas show: one of the Gráfico's compared ones, or (null) the sample. */
  const [walk, setWalk] = useState<string | null>(null);
  /** The Gráfico panel: open, closed, or (null) open by itself when a history has complex values. */
  const [plotPref, setPlotPref] = useState<boolean | null>(() => readPref<boolean | null>('cells:pgPlot', null));
  const setPlot = (on: boolean) => {
    setPlotPref(on);
    writePref('cells:pgPlot', on);
  };
  /** The program drawn by motor-esquemas in R4 in place of the canvas: only to look at, or in the engine's own editor. */
  const [r4, setR4State] = useState(() => readPref<boolean>('cells:pgR4', false));
  const [engine, setEngineState] = useState(() => readPref<boolean>('cells:pgEngine', false));
  const setR4 = (on: boolean) => {
    setR4State(on);
    writePref('cells:pgR4', on);
    if (on) setEngine(false);
  };
  const setEngine = (on: boolean) => {
    setEngineState(on);
    writePref('cells:pgEngine', on);
    if (on) setR4(false);
  };
  /** The Gráfico panel's width (px), set by dragging its edge. */
  const [plotW, setPlotW] = useState(() => readPref<number>('cells:pgPlotW', 380));
  /** The quick box open: where, and the port or wire it comes from. */
  const [quick, setQuick] = useState<{ at: { x: number; y: number }; from?: QuickFrom; wire?: string } | null>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Ctrl + wheel (or a trackpad pinch) and a two-finger pinch zoom around the pointer; the
  // buttons and the menu around the middle of the view.
  usePinchZoom(scrollRef, zoom, setZoom, PG_ZOOM.min, PG_ZOOM.max, 'center', program?.id);

  const change = useCallback(
    (fn: (p: Program) => Program) => {
      if (!program) return;
      edit({ type: 'program', id: program.id, update: (cur) => (cur ? fn(cur) : null) });
    },
    [edit, program],
  );

  const functions = useMemo(() => ({ ...EXTRA_FUNCTIONS, ...programFunctions(wb.programs, EXTRA_FUNCTIONS) }), [wb.programs]);
  // Walking a compared value that was taken away: back to the sample.
  const walking = walk !== null && program?.compare?.includes(walk) ? walk : null;
  const run = useMemo(() => {
    if (!program) return null;
    const a = analyze(program);
    const samples = a.inputs.map((n) => n.sample);
    if (walking && samples.length) samples[0] = walking;
    const args = sampleValues(samples, functions);
    return runProgram(program, args, { functions, trace: true });
  }, [program, functions, walking]);
  useEffect(() => {
    setScrub(null);
    setWalk(null);
  }, [program?.id]);
  // The program run again from another first input, for the Gráfico's comparisons.
  const runFrom = useCallback(
    (start: string) => {
      if (!program) return null;
      const samples = analyze(program).inputs.map((n) => n.sample);
      if (!samples.length) return null;
      samples[0] = start;
      return runProgram(program, sampleValues(samples, functions), { functions }).values;
    },
    [program, functions],
  );
  // A program opened that doesn't fit: shown smaller, so all of it is in view, but not so small
  // that it can't be read (then it scrolls, from its start). In a window of its own, whose size
  // is another, it is fitted either way (up to 100 %), not left at the zoom it had in the app.
  useEffect(() => {
    const el = scrollRef.current, box = el?.getBoundingClientRect();
    if (!program || !el || !box?.width || !worldRef.current) return;
    const b = bounds(program);
    const k = worldRef.current.getBoundingClientRect().width / b.w / zoom;
    const fit = Math.min(box.width / k / b.w, box.height / k / b.h);
    const apart = el.ownerDocument !== document;
    if (fit < zoom || apart) setZoomState(Math.max(READABLE, Math.min(1, Math.floor(fit * 20) / 20)));
    // After the new zoom is shown (it keeps the view's middle in place).
    requestAnimationFrame(() => el.scrollTo({ left: 0, top: 0 }));
    // Only when another program opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [program?.id]);

  // Delete removes what is selected (not while typing in a field). On the editor itself, so it works in a window of its own too.
  const onKey = (e: ReactKeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select')) return;
    if (e.key === 'Escape') setDrag(null);
    // Undo and redo, with the keyboard here (after a menu of the R4 view, say) and not in the sheet.
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === 'z' || k === 'y') && !e.defaultPrevented) {
      e.preventDefault();
      if (k === 'y' || e.shiftKey) popoutKeys.redo?.();
      else popoutKeys.undo?.();
      return;
    }
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    if (selected.wire) change((p) => disconnect(p, selected.wire!));
    else if (selected.node) change((p) => deleteNode(p, selected.node!));
    else return;
    e.preventDefault();
    setSelected({});
  };

  if (!program || !run) {
    return (
      <div className="pg-editor pg-empty">
        <p>Elegí un programa en el panel de la izquierda, o armá uno nuevo.</p>
        <button type="button" className="pill" onClick={onCreate}>
          Nuevo programa
        </button>
      </div>
    );
  }

  const size = bounds(program);
  /** Canvas pixels per screen pixel, measured (the app's size and the zoom both count). */
  const ratio = () => {
    const r = worldRef.current?.getBoundingClientRect();
    return r && r.width ? r.width / size.w : zoom;
  };
  const toWorld = (clientX: number, clientY: number) => {
    const r = worldRef.current!.getBoundingClientRect();
    const k = ratio();
    return { x: (clientX - r.left) / k, y: (clientY - r.top) / k };
  };

  // Where each node is drawn: moved with the pointer while dragged.
  const moving = drag?.kind === 'move' ? (() => {
    const n = program.nodes.find((m) => m.id === drag.id);
    return n && isFrame(n) ? new Set([n.id, ...descendants(program, n.id)]) : new Set([drag.id]);
  })() : null;
  const at = (n: ProgramNode) => (moving?.has(n.id) && drag?.kind === 'move' ? { x: n.x + drag.dx, y: n.y + drag.dy } : { x: n.x, y: n.y });
  const shifted = (n: ProgramNode): ProgramNode => {
    const p = at(n);
    const s = drag?.kind === 'resize' && drag.id === n.id && isFrame(n) ? { w: drag.w, h: drag.h } : {};
    return p.x === n.x && p.y === n.y && !('w' in s) ? n : ({ ...n, ...p, ...s } as ProgramNode);
  };

  const a = analyze(program);
  // (a round that isn't recorded, as the engine's last one or one past the first thousands, is the end)
  const scrub = looked && looked.k < (run.frames.get(looked.frame)?.rounds.length ?? 0) ? looked : null;
  const scrubFrame = scrub ? (program.nodes.find((n) => n.id === scrub.frame) as FrameNode | undefined) : undefined;
  const trace = scrub ? run.frames.get(scrub.frame) : undefined;
  const valueOf = (key: string) => {
    if (scrub && trace && scrubFrame) {
      const node = program.nodes.find((n) => n.id === key.split(':')[0]);
      if (node && (node.id === scrubFrame.id || isInside(program, node, scrubFrame.id))) {
        const v = trace.rounds[scrub.k]?.get(key);
        if (v !== undefined) return v;
      }
    }
    return run.values.get(key);
  };
  const chosenOf = (id: string) => {
    if (scrub && trace) {
      const c = trace.chosen[scrub.k]?.get(id);
      if (c !== undefined) return c;
    }
    return run.chosen.get(id);
  };
  const wiredPorts = new Set(program.wires.filter((w) => !a.badWires.has(w.id)).flatMap((w) => [`${w.from.node}:${w.from.port}`, `${w.to.node}:${w.to.port}`]));
  const wired = (node: string, port: string) => wiredPorts.has(`${node}:${port}`);
  const problemsOf = (id: string) => run.problems.filter((q) => q.node === id).map((q) => q.message);
  const general = run.problems.filter((q) => !q.node).map((q) => q.message);

  const startDrag = (n: ProgramNode) => (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest('button, input')) return;
    e.preventDefault();
    setSelected({ node: n.id });
    setDrag({ kind: 'move', id: n.id, dx: 0, dy: 0, startX: e.clientX, startY: e.clientY, ratio: ratio() });
  };
  const startResize = (n: FrameNode) => (e: ReactPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDrag({ kind: 'resize', id: n.id, w: n.w, h: n.h, w0: n.w, h0: n.h, startX: e.clientX, startY: e.clientY, ratio: ratio() });
  };
  const startWire = (s: WireStart) => setDrag({ kind: 'wire', start: s, x: s.x, y: s.y });

  const onMove = (e: ReactPointerEvent) => {
    if (!drag) return;
    if (drag.kind === 'move') setDrag({ ...drag, dx: (e.clientX - drag.startX) / drag.ratio, dy: (e.clientY - drag.startY) / drag.ratio });
    else if (drag.kind === 'resize') {
      const n = program.nodes.find((m) => m.id === drag.id)!;
      const min = frameMin(n);
      setDrag({ ...drag, w: Math.max(min.w, drag.w0 + (e.clientX - drag.startX) / drag.ratio), h: Math.max(min.h, drag.h0 + (e.clientY - drag.startY) / drag.ratio) });
    } else {
      const p = toWorld(e.clientX, e.clientY);
      setDrag({ ...drag, x: p.x, y: p.y });
    }
  };
  const onUp = (e: ReactPointerEvent) => {
    if (!drag) return;
    if (drag.kind === 'move') {
      if (Math.abs(drag.dx) + Math.abs(drag.dy) > 1) change((p) => moveNode(p, drag.id, drag.dx, drag.dy));
    } else if (drag.kind === 'resize') {
      change((p) => resizeFrame(p, drag.id, drag.w, drag.h));
    } else {
      // The panel's own document: it may be in a window apart.
      const el = (e.currentTarget as Element).ownerDocument.elementFromPoint(e.clientX, e.clientY)?.closest('[data-pg-port]') as HTMLElement | null;
      if (el && el.dataset.pgDir !== drag.start.dir) {
        const other = { node: el.dataset.pgNode!, port: el.dataset.pgPort! };
        const here = { node: drag.start.node, port: drag.start.port };
        change((p) => (drag.start.dir === 'out' ? connect(p, here, other) : connect(p, other, here)));
      } else if (!el && Math.hypot(drag.x - drag.start.x, drag.y - drag.start.y) > 30) {
        // A wire let go in the empty canvas: a node is made there by writing, already wired.
        setQuick({ at: { x: drag.x, y: drag.y }, from: { node: drag.start.node, port: drag.start.port, dir: drag.start.dir } });
      }
    }
    setDrag(null);
  };

  const add = (kind: NodeKind) => {
    const box = scrollRef.current?.getBoundingClientRect();
    const c = box ? toWorld(box.left + box.width / 2, box.top + box.height / 3) : { x: 100, y: 100 };
    const first = newNode(kind, Math.max(10, Math.round(c.x - 100)), Math.max(10, Math.round(c.y - 40)), program);
    const n = { ...first, ...freeSpot(program, first) } as ProgramNode;
    change((p) => addNode(p, n));
    setSelected({ node: n.id });
  };

  const programNames = (wb.programs ?? []).map((q) => q.name.toUpperCase());
  const submitQuick = (text: string) => {
    if (!quick) return;
    const r = quick.wire ? quickStep(program, quick.wire, text, programNames) : quickNode(program, text, quick.at, quick.from, programNames);
    setQuick(null);
    if (!r) return;
    change(() => r.program);
    setSelected({ node: r.id });
  };
  const quickHint = !quick
    ? ''
    : quick.wire
      ? `Lo que le pasa al valor ${stepName(program, quick.wire)} en el camino: una fórmula o el nombre de una función (IM.CONJUGADA). Enter sin nada lo deja pasar igual.`
      : quick.from?.dir === 'out'
        ? `Lo que llega se llama ${nameOf(program, quick.from)}: escribí una fórmula con ese nombre o solo una función (REDONDEAR, IM.CONJUGADA).`
        : quick.from
          ? 'Lo que da va a esta entrada: una fórmula, un número o una Entrada.'
          : 'Una fórmula, un número (es un Valor) o el tipo de nodo.';
  const viewNodes = program.nodes.map(shifted);
  const frames = viewNodes.filter(isFrame);
  // Frames inside others are drawn after them, so they show on top.
  const depth = (n: ProgramNode) => {
    let d = 0;
    for (let x = n; x.parent && d < 50; d++) x = program.nodes.find((m) => m.id === x.parent) ?? ({} as ProgramNode);
    return d;
  };
  const framesByDepth = [...frames].sort((p, q) => depth(p) - depth(q));
  const plain = viewNodes.filter((n) => !isFrame(n));
  const byId = new Map(viewNodes.map((n) => [n.id, n]));

  const colors = wireColors(program, theme, lines);
  const nodeProps = (n: ProgramNode) => ({
    node: program.nodes.find((m) => m.id === n.id)!,
    program,
    tint: colors.tint.get(n.id),
    at: { x: n.x, y: n.y },
    valueOf,
    wired,
    chosen: chosenOf(n.id),
    problems: problemsOf(n.id),
    selected: selected.node === n.id,
    change: (patch: Partial<ProgramNode>) => change((p) => updateNode(p, n.id, patch)),
    remove: () => change((p) => deleteNode(p, n.id)),
    duplicate: () => change((p) => duplicateNode(p, n.id)),
    select: () => setSelected({ node: n.id }),
    startDrag: startDrag(n),
    startWire: (s: WireStart) => startWire(s),
  });

  // The lanes, as in the sketch: the data on the left (top-level Entrada and Valor), what the
  // program does in the middle, the results on the right (Salida). Drawn only when they don't overlap.
  const lanes = (() => {
    const top = viewNodes.filter((n) => !n.parent);
    const data = top.filter((n) => n.kind === 'input' || n.kind === 'value');
    const outs = top.filter((n) => n.kind === 'output');
    const middle = top.filter((n) => n.kind !== 'input' && n.kind !== 'value' && n.kind !== 'output');
    if (!middle.length) return null;
    const midL = Math.min(...middle.map((n) => n.x)), midR = Math.max(...middle.map((n) => n.x + nodeWidth(n)));
    const dataR = data.length ? Math.max(...data.map((n) => n.x + nodeWidth(n))) : undefined;
    const outL = outs.length ? Math.min(...outs.map((n) => n.x)) : undefined;
    return {
      data: dataR !== undefined && dataR + 16 < midL ? Math.round((dataR + midL) / 2) : undefined,
      results: outL !== undefined && midR + 16 < outL ? Math.round((midR + outL) / 2) : undefined,
    };
  })();
  const plotOpen = plotPref ?? plottable(program, run.values).some((t) => t.trajectory.complex);
  const iterFrames = program.nodes.filter((n): n is FrameNode => isFrame(n) && run.frames.has(n.id));
  const plot = plotOpen && (
    <TrajectoryPanel
      program={program}
      values={run.values}
      traces={run.frames}
      scrub={scrub}
      setScrub={setScrub}
      onClose={() => setPlot(false)}
      runFrom={runFrom}
      walk={walking}
      setWalk={(start) => {
        setWalk(start);
        setScrub(null);
      }}
      setSample={(v) => change((p) => {
        const first = analyze(p).inputs[0];
        return first ? { ...p, nodes: p.nodes.map((n) => (n.id === first.id ? { ...n, sample: v } : n)) } : p;
      })}
      setCompare={(list) => change((p) => ({ ...p, compare: list.length ? list : undefined }))}
      setLink={(link) => change((p) => ({ ...p, sheetLink: link }))}
      toSheet={toSheet}
      theme={theme}
    />
  );
  return (
    <div className="pg-editor" tabIndex={-1} onKeyDown={onKey}>
      <div className="pg-toolbar" role="toolbar" aria-label="Agregar nodos">
        {!engine && ADD.map((k) => (
          <button key={k} type="button" className={`pg-add pg-add-${k}`} title={ADD_HELP[k]} onClick={() => add(k)}>
            + {KIND_NAME[k]}
          </button>
        ))}
        <button type="button" className={`pg-add pg-plot-toggle${plotOpen ? ' pg-on' : ''}`} aria-pressed={plotOpen} title="El recorrido de los valores de un Iterar: cada valor un punto y una flecha al siguiente" onClick={() => setPlot(!plotOpen)}>
          Gráfico
        </button>
        <button type="button" className={`pg-add pg-r4-toggle${r4 ? ' pg-on' : ''}`} aria-pressed={r4} title="Mirá el programa con el diseño R4 del motor de esquemas. Para editarlo, volvé al lienzo o tocá un nodo." onClick={() => setR4(!r4)}>
          Ver en R4
        </button>
        <button type="button" className={`pg-add pg-engine-toggle${engine ? ' pg-on' : ''}`} aria-pressed={engine} title="Editá el programa escribiendo sus ecuaciones (y = 2*x), con el editor R4 del motor de esquemas" onClick={() => setEngine(!engine)}>
          Editar en R4
        </button>
        <span className="pg-spacer pg-quick-tip" title={engine ? 'Doble clic en el fondo o la tecla N para escribir un nodo; clic derecho en uno para cambiarlo' : 'Doble clic en el lienzo, o soltá un cable en el vacío, para crear un nodo escribiendo'}>
          {engine ? 'Doble clic en el fondo: un nodo nuevo' : 'Doble clic en el lienzo: un nodo nuevo'}
        </span>
        {!engine && <ZoomControl
          label="del programa"
          value={zoom}
          onChange={setZoom}
          min={PG_ZOOM.min}
          max={PG_ZOOM.max}
          fitLabel="Ajustar: todo el programa a la vista"
          onFit={() => {
            const el = scrollRef.current, box = el?.getBoundingClientRect();
            const k = ratio() / zoom;
            if (!el || !box) return;
            // All of it, however small that is: it's what Ajustar is asked for.
            setZoom(clampZoom(Math.min(1.5, Math.min(box.width / k / size.w, box.height / k / size.h)), PG_ZOOM.min, PG_ZOOM.max));
            requestAnimationFrame(() => el.scrollTo({ left: 0, top: 0 }));
          }}
        />}
      </div>
      {general.length > 0 && <p className="pg-general pg-bad">{general.join(' · ')}</p>}
      <div className="pg-main" style={{ '--pg-plot-w': `${plotW}px` } as CSSProperties}>
      {engine ? (
        <div className="pg-canvas pg-canvas-r4 pg-canvas-engine">
          <MotorEditor key={program.id} program={program} change={change} functions={functions} theme={theme} onRound={(frame, k) => {
              setWalk(null); // (the engine's editor goes through the sample)
              setScrub(k === null ? null : { frame, k });
            }}>
              {plot}
            </MotorEditor>
        </div>
      ) : r4 ? (
        <div className="pg-canvas pg-canvas-r4">
          <ProgramScene
            program={program}
            run={run}
            theme={theme}
            onPick={(id) => { setR4(false); setSelected({ node: id }); }}
            // A node moved in the R4 view moves on the canvas too (its frame's nodes go with it).
            onMove={(pos) => change((p) => moveNodes(p, pos))}
            onPath={(frame, r) => change((p) => setPath(p, frame, r))}
            onRound={(frame, k) => setScrub(k === null ? null : { frame, k })}
          />
        </div>
      ) : (
      <div
        className="pg-canvas"
        ref={scrollRef}
        onPointerDown={() => setSelected({})}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={(e) => drag && e.buttons === 0 && setDrag(null)}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('.pg-node, .pg-head, .pg-frame-settings, button, input, .pg-quick, .pg-recorrer')) return;
          setQuick({ at: toWorld(e.clientX, e.clientY) });
        }}
      >
        <div className="pg-plane" style={{ width: size.w * zoom, height: size.h * zoom }}>
          <div className="pg-world" ref={worldRef} style={{ width: size.w, height: size.h, transform: `scale(${zoom})` }}>
            {framesByDepth.map((f) => {
              const t = run.frames.get(f.id);
              const looking = scrub?.frame === f.id && t;
              return (
                <FrameBox
                  key={f.id}
                  {...nodeProps(f)}
                  size={{ w: f.w, h: f.h }}
                  status={t ? `${t.message} · ${t.steps} ${f.kind === 'iterate' ? (t.steps === 1 ? 'vuelta' : 'vueltas') : 'elementos'}` : undefined}
                  round={looking ? `${f.kind === 'each' ? 'elemento' : 'vuelta'} ${scrub!.k + 1}` : undefined}
                  startResize={startResize(program.nodes.find((m) => m.id === f.id) as FrameNode)}
                />
              );
            })}
            <svg className="pg-wires" width={size.w} height={size.h} aria-hidden="true">
              {program.wires.map((w) => {
                const from = byId.get(w.from.node), to = byId.get(w.to.node);
                if (!from || !to || a.badWires.has(w.id)) return null;
                const s = portSpot(from, w.from.port, 'from'), t = portSpot(to, w.to.port, 'to');
                if (!s || !t) return null;
                const d = wirePath(s, t);
                // The line stops short of the dot, so its arrow points at it.
                const shown = wirePath(s, { x: t.x - (t.x - s.x > 30 ? 12 : 0), y: t.y });
                const back = w.to.port.startsWith('next:');
                const c = colors.tint.get(w.from.node);
                const style = c ? { stroke: c, strokeDasharray: colors.dash.get(w.from.node) || undefined } : undefined;
                return (
                  <g key={w.id} className={`pg-wire${back ? ' pg-wire-back' : ''}${selected.wire === w.id ? ' pg-selected' : ''}`}>
                    <path d={d} className="pg-wire-hit" onPointerDown={(e) => { e.stopPropagation(); setSelected({ wire: w.id }); }} />
                    <path d={shown} className="pg-wire-line" style={style} markerEnd={c ? `url(#${colors.marker(c)})` : undefined} />
                  </g>
                );
              })}
              {frames.filter((f) => f.kind === 'iterate').flatMap((f) =>
                f.kind === 'iterate'
                  ? f.states.map((s) => {
                      const d = loopPath(f, s);
                      return d && <path key={`loop-${f.id}-${s}`} d={d} className="pg-loop" markerEnd="url(#pg-arrow-loop)" />;
                    })
                  : [],
              )}
              {lanes && (
                <g className="pg-lanes">
                  {lanes.data !== undefined && <line x1={lanes.data} x2={lanes.data} y1={8} y2={size.h - 8} />}
                  {lanes.results !== undefined && <line x1={lanes.results} x2={lanes.results} y1={8} y2={size.h - 8} />}
                </g>
              )}
              <defs>
                {colors.used.map((c) => (
                  <marker key={c} id={colors.marker(c)} viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
                    <path d="M0 0 L10 5 L0 10 z" style={{ fill: c }} />
                  </marker>
                ))}
                <marker id="pg-arrow-loop" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="9" markerHeight="9" orient="auto" markerUnits="userSpaceOnUse">
                  <path d="M0 0 L10 5 L0 10 z" className="pg-loop-head" />
                </marker>
              </defs>
              {drag?.kind === 'wire' && (
                <path className="pg-wire-draft" d={drag.start.dir === 'out' ? wirePath(drag.start, drag) : wirePath(drag, drag.start)} />
              )}
            </svg>
            {lanes?.data !== undefined && <span className="pg-lane-label" style={{ left: lanes.data - 60, top: 6 }}>Datos</span>}
            {lanes?.results !== undefined && <span className="pg-lane-label pg-lane-results" style={{ left: lanes.results + 8, top: 6 }}>Resultados</span>}
            {frames.flatMap((f) =>
              f.kind === 'iterate'
                ? f.states.map((s) => (
                    <span key={`ll-${f.id}-${s}`} className="pg-loop-label" style={{ left: f.x + f.w / 2, top: f.y - 11 }} title="Lo que pasa de una vuelta a la siguiente">
                      siguiente vuelta: <MathTex tex={`${varTex(s, 'k')} \\leftarrow ${varTex(s, 'k+1')}`} display={false} className="pg-inline-tex" />
                    </span>
                  ))
                : [],
            )}
            {plain.map((n) => (
              <NodeCard key={n.id} {...nodeProps(n)} />
            ))}
            {quick && <QuickAdd key={`${quick.at.x}:${quick.at.y}`} at={quick.at} hint={quickHint} kinds={!quick.wire} onSubmit={submitQuick} onClose={() => setQuick(null)} />}
            {framesByDepth.map((f) => (
              <FramePorts key={`ports-${f.id}`} node={f} at={{ x: f.x, y: f.y }} valueOf={valueOf} wired={wired} startWire={startWire} tint={colors.tint.get(f.id)} />
            ))}
          </div>
        </div>
        {selected.wire && (
          <div className="pg-wire-tools" onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="pill"
              title="Pone un nodo Fórmula en el medio del cable, que al principio deja pasar el valor igual"
              onClick={() => {
                // The step's formula is written right away, in the quick box on the wire.
                const w = program.wires.find((m) => m.id === selected.wire);
                const from = w && byId.get(w.from.node), to = w && byId.get(w.to.node);
                const s = from && portSpot(from, w!.from.port, 'from'), t = to && portSpot(to, w!.to.port, 'to');
                setQuick({ at: s && t ? { x: (s.x + t.x) / 2 - 120, y: (s.y + t.y) / 2 - 20 } : { x: 100, y: 100 }, wire: selected.wire });
                setSelected({});
              }}
            >
              Agregar un paso en el cable
            </button>
            <button type="button" className="pill" onClick={() => { change((p) => disconnect(p, selected.wire!)); setSelected({}); }}>
              Borrar el cable
            </button>
          </div>
        )}
      </div>
      )}
        {plotOpen && !engine && (
          <div
            className="pg-plot-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Ancho del gráfico"
            tabIndex={0}
            title="Arrastrá para hacer el gráfico más ancho o más angosto · doble clic: como estaba"
            onPointerDown={(e) => {
              const right = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().right;
              let w = plotW;
              dragSeparator(
                e,
                (x) => {
                  w = Math.round(Math.max(260, Math.min(1400, (right - x) / ratio() * zoom)));
                  setPlotW(w);
                },
                () => writePref('cells:pgPlotW', w),
              );
            }}
            onDoubleClick={() => {
              setPlotW(380);
              writePref('cells:pgPlotW', 380);
            }}
            onKeyDown={(e) => {
              const d = e.key === 'ArrowLeft' ? 40 : e.key === 'ArrowRight' ? -40 : 0;
              if (!d) return;
              e.preventDefault();
              const w = Math.max(260, Math.min(1400, plotW + d));
              setPlotW(w);
              writePref('cells:pgPlotW', w);
            }}
          />
        )}
        {!engine && plot}
      </div>
      {iterFrames.length > 0 && <Recorrer frames={iterFrames} traces={run.frames} scrub={scrub} setScrub={setScrub} start={walking} onSample={() => setWalk(null)} />}
    </div>
  );
}
