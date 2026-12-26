import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { notify } from './Notices';
import { ContextMenu } from './ContextMenu';
import { createPortal } from 'react-dom';
import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { buildDag, type Dag, type DagCell } from '../equations/dag';
import { parseKey } from '../model/address';
import type { LineOptions } from '../equations/lines';
import { readGrowth, type Sample } from '../equations/growth';
import { show } from '../canvas/format';
import { texToPlain } from '../equations/names';
import { Plot } from './Plot';
import { setLive, exportPicture } from '../equations/exportDiagrams';
import { lookOf, mountMotor, type MotorMounted } from '../equations/motorMount';
import { diagramCells } from '../equations/motor';
import { calledProgram } from '../equations/programGroups';
import { mountMatrix } from '../equations/matrixMount';
import { MatrixStrip, useMatrixView } from './MatrixStrip';
import { useTexStyle } from './NotationSwitch';
import type { Configuracion } from '../vendor/motor-esquemas';
import type { Finding } from '../equations/audit';
import { maxOf, minOf } from '../model/extremes';
import { motorModel } from '../equations/motorModel';
import { readLayout, saveLayout } from '../equations/diagramLayout';
import { readRanges, saveRange, type ParamRange } from '../equations/paramRanges';
import { cardDetail, valueTexts } from '../equations/cardDetail';
import { CardDetail } from './CardDetail';
import { ValueForm, type ValueFormKind } from './ValueForm';

interface Props {
  wb: Workbook;
  evaluation: Evaluation;
  root: DagCell;
  /** A selected range: draws all its formulas (root is then the active cell, for names). */
  roots?: DagCell[];
  depth: number;
  theme: 'dark' | 'light';
  lines: LineOptions;
  /** Show the large function plot under the diagram. */
  plot: boolean;
  setPlot(v: boolean): void;
  /** Small charts beside every formula and in every number's chip. */
  sparksAll: boolean;
  /** The charts chosen one by one (right click): keys from chartKey(). */
  charts: string[];
  setCharts(keys: string[]): void;
  /** Clicking an equation goes to its cell. */
  onSelect(cell: DagCell): void;
  /** How many arrow crossings were left, for the strip above. */
  onLayout?(info: { crossings: number }): void;
  /** Diagram zoom (1 = 100 %), changed with the strip's buttons, Ctrl + wheel or a pinch. */
  zoom?: number;
  setZoom?(z: number): void;
  /** The audit's findings, marked on the cards they belong to. */
  findings?: Finding[] | null;
  /** The settings were changed from the diagram's «Personalizar» panel: kept with the book. */
  onLook?(c: Configuracion): void;
  /** A number was dragged and let go: write it in its cell. */
  onCommit?(cell: DagCell, x: number): void;
}


type Param = { value: number; symbol: string; label: string };
type Formula = { name: string; symbol: string; label: string; color: { light: string; dark: string } };
/** Which result to plot against which number, and the range typed for it ('' = automatic). */
export interface Pick {
  param: string;
  out: string;
  from: string;
  to: string;
}
/** One number swept over its range: every formula's value at each step. */
interface Sweep {
  xs: number[];
  outs: Record<string, (number | null)[]>;
}

const SPARK_POINTS = 21;
const autoRange = (v: number): [number, number] => (v > 0 ? [0, 2 * v] : v < 0 ? [2 * v, 0] : [-1, 1]);

/**
 * A chosen chart, kept by cell so it stays when the diagram is drawn again:
 * "sheetId!D4|curva" (a formula's curve), "sheetId!B4|dato" (a number's chip),
 * "sheetId!E10|datos|E2:E8" (the data of a range a formula reads).
 */
export const chartKey = (cell: DagCell, what: string) => `${cell.sheetId}!${cell.key}|${what}`;

/**
 * The selected cell and the formulas that feed it, drawn as linked equations with motor-esquemas
 * (equations/motorMount.ts): cards and data pills that can be dragged. The engine zooms (its own
 * Ctrl + wheel, and the strip's buttons through `zoom`).
 */
