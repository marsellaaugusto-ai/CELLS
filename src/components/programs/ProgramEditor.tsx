import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Workbook } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { EXTRA_FUNCTIONS } from '../../engine/functions';
import { programFunctions } from '../../programs/functions';
import { runProgram } from '../../programs/run';
import { analyze } from '../../programs/structure';
import { sampleValues } from '../../programs/sample';
import { addNode, bounds, freeSpot, connect, deleteNode, descendants, disconnect, duplicateNode, insertStep, isInside, moveNode, newNode, resizeFrame, updateNode } from '../../programs/edit';
import { frameMin, portSpot, wirePath } from '../../programs/layout';
import { isFrame, type FrameNode, type NodeKind, type Program, type ProgramNode } from '../../programs/types';
import { ZoomControl } from '../Zoom';
import { readPref, writePref } from '../../storage/prefs';
import { NodeCard, KIND_NAME } from './NodeCard';
import { FrameBox, FramePorts } from './FrameBox';
import type { WireStart } from './PortDot';
import { Recorrer, type Scrub } from './Recorrer';

const ADD: NodeKind[] = ['input', 'value', 'formula', 'cases', 'iterate', 'each', 'output'];
const ADD_HELP: Record<NodeKind, string> = {
  input: 'Un argumento de la función: =PROGRAMA(A1) le da el valor de A1',
  value: 'Un valor fijo: 2, 1+2i, {1;2;3}',
  formula: 'Cualquier fórmula de la hoja; sus variables (n, x, z…) son sus entradas',
  cases: 'Elige una fórmula según la primera condición que se cumple',
  iterate: 'Repite lo que tiene adentro: cada vuelta, el valor nuevo pasa a ser el actual',
  each: 'Hace lo de adentro una vez por cada elemento de una lista',
  output: 'Un resultado del programa',
};

type Drag =
  | { kind: 'move'; id: string; dx: number; dy: number; startX: number; startY: number; ratio: number }
  | { kind: 'resize'; id: string; w: number; h: number; startX: number; startY: number; ratio: number; w0: number; h0: number }
  | { kind: 'wire'; start: WireStart; x: number; y: number };

/** Programas: the program drawn as nodes and wires, tried with its sample values as it is edited. */
export function ProgramEditor({ wb, program, edit, onCreate }: { wb: Workbook; program: Program | undefined; edit(e: Edit): void; onCreate(): void }) {
  const [zoom, setZoomState] = useState(() => readPref<number>('cells:pgZoom', 1));
  const setZoom = (z: number) => {
    setZoomState(z);
    writePref('cells:pgZoom', z);
  };
  const [selected, setSelected] = useState<{ node?: string; wire?: string }>({});
  const [drag, setDrag] = useState<Drag | null>(null);
  const [scrub, setScrub] = useState<Scrub | null>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const change = useCallback(
    (fn: (p: Program) => Program) => {
      if (!program) return;
      edit({ type: 'program', id: program.id, update: (cur) => (cur ? fn(cur) : null) });
    },
    [edit, program],
  );

  const functions = useMemo(() => ({ ...EXTRA_FUNCTIONS, ...programFunctions(wb.programs, EXTRA_FUNCTIONS) }), [wb.programs]);
  const run = useMemo(() => {
    if (!program) return null;
    const a = analyze(program);
    const args = sampleValues(a.inputs.map((n) => n.sample), functions);
    return runProgram(program, args, { functions, trace: true });
  }, [program, functions]);
  useEffect(() => setScrub(null), [program?.id]);
  // A program opened that doesn't fit: shown smaller, so all of it is in view (not below 60 %).
  useEffect(() => {
    const box = scrollRef.current?.getBoundingClientRect();
    if (!program || !box?.width || !worldRef.current) return;
    const b = bounds(program);
    const k = worldRef.current.getBoundingClientRect().width / b.w / zoom;
    const fit = Math.min(box.width / k / b.w, box.height / k / b.h);
    if (fit < zoom) setZoomState(Math.max(0.6, Math.round(fit * 20) / 20));
    // Only when another program opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [program?.id]);

  // Delete removes what is selected (not while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select') || !t.closest('.pg-editor')) return;
      if (e.key === 'Escape') setDrag(null);
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (selected.wire) change((p) => disconnect(p, selected.wire!));
      else if (selected.node) change((p) => deleteNode(p, selected.node!));
      else return;
      e.preventDefault();
      setSelected({});
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, change]);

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
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-pg-port]') as HTMLElement | null;
      if (el && el.dataset.pgDir !== drag.start.dir) {
        const other = { node: el.dataset.pgNode!, port: el.dataset.pgPort! };
        const here = { node: drag.start.node, port: drag.start.port };
        change((p) => (drag.start.dir === 'out' ? connect(p, here, other) : connect(p, other, here)));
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

  const nodeProps = (n: ProgramNode) => ({
    node: program.nodes.find((m) => m.id === n.id)!,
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

  const iterFrames = program.nodes.filter((n): n is FrameNode => isFrame(n) && run.frames.has(n.id));
  return (
    <div className="pg-editor" tabIndex={-1}>
      <div className="pg-toolbar" role="toolbar" aria-label="Agregar nodos">
        {ADD.map((k) => (
          <button key={k} type="button" className={`pg-add pg-add-${k}`} title={ADD_HELP[k]} onClick={() => add(k)}>
            + {KIND_NAME[k]}
          </button>
        ))}
        <span className="pg-spacer" />
        <ZoomControl
          label="del programa"
          value={zoom}
          onChange={setZoom}
          min={0.3}
          max={2}
          onFit={() => {
            const box = scrollRef.current?.getBoundingClientRect();
            const k = ratio() / zoom;
            if (box) setZoom(Math.max(0.3, Math.min(1.5, Math.min(box.width / k / size.w, box.height / k / size.h))));
          }}
        />
      </div>
      {general.length > 0 && <p className="pg-general pg-bad">{general.join(' · ')}</p>}
      <div
        className="pg-canvas"
        ref={scrollRef}
        onPointerDown={() => setSelected({})}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={(e) => drag && e.buttons === 0 && setDrag(null)}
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
                const back = w.to.port.startsWith('next:');
                return (
                  <g key={w.id} className={`pg-wire${back ? ' pg-wire-back' : ''}${selected.wire === w.id ? ' pg-selected' : ''}`}>
                    <path d={d} className="pg-wire-hit" onPointerDown={(e) => { e.stopPropagation(); setSelected({ wire: w.id }); }} />
                    <path d={d} className="pg-wire-line" />
                  </g>
                );
              })}
              {drag?.kind === 'wire' && (
                <path className="pg-wire-draft" d={drag.start.dir === 'out' ? wirePath(drag.start, drag) : wirePath(drag, drag.start)} />
              )}
            </svg>
            {plain.map((n) => (
              <NodeCard key={n.id} {...nodeProps(n)} />
            ))}
            {framesByDepth.map((f) => (
              <FramePorts key={`ports-${f.id}`} node={f} at={{ x: f.x, y: f.y }} valueOf={valueOf} wired={wired} startWire={startWire} />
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
                change((p) => insertStep(p, selected.wire!)?.program ?? p);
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
      {iterFrames.length > 0 && <Recorrer frames={iterFrames} traces={run.frames} scrub={scrub} setScrub={setScrub} />}
    </div>
  );
}