export function EquationView({ wb, evaluation, root, roots, depth, theme, plot, setPlot, sparksAll, charts, setCharts, onSelect, onLayout, zoom = 1, setZoom, findings, onLook, onCommit }: Props) {
  const slot = useRef<HTMLDivElement>(null);
  const rootsKey = roots?.map((c) => `${c.sheetId}!${c.key}`).join(',') ?? '';
  const style = useTexStyle();
  const dag = useMemo(
    () => buildDag(wb, evaluation.values, roots?.length ? roots : root, { depth, maxFormulas: roots && roots.length > 1 ? 40 : 30, spills: evaluation.spills, style }),
    [wb, evaluation, root.sheetId, root.key, rootsKey, depth, style], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // The callbacks change on every render of App: kept in a ref, so the scene isn't drawn again for that.
  const calls = useRef({ onSelect, onLook, onCommit, setZoom });
  calls.current = { onSelect, onLook, onCommit, setZoom };
  const look = lookOf(wb);
  // The zoom goes apart: it changes without drawing anew.
  const lookKey = JSON.stringify({ ...look, zoom: undefined });
  const [slots, setSlots] = useState<{ cards: Record<string, HTMLElement>; chips: Record<string, HTMLElement> }>({ cards: {}, chips: {} });
  const [pick, setPick] = useState<Pick | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; kind: 'card' | 'chip'; name: string } | null>(null);
  // Moving cards by hand (kept in this browser by the cell the diagram starts from), a number's
  // own range, and the small form to type a value or a range.
  const [moving, setMoving] = useState(false);
  const layoutKey = roots?.length ? `sel:${rootsKey}` : `${root.sheetId}!${root.key}`;
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [rangeVersion, setRangeVersion] = useState(0);
  const [resetVersion, setResetVersion] = useState(0);
  const [form, setForm] = useState<{ kind: ValueFormKind; id: string; x: number; y: number } | null>(null);
  // The cards whose program is open inside the diagram (by the engine's ids): the scene opens and
  // closes them itself; they are kept for when it is drawn anew.
  const opened = useRef<string[]>([]);
  const mounted = useRef<(MotorMounted & { shape: string; insides: string }) | null>(null);
  const touched = useRef(false);
  const model = useMemo(() => (dag ? motorModel(dag) : null), [dag]);
  const hasLayout = useMemo(() => !!readLayout(layoutKey), [layoutKey, layoutVersion, moving]); // eslint-disable-line react-hooks/exhaustive-deps

  // A cell that is an entry of a matrix: the strip over the diagram (where it is and where it
  // comes from), and the whole matrix when asked for or when the whole matrix is selected.
  const { ms: matrices, view: matrixView } = useMatrixView(wb, evaluation, root.sheetId, root.key);
  const [wholeAsked, setWholeAsked] = useState(false);
  useEffect(() => setWholeAsked(false), [matrixView?.matrix.id]);
  const selectedWhole = useMemo(() => {
    if (!roots?.length || !matrixView) return false;
    const rs = roots.map((c) => parseKey(c.key));
    const r = { r0: Math.min(...rs.map((x) => x.r)), r1: Math.max(...rs.map((x) => x.r)), c0: Math.min(...rs.map((x) => x.c)), c1: Math.max(...rs.map((x) => x.c)) };
    const m = matrixView.matrix.rect;
    return r.r0 >= m.r0 && r.r1 <= m.r1 && r.c0 >= m.c0 && r.c1 <= m.c1 && (r.r1 - r.r0) + (r.c1 - r.c0) > 0;
  }, [roots, matrixView]);
  const whole = !!matrixView && (wholeAsked || selectedWhole);
  const wholeSlot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!whole || !matrixView || !wholeSlot.current) return;
    return mountMatrix(wholeSlot.current, wb, evaluation.values, matrices, matrixView.matrix, { ...look, theme }, style);
  }, [whole, matrixView, matrices, wb, evaluation, style, lookKey, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => onLayout?.({ crossings: dag?.crossings ?? 0 }), [dag, onLayout]);
  useEffect(() => setPick(null), [dag]);

  const params = (dag?.state.parameters ?? {}) as Record<string, Param>;
  const formulas = (dag?.state.formulas ?? []) as Formula[];
  const values = (dag?.state.values ?? {}) as Record<string, number>;
  const rootName = formulas[0]?.name;

  // A number that actually moves the result is the useful default to plot against.
  const defaultParam = useMemo(() => {
    if (!dag) return '';
    const ids = Object.keys(params);
    const moves = (p: string) => {
      const v = values[p] || 1;
      const a = dag.recompute({ ...values, [p]: v }).outputs[rootName];
      const b = dag.recompute({ ...values, [p]: v * 1.5 }).outputs[rootName];
      return a !== null && b !== null && Math.abs(a - b) > 1e-12 * (Math.abs(a) + 1);
    };
    return ids.find(moves) ?? ids[0] ?? '';
  }, [dag]); // eslint-disable-line react-hooks/exhaustive-deps
  const param = pick && params[pick.param] ? pick.param : defaultParam;
  const out = pick && formulas.some((f) => f.name === pick.out) ? pick.out : rootName;

  // Which charts show: all of them, or the ones chosen with a right click.
  const chosen = new Set(charts);
  const keyOf = (kind: 'card' | 'chip', name: string, what: string) => {
    const cell = kind === 'card' ? dag?.formulaCell[name] : dag?.paramCell[name];
    return cell ? chartKey(cell, what) : '';
  };
  const showsCurve = (f: string) => sparksAll || chosen.has(keyOf('card', f, 'curva'));
  const showsChip = (p: string) => sparksAll || chosen.has(keyOf('chip', p, 'dato'));
  const toggle = (key: string) => setCharts(chosen.has(key) ? charts.filter((k) => k !== key) : [...charts, key]);

  // Numbers to sweep: the one the curves follow (if any curve shows) and each chip with a chart.
  const needed = [...new Set([...(formulas.some((f) => showsCurve(f.name)) ? [param] : []), ...Object.keys(params).filter(showsChip)])].filter(Boolean);
  const neededKey = needed.join(',');

  // Sweep in small slices, so the page stays responsive while the charts fill in. Results are
  // kept while the diagram stays the same.
  const [sweeps, setSweeps] = useState<Record<string, Sweep>>({});
  const sweptFor = useRef<{ dag: Dag | null; done: Set<string> }>({ dag: null, done: new Set() });
  useEffect(() => {
    if (sweptFor.current.dag !== dag) {
      sweptFor.current = { dag, done: new Set() };
      setSweeps({});
    }
    if (!dag) return;
    const done = sweptFor.current.done;
    const order = needed.filter((p) => !done.has(p));
    let cancelled = false;
    let timer = 0;
    let i = 0, k = 0;
    let current: Sweep | null = null;
    const step = () => {
      const until = performance.now() + 12;
      while (!cancelled && i < order.length && performance.now() < until) {
        const p = order[i];
        const [from, to] = autoRange(values[p]);
        current ??= { xs: [], outs: Object.fromEntries(formulas.map((f) => [f.name, []])) };
        const x = from + ((to - from) * k) / (SPARK_POINTS - 1);
        const r = dag.recompute({ ...values, [p]: x }).outputs;
        current.xs.push(x);
        for (const f of formulas) current.outs[f.name].push(r[f.name] !== null && Number.isFinite(r[f.name]) ? r[f.name] : null);
        if (++k === SPARK_POINTS) {
          const finished = current;
          done.add(p);
          setSweeps((s) => ({ ...s, [p]: finished }));
          current = null;
          k = 0;
          i++;
        }
      }
      if (!cancelled && i < order.length) timer = window.setTimeout(step, 0);
    };
    timer = window.setTimeout(step, 30);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dag, neededKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The diagram: drawn anew when its formulas, its look or the way it moves change; when only
  // the sheet's values change (a number dragged and written), they are put in the same scene.
  useEffect(() => {
    const box = slot.current;
    if (!dag || !box) {
      mounted.current?.dispose();
      mounted.current = null;
      setLive(null);
      return;
    }
    const read = diagramCells(wb, evaluation.values, dag, { style });
    const shape = JSON.stringify([
      // the formulas as drawn: one with its function in a cell changes with that cell's text
      read.celdas.map((c) => c.formula),
      Object.values(dag.formulaCell).map((c) => `${c.sheetId}!${c.key}=${wb.sheets.find((s) => s.id === c.sheetId)?.cells[c.key]?.raw ?? ''}`),
      Object.values(dag.paramCell).map((c) => `${c.sheetId}!${c.key}`),
      lookKey, moving, rangeVersion, resetVersion, style, theme, findings?.length ?? 0,
    ]);
    // An open program is drawn with the run of its cell's arguments: other values, or the program
    // changed, draw it anew. With none open the scene is kept (it runs the program when it is opened).
    const insides = wb.programs?.length ? JSON.stringify([read.celdas.map((c) => c.valor), wb.programs]) : '';
    if (mounted.current?.shape === shape && (!opened.current.length || mounted.current.insides === insides)) {
      mounted.current.insides = insides;
      mounted.current.update(wb, dag, evaluation.values);
      setLive({ el: mounted.current.el, dag, root, escena: mounted.current.escena });
      return;
    }
    mounted.current?.dispose();
    const ranges: Record<string, ParamRange> = {};
    const typed = readRanges();
    for (const [id, c] of Object.entries(dag.paramCell)) if (typed[`${c.sheetId}!${c.key}`]) ranges[id] = typed[`${c.sheetId}!${c.key}`];
    const stored = readLayout(layoutKey);
    const cards: Record<string, HTMLElement> = {}, chips: Record<string, HTMLElement> = {};
    let m: MotorMounted;
    try {
      m = mountMotor(box, wb, evaluation.values, dag, {
      look: { ...look, zoom },
      theme,
      style,
      findings: findings ?? undefined,
      move: moving,
      positions: stored && Object.keys(stored.pos).length ? stored.pos : undefined,
      folded: stored?.folded,
      opened: opened.current,
      onOpened: (ids) => { opened.current = ids; },
      onMoved: (pos) => {
        saveLayout(layoutKey, { pos: Object.fromEntries(Object.entries(pos).map(([k, p]) => [k, { x: Math.round(p.x), y: Math.round(p.y) }])), folded: m.escena.plegadas });
        setLayoutVersion((v) => v + 1);
      },
      onFolded: (ids) => saveLayout(layoutKey, { pos: readLayout(layoutKey)?.pos ?? {}, folded: ids }),
      ranges,
      onTapDato: (name) => {
        // On a tablet, touching a number opens the number keyboard to type a value.
        if (!touched.current) return;
        const id = m.cells.ids[name];
        const r = id ? box.querySelector(`.dato[data-n="${CSS.escape(id)}"]`)?.getBoundingClientRect() : null;
        if (r) setForm({ kind: 'valor', id: name, x: r.left, y: r.bottom + 6 });
      },
      onSelect: (c) => calls.current.onSelect(c),
      onCommit: (c, x) => calls.current.onCommit?.(c, x),
      onLook: (c) => {
        // Ctrl + wheel inside the diagram: the strip shows its zoom; the rest is kept with the book.
        if (Math.abs(c.zoom - zoomRef.current) > 0.001) calls.current.setZoom?.(c.zoom);
        calls.current.onLook?.(c);
      },
      onSpark: (name, place) => {
        if (dag.formulaCell[name]) cards[name] = place;
        else chips[name] = place;
      },
      });
    } catch (e) {
      // The engine couldn't lay it out: say so in its place, the rest of the panel goes on.
      mounted.current = null;
      setLive(null);
      const p = document.createElement('p');
      p.className = 'empty eq-empty';
      p.textContent = `No se pudo dibujar este esquema: ${(e as Error).message}`;
      box.replaceChildren(p);
      return;
    }
    mounted.current = Object.assign(m, { shape, insides });
    setLive({ el: m.el, dag, root, escena: m.escena });
    let alive = true;
    void m.ready.then(() => {
      if (!alive || mounted.current !== m) return;
      setSlots({ cards: { ...cards }, chips: { ...chips } });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dag, lookKey, moving, rangeVersion, resetVersion, style, theme, findings]);
  // Gone from the page: the scene goes too.
  useEffect(
    () => () => {
      mounted.current?.dispose();
      mounted.current = null;
      setLive(null);
    },
    [],
  );
  // The strip's zoom buttons: the engine zooms the scene (and draws its wires at that size).
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    const m = mounted.current;
    if (m && Math.abs(m.escena.config().zoom - zoom) > 0.001) m.escena.ponerZoom(zoom);
  }, [zoom, slots]);

  // Right click on a formula's card or a number: Cells' menu (charts, export, values). On a tablet
  // (iPad Safari has no right click), holding a finger still on a card or a pill opens it too.
  useEffect(() => {
    const box = slot.current;
    if (!box || !dag) return;
    const nameOf = (id: string | undefined) => (id ? mounted.current?.cells.names[id] : undefined);
    /** Cells' menu for the card or pill under the target; false when it is neither. */
    const openMenuAt = (e: Event, target: Element, x: number, y: number) => {
      const num = nameOf((target.closest?.('.dato') as HTMLElement | null)?.dataset.n);
      const card = nameOf((target.closest?.('.tj') as HTMLElement | null)?.dataset.n);
      const pick = num && dag.paramCell[num] && !dag.formulaCell[num] ? { kind: 'chip' as const, name: num } : card && dag.formulaCell[card] ? { kind: 'card' as const, name: card } : null;
      if (!pick) return false;
      e.preventDefault();
      e.stopPropagation();
      setMenu({ x, y, ...pick });
      return true;
    };
    const onContext = (e: MouseEvent) => openMenuAt(e, e.target as Element, e.clientX, e.clientY);
    box.addEventListener('contextmenu', onContext, true);
    let hold: { timer: number; x: number; y: number; id: number } | null = null;
    const cancelHold = () => {
      if (hold) clearTimeout(hold.timer);
      hold = null;
    };
    const onDown = (e: PointerEvent) => {
      touched.current = e.pointerType === 'touch';
      if (e.pointerType !== 'touch') return;
      cancelHold();
      const target = e.target as Element;
      hold = { x: e.clientX, y: e.clientY, id: e.pointerId, timer: window.setTimeout(() => {
        if (hold && openMenuAt(e, target, hold.x, hold.y)) navigator.vibrate?.(10);
        hold = null;
      }, 550) };
    };
    const onMove = (e: PointerEvent) => {
      if (hold && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 8) cancelHold();
    };
    box.addEventListener('pointerdown', onDown, true);
    box.addEventListener('pointermove', onMove, true);
    box.addEventListener('pointerup', cancelHold, true);
    box.addEventListener('pointercancel', cancelHold, true);
    return () => {
      box.removeEventListener('contextmenu', onContext, true);
      cancelHold();
      box.removeEventListener('pointerdown', onDown, true);
      box.removeEventListener('pointermove', onMove, true);
      box.removeEventListener('pointerup', cancelHold, true);
      box.removeEventListener('pointercancel', cancelHold, true);
    };
  }, [dag]);

  const strip = matrixView ? <MatrixStrip evaluation={evaluation} view={matrixView} whole={whole} setWhole={(v) => setWholeAsked(v)} /> : null;
  if (whole)
    return (
      <>
        {strip}
        <div className="dag-zoom matrix-whole">
          <div ref={wholeSlot} className="equation-dag" />
        </div>
      </>
    );
  if (!dag)
    return (
      <>
        {strip}
        <p className="empty eq-empty">
          {matrixView?.matrix.anchor
            ? `Esta entrada la escribe la fórmula de ${matrixView.matrix.anchor}: arriba se ve de qué sale; elegí ${matrixView.matrix.anchor} para ver su ecuación, o «Ver toda la matriz».`
            : matrixView
              ? 'Esta entrada es un dato: arriba se ve dónde está en su matriz.'
              : 'Elegí una celda con fórmula para ver su ecuación y de dónde salen sus datos; el esquema se abre solo.'}
        </p>
      </>
    );
  const nameOfParam = (p: string) => (params[p] ? texToPlain(params[p].symbol) : '');
  // The color the engine gave the formula (its wires and symbol), for its small chart.
  const colorOf = (f: Formula) => {
    const id = mounted.current?.cells.ids[f.name];
    const c = id ? mounted.current?.escena.raiz.querySelector<HTMLElement>(`.tj[data-n="${CSS.escape(id)}"]`) : null;
    return (c && getComputedStyle(c).getPropertyValue('--c').trim()) || 'currentColor';
  };
  const open = (next: Pick) => {
    setPick(next);
    setPlot(true);
  };
  const cellText = (c: DagCell | undefined) => (c ? `${c.sheetId === root.sheetId ? '' : `${wb.sheets.find((s) => s.id === c.sheetId)?.name}!`}${c.key}` : '');

  const shownText = dag && model ? valueTexts(dag, model) : null;
  const detail = dag && model && rootName && shownText ? cardDetail(wb, dag, model, rootName, shownText) : null;
  const formDato = form && model?.datos.find((d) => d.id === form.id);
  const formCell = formDato ? `${formDato.cell.sheetId}!${formDato.cell.key}` : '';
  const typedRange = formCell ? readRanges()[formCell] : undefined;

  return (
    <>
      {strip}
      <div className="eq-teach-bar" role="group" aria-label="Acomodo del esquema">
        <button
          type="button"
          className="pill"
          aria-pressed={moving}
          title="Arrastrá cualquier tarjeta o dato a otro lugar; el acomodo se guarda en este navegador para esta celda"
          onClick={() => setMoving((v) => !v)}
        >
          {moving ? 'Listo' : 'Mover tarjetas'}
        </button>
        {hasLayout && (
          <button
            type="button"
            className="pill"
            title="Olvida el acomodo hecho a mano y vuelve a acomodar todo solo"
            onClick={() => {
              saveLayout(layoutKey, null);
              setLayoutVersion((v) => v + 1);
              setResetVersion((v) => v + 1);
            }}
          >
            Acomodo automático
          </button>
        )}
        {moving && <span className="hint">Arrastrá las tarjetas y los datos. Mientras tanto los datos no cambian de valor.</span>}
      </div>
      <div className="dag-zoom">
        <div ref={slot} className="equation-dag" />
      </div>
      {formulas.map((f) => {
        const el = slots.cards[f.name];
        if (!el) return null;
        const sw = sweeps[param];
        if (!showsCurve(f.name)) return null;
        return createPortal(
          <Spark
            samples={sw ? sw.xs.map((x, j) => ({ x, y: sw.outs[f.name][j] })) : null}
            current={values[param]}
            color={colorOf(f)}
            title={(g) => `${texToPlain(f.symbol)} según ${nameOfParam(param)}: ${g.text} Clic para ampliar.`}
            onClick={() => open({ param, out: f.name, from: '', to: '' })}
          />,
          el,
          f.name,
        );
      })}
      {Object.keys(params).map((p) => {
        const el = slots.chips[p];
        if (!el) return null;
        el.classList.toggle('is-chosen', p === param && formulas.some((f) => showsCurve(f.name)));
        if (!showsChip(p)) return null;
        const sw = sweeps[p];
        return createPortal(
          <Spark
            samples={sw ? sw.xs.map((x, j) => ({ x, y: sw.outs[rootName][j] })) : null}
            current={values[p]}
            color="currentColor"
            title={(g) => `${texToPlain(formulas[0].symbol)} según ${nameOfParam(p)}: ${g.text} Clic para ver cada ecuación según ${nameOfParam(p)}.`}
            onClick={() => setPick({ param: p, out, from: '', to: '' })}
          />,
          el,
          p,
        );
      })}
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          {menu.kind === 'card' ? (() => {
            const f = formulas.find((x) => x.name === menu.name);
            if (!f) return null;
            const sym = texToPlain(f.symbol);
            const curveKey = keyOf('card', f.name, 'curva');
            const cells = mounted.current?.cells;
            const id = cells?.ids[f.name] ?? '';
            const program = calledProgram(wb, cells?.celdas.find((c) => `${c.hoja}!${c.clave}` === id)?.formula);
            return (
              <>
                <div className="ctx-title">{sym} · {cellText(dag.formulaCell[f.name])}</div>
                {Object.keys(params).length > 0 && (
                  <MenuCheck on={showsCurve(f.name)} disabled={sparksAll} onClick={() => toggle(curveKey)}>
                    Gráfico al lado: {sym} según {nameOfParam(param)}
                  </MenuCheck>
                )}
                {Object.keys(params).length > 0 && (
                  <button type="button" onClick={() => open({ param, out: f.name, from: '', to: '' })}>Ampliar en el gráfico grande</button>
                )}
                {program && (
                  <button type="button" onClick={() => mounted.current?.escena.abrir(id)}>
                    {mounted.current?.escena.abiertos.includes(id) ? `Cerrar ${program}` : `Ver ${program} por dentro`}
                  </button>
                )}
                <button type="button" onClick={() => dag.formulaCell[f.name] && onSelect(dag.formulaCell[f.name])}>Ir a la celda {cellText(dag.formulaCell[f.name])}</button>
                <button type="button" onClick={() => void exportPicture(wb, evaluation, theme, f.name, 'pdf').catch((e) => notify((e as Error).message))}>Exportar esta ecuación como PDF</button>
                <button type="button" onClick={() => void exportPicture(wb, evaluation, theme, f.name, 'png').catch((e) => notify((e as Error).message))}>Exportar esta ecuación como PNG</button>
                <button type="button" onClick={() => void exportPicture(wb, evaluation, theme, undefined, 'pdf').catch((e) => notify((e as Error).message))}>Exportar el esquema completo como PDF</button>
              </>
            );
          })() : (() => {
            const p = menu.name;
            if (!params[p]) return null;
            const sym = nameOfParam(p), res = texToPlain(formulas[0].symbol);
            return (
              <>
                <div className="ctx-title">{sym} · {params[p].label}</div>
                <MenuCheck on={showsChip(p)} disabled={sparksAll} onClick={() => toggle(keyOf('chip', p, 'dato'))}>
                  Gráfico al lado: {res} según {sym}
                </MenuCheck>
                <button type="button" onClick={() => setPick({ param: p, out, from: '', to: '' })}>Que las curvas de las ecuaciones sigan a {sym}</button>
                <button type="button" onClick={() => open({ param: p, out: rootName, from: '', to: '' })}>Ampliar: {res} según {sym}</button>
                <button type="button" onClick={() => setForm({ kind: 'valor', id: p, x: menu.x, y: menu.y })}>Probar otro valor de {sym}…</button>
                <button type="button" onClick={() => setForm({ kind: 'rango', id: p, x: menu.x, y: menu.y })}>Cambiar el rango de {sym}…</button>
                {dag.paramCell[p] && <button type="button" onClick={() => onSelect(dag.paramCell[p])}>Ir a la celda {cellText(dag.paramCell[p])}</button>}
              </>
            );
          })()}
          {charts.length > 0 && <button type="button" className="ctx-quiet" onClick={() => setCharts([])}>Quitar todos los gráficos elegidos</button>}
        </ContextMenu>
      )}
      {detail && <CardDetail detail={detail} onGo={onSelect} />}
      {form && formDato && (
        <ValueForm
          kind={form.kind}
          name={texToPlain(formDato.symbol)}
          x={form.x}
          y={form.y}
          value={values[form.id]}
          range={typedRange ?? { min: formDato.min, max: formDato.max, step: formDato.step }}
          custom={!!typedRange}
          onValue={(x) => mounted.current?.setValue(form.id, x)}
          onRange={(r) => {
            saveRange(formCell, r);
            setRangeVersion((v) => v + 1);
          }}
          onClose={() => setForm(null)}
        />
      )}
      {dag.cut > 0 && (
        <p className="empty" style={{ paddingTop: 0 }}>
          {dag.cut} fórmula{dag.cut === 1 ? '' : 's'} más arriba no se dibuja{dag.cut === 1 ? '' : 'n'}: aparecen como datos. Subí los niveles en el panel para verlas.
        </p>
      )}
      {!sparksAll && !charts.length && (
        <p className="empty" style={{ paddingTop: 0 }}>Clic derecho (en una tablet, mantené apretado) en una ecuación o en un dato para poner un gráfico al lado.</p>
      )}
      {plot && <FunctionPlot dag={dag} param={param} out={out} pick={pick} setPick={setPick} />}
    </>
  );
}

function MenuCheck({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick(): void; children: ReactNode }) {
  return (
    <button type="button" role="menuitemcheckbox" aria-checked={on} disabled={disabled} title={disabled ? 'Con «En todas» prendido ya se muestra; apagalo para elegir uno por uno.' : undefined} onClick={onClick}>
      <span className="ctx-check">{on ? '✓' : ''}</span>
      {children}
    </button>
  );
}

/**
 * A small chart in a slot of a card or a data pill: the curve, a dot at today's value, and (on
 * cards) a short reading of its shape.
 */
function Spark({ samples, current, color, title, onClick }: {
  samples: Sample[] | null;
  current: number;
  color: string;
  title: (g: ReturnType<typeof readGrowth>) => string;
  onClick(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Keep the engine from taking this as a click on the card or a drag of the pill.
    const stop = (e: Event) => e.stopPropagation();
    const click = (e: Event) => {
      e.stopPropagation();
      clickRef.current();
    };
    el.addEventListener('pointerdown', stop);
    el.addEventListener('mousedown', stop);
    el.addEventListener('click', click);
    return () => {
      el.removeEventListener('pointerdown', stop);
      el.removeEventListener('mousedown', stop);
      el.removeEventListener('click', click);
    };
  }, []);
  // The engine's place beside a value: 44 × 16 px.
  const W = 44, H = 16, pad = 2;
  const growth = samples ? readGrowth(samples) : null;
  const pts = samples?.filter((s): s is { x: number; y: number } => s.y !== null) ?? [];
  let path = '', dot: { x: number; y: number } | null = null;
  if (pts.length > 1) {
    const x0 = samples![0].x, x1 = samples![samples!.length - 1].x;
    const ys = pts.map((p) => p.y);
    const lo = minOf(ys), hi = maxOf(ys), flat = hi - lo <= Math.max(Math.abs(hi), 1) * 1e-9;
    const px = (x: number) => pad + ((x - x0) / (x1 - x0 || 1)) * (W - 2 * pad);
    const py = (y: number) => (flat ? H / 2 : H - pad - ((y - lo) / (hi - lo)) * (H - 2 * pad));
    let pen = false;
    for (const s of samples!) {
      if (s.y === null) {
        pen = false;
        continue;
      }
      path += `${pen ? 'L' : 'M'}${px(s.x).toFixed(1)},${py(s.y).toFixed(1)}`;
      pen = true;
    }
    // Today's value: the sample nearest to it.
    const near = pts.reduce((a, b) => (Math.abs(b.x - current) < Math.abs(a.x - current) ? b : a));
    dot = { x: px(near.x), y: py(near.y) };
  }
  const faint = growth?.kind === 'constant';
  return (
    <div
      ref={ref}
      role="button"
      tabIndex={-1}
      title={growth ? title(growth) : 'Calculando…'}
      style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, width: W, opacity: faint ? 0.45 : 1 }}
    >
      <svg width={W} height={H} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
        {!samples && <line x1={pad} x2={W - pad} y1={H / 2} y2={H / 2} stroke="currentColor" strokeOpacity={0.2} strokeDasharray="2 3" />}
        {path && <path d={path} fill="none" stroke={color} strokeWidth={1.3} strokeLinejoin="round" strokeLinecap="round" />}
        {dot && <circle cx={dot.x} cy={dot.y} r={2.2} fill={color} stroke="var(--well, #fff)" strokeWidth={1} />}
      </svg>
    </div>
  );
}

/** How one result changes when one of its data changes, recalculated with Cells' engine. */
function FunctionPlot({ dag, param, out, pick, setPick }: { dag: Dag; param: string; out: string; pick: Pick | null; setPick(p: Pick): void }) {
  const params = dag.state.parameters as Record<string, Param>;
  const formulas = dag.state.formulas as Formula[];
  const values = dag.state.values as Record<string, number>;
  const paramIds = Object.keys(params);
  const v = param ? values[param] : 0;
  const auto = autoRange(v);
  const typed = pick && pick.param === param ? pick : null;
  const from = typed && typed.from !== '' && Number.isFinite(+typed.from) ? +typed.from : auto[0];
  const to = typed && typed.to !== '' && Number.isFinite(+typed.to) ? +typed.to : auto[1];

  const samples = useMemo(() => {
    if (!param || !out) return [];
    return Array.from({ length: 61 }, (_, i) => {
      const x = from + ((to - from) * i) / 60;
      const y = dag.recompute({ ...values, [param]: x }).outputs[out] ?? null;
      return { x, y: y !== null && Number.isFinite(y) ? y : null };
    });
  }, [dag, param, out, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!paramIds.length) return <p className="empty">Esta fórmula no tiene datos numéricos para variar.</p>;

  const p = params[param];
  const f = formulas.find((x) => x.name === out)!;
  const xName = texToPlain(p.symbol), yName = texToPlain(f.symbol);
  const growth = readGrowth(samples);
  const set = (patch: Partial<Pick>) => setPick({ param, out, from: typed?.from ?? '', to: typed?.to ?? '', ...patch });

  return (
    <div className="function-plot">
      <div className="plot-controls">
        <label>
          Resultado{' '}
          <select value={out} onChange={(e) => set({ out: e.target.value })}>
            {formulas.map((x) => <option key={x.name} value={x.name}>{texToPlain(x.symbol)} · {x.label}</option>)}
          </select>
        </label>
        <label>
          según{' '}
          <select value={param} onChange={(e) => setPick({ param: e.target.value, out, from: '', to: '' })}>
            {paramIds.map((id) => <option key={id} value={id}>{texToPlain(params[id].symbol)} · {params[id].label}</option>)}
          </select>
        </label>
        <label>desde <input inputMode="decimal" value={typed && typed.from !== '' ? typed.from : String(from)} onChange={(e) => set({ from: e.target.value })} /></label>
        <label>hasta <input inputMode="decimal" value={typed && typed.to !== '' ? typed.to : String(to)} onChange={(e) => set({ to: e.target.value })} /></label>
      </div>
      <Plot
        kind="line"
        data={{ categories: samples.map((s) => String(s.x)), xs: samples.map((s) => s.x), series: [{ name: yName, values: samples.map((s) => s.y) }], numericX: true }}
        xLabel={`${xName} (${p.label})`}
        yLabel={yName}
        marker={{ x: v, label: `hoy: ${xName} = ${show(Number(v.toPrecision(4)))}` }}
        height={240}
        empty="Con estos valores la fórmula no da un número (revisá el rango)."
      />
      <p className="growth"><b>{yName}</b> según <b>{xName}</b>: {growth.text}</p>
    </div>
  );
}
