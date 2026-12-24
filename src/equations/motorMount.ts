// The equation diagram on the page, drawn with motor-esquemas (our own engine, copied in
// src/vendor/motor-esquemas): a pill for each number, a card for each formula and for each
// calculus function unfolded from its text, cables from where a value is made to where it is
// used. The equations are written with KaTeX; each symbol carries its color and data-uso, so
// the engine lights up every use of a symbol and shows numbers in place of symbols while a
// number is dragged. Values come from Cells' engine (Dag.recompute).
// A big range read whole is a vector or matrix pill (bars, or a small grid or heat map) with its
// dimension on its cables; a formula that answers VERDADERO/FALSO says if it holds; inputs that
// close a loop are dashed return cables.

import '../vendor/motor-esquemas/esquema.css';
import { crearEsquema, barraEsquema, pildoraMatriz, pildoraVector, type DefDato, type DefTarjeta, type Esquema, type Piel, type Modo, type Division } from '../vendor/motor-esquemas';
import { loadKatex, texToHtml } from '../notation/katex';
import type { Dag, DagCell } from './dag';
import { motorModel, sampleGrid, type MotorModel, type MotorObject } from './motorModel';
import { diagramNumber } from './numbers';
import { texToPlain } from './names';
import { nextFrames } from './snapshot';

export interface MotorLook {
  piel: Piel;
  modo: Modo;
  division: Division;
}
export const DEFAULT_LOOK: MotorLook = { piel: 'circuito', modo: 'h', division: 'barra' };

const LOOK_KEY = 'cells:esquema';

/** The skin, layout and division last chosen in the diagram's bar (kept in this browser). */
export function readLook(): MotorLook {
  try {
    const v = JSON.parse(localStorage.getItem(LOOK_KEY) ?? 'null') as Partial<MotorLook> | null;
    return {
      piel: v?.piel === 'plano' ? 'plano' : 'circuito',
      modo: v?.modo === 'v' ? 'v' : DEFAULT_LOOK.modo,
      division: v?.division === 'linea' ? 'linea' : 'barra',
    };
  } catch {
    return DEFAULT_LOOK;
  }
}

export function saveLook(look: MotorLook) {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    // Private mode: the choice lasts until the page is closed.
  }
}

export interface MotorMounted {
  /** The diagram's own element (what is exported). */
  el: HTMLElement;
  /** Resolves once the equations are written, the fonts are in and the cables drawn. */
  ready: Promise<void>;
  /** The engine, once ready. */
  esquema(): Esquema | null;
  model: MotorModel;
  /** Lay the cards out again (a chart appeared beside one). */
  relayout(): void;
  /** Gives a number a value (typed by hand) and recalculates, as a drag that ends there. */
  setValue(id: string, x: number): void;
  dispose(): void;
}

export interface MountOptions {
  look: MotorLook;
  /** The line type of each color (B/W printing), by color index; empty: solid. */
  dashes: string[];
  /** The value a formula shows when it isn't a number (DERIVADA writes a function). */
  text?(name: string): string | null;
  /** A card was clicked: its cell. */
  onSelect?(cell: DagCell): void;
  /** The bar (skin, layout, division) changed. */
  onLook?(look: MotorLook): void;
  /** Draw the bar above the diagram (not when exporting). */
  bar?: boolean;
  /** A cell's value in the sheet (to draw the ranges read whole). */
  cellValue?(sheetId: string, key: string): unknown;
  /** Cards and pills move anywhere by hand (then numbers are not dragged); where they were left. */
  move?: boolean;
  positions?: Record<string, { x: number; y: number }>;
  onMoved?(pos: Record<string, { x: number; y: number }>): void;
  /** A number's range typed by hand, by node id. */
  ranges?: Record<string, { min: number; max: number; step: number }>;
  /** A number was touched without dragging it. */
  onTapDato?(id: string): void;
}

const VERDICT = { si: 'verifica', no: 'no verifica', nada: '' };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Mounts the diagram of `dag` inside `slot` (replacing what was there). */
export function mountMotor(slot: HTMLElement, dag: Dag, opts: MountOptions): MotorMounted {
  const model = motorModel(dag);
  const box = document.createElement('div');
  box.className = 'cm-diagram';
  slot.replaceChildren(box);
  let esq: Esquema | null = null;
  let gone = false;
  const values = { ...(dag.state.values as Record<string, number>) };
  let outputs = { ...(dag.state.outputs as Record<string, number | null>) };
  let errors = { ...((dag.state.output_errors ?? {}) as Record<string, string>) };
  let verdicts = { ...((dag.state.verdicts ?? {}) as Record<string, boolean>) };
  const digitsOf = new Map(model.datos.map((d) => [d.id, d.digits]));

  const shown = (id: string): string => {
    if (id in values) return diagramNumber(values[id], digitsOf.get(id) ?? 3);
    if (errors[id]) return errors[id];
    if (id in verdicts) return verdicts[id] ? 'VERDADERO' : 'FALSO';
    const v = outputs[id];
    if (v !== null && v !== undefined && Number.isFinite(v)) return diagramNumber(v, 3);
    return opts.text?.(id) ?? '—';
  };

  const ready = (async () => {
    const katex = await loadKatex();
    if (gone) return;
    const tex = (t: string) => texToHtml(katex, t, false);
    const color = (id: string) => model.colors.get(id);
    // A symbol in an equation: its color, and data-uso so its uses light up together.
    const sym = (id: string) => {
      const c = color(id);
      const inner = `\\htmlData{uso=${id}}{${model.symbols[id] ?? '?'}}`;
      return c === undefined ? `\\htmlClass{cm-sim}{${inner}}` : `\\htmlClass{me-c${c}}{\\htmlClass{cm-sim}{${inner}}}`;
    };
    const withSymbols = (body: string) => body.replace(/\\(?:use|tangle)\{(\w+)\}/g, (_, id: string) => `{${sym(id)}}`);
    const span = (cls: string, html: string) => {
      const e = document.createElement('span');
      e.className = cls;
      e.innerHTML = html;
      return e;
    };

    const datos: DefDato[] = model.datos.map((d) => {
      const el = document.createElement('span');
      el.className = 'cm-dato';
      el.dataset.tangleParam = d.id;
      el.innerHTML = `${tex(sym(d.id))}<span class="cm-eq">=</span><b class="cm-val" data-val="${d.id}">${esc(shown(d.id))}</b>`;
      // Where a small chart of how the result changes with this number goes (EquationView fills it).
      el.append(span('cm-spark', ''));
      (el.lastChild as HTMLElement).dataset.sparkParam = d.id;
      return {
        id: d.id,
        el,
        color: color(d.id) ?? null,
        ayuda: `${texToPlain(d.symbol)}: ${d.label} · ${d.cell.key}. Arrastrá de costado (o con las flechas) para probar otros valores.`,
        valor: {
          leer: () => values[d.id],
          min: opts.ranges?.[d.id]?.min ?? d.min,
          max: opts.ranges?.[d.id]?.max ?? d.max,
          paso: opts.ranges?.[d.id]?.step ?? d.step,
          alCambiar: (x, fin) => change(d.id, x, fin),
        },
      };
    });

    // The ranges read whole: a vector or a matrix pill, with their values in the sheet.
    datos.push(...model.objects.map((o): DefDato => {
      const read = (key: string) => {
        const v = opts.cellValue?.(o.sheetId, key);
        return typeof v === 'number' ? v : null;
      };
      const simbolo = `<span class="cm-ref">${esc(o.ref)}</span>`;
      const formato = (x: number) => diagramNumber(x, 3);
      const grid = gridOf(o, read);
      const el = o.kind === 'vector'
        ? pildoraVector({ simbolo, valores: grid.flat().map((x) => x ?? NaN), formato })
        : pildoraMatriz({ simbolo, valores: sampleGrid(grid), formato });
      return { id: o.id, el, color: color(o.id) ?? null, tipo: o.kind, dim: o.dim, ayuda: `${o.ref}: ${o.kind === 'vector' ? 'un rango' : 'una matriz'} de ${o.rows} × ${o.cols}, que se usa entero.` };
    }));

    const tarjetas: DefTarjeta[] = model.cards.map((c) => {
      const ec = span('cm-ec', tex(`\\displaystyle ${sym(c.id)} = ${withSymbols(c.body)}`));
      const res = document.createElement('span');
      res.className = 'cm-res';
      if (c.kind === 'function') res.innerHTML = `<span class="cm-note">función de ${esc(c.v ?? 'x')}, ${c.source ? `escrita en ${esc(c.source)}` : 'escrita entre comillas en la fórmula'}</span>`;
      else {
        res.innerHTML = `${tex(sym(c.id))}<span class="cm-eq">=</span><b class="cm-val" data-val="${c.id}">${esc(shown(c.id))}</b>`;
        const spark = span('cm-spark', '');
        spark.dataset.spark = c.id;
        res.append(spark);
        if (c.id in verdicts) res.append(span('me-estado', ''));
      }
      return {
        id: c.id,
        titulo: c.title,
        codigo: c.code,
        entradas: c.inputs.map((id) => {
          const o = model.objects.find((x) => x.id === id);
          return { id, html: o ? `<span class="cm-ref">${esc(o.ref)}</span>` : tex(model.symbols[id] ?? '?') };
        }),
        ecuacion: ec,
        resultado: res,
        salida: tex(model.symbols[c.id] ?? '?'),
        color: color(c.id) ?? null,
        clases: [c.kind === 'function' ? 'cm-funcion' : 'cm-formula'],
      };
    });

    esq = crearEsquema(datos, tarjetas, {
      piel: opts.look.piel,
      modo: opts.look.modo,
      division: opts.look.division,
      clase: `cm-esquema${opts.dashes.some(Boolean) ? ' cm-dashes' : ''}`,
      mover: opts.move,
      posiciones: opts.positions,
      alMover: (pos) => opts.onMoved?.(pos),
      alTocar: (id) => {
        if (model.datos.some((d) => d.id === id)) return opts.onTapDato?.(id);
        const o = model.objects.find((x) => x.id === id);
        const cell = dag.formulaCell[id] ?? (o && { sheetId: o.sheetId, key: o.keys[0] });
        if (cell) opts.onSelect?.(cell);
      },
    });
    // The card's own data hooks for EquationView: the right click menu and the chart slots.
    model.cards.forEach((c) => esq!.nodo(c.id)?.setAttribute('data-node', c.id));
    model.cards.forEach((c) => {
      if (errors[c.id]) esq!.ponerEstado(c.id, 'no-verifica', { si: '', no: errors[c.id], nada: '' });
    });
    paintVerdicts();
    if (opts.dashes.some(Boolean)) {
      const style = document.createElement('style');
      style.textContent = opts.dashes.map((d, i) => (d ? `.cm-dashes .me-cable.me-c${i} { stroke-dasharray: ${d}; }` : '')).join('\n');
      box.append(style);
    }
    if (opts.bar !== false) {
      const bar = barraEsquema(esq, (q) => opts.onLook?.(q));
      bar.classList.add('cm-bar');
      box.append(bar);
    }
    box.append(esq.el);
    await document.fonts?.ready;
    await nextFrames(3);
  })();

  /** A number was dragged: recalculate, write the new values, and show numbers in what depends on it. */
  const change = (id: string, x: number, end: boolean) => {
    values[id] = x;
    const r = dag.recompute(values);
    outputs = r.outputs;
    errors = r.errors;
    verdicts = r.verdicts;
    paintVerdicts();
    box.querySelectorAll<HTMLElement>('[data-val]').forEach((b) => (b.textContent = shown(b.dataset.val!)));
    if (!esq) return;
    esq.revelar(end ? new Set() : esq.dependientes(id), shown);
    esq.redibujar();
  };

  /** A check's card: verifica or no verifica, with the values it has now. */
  function paintVerdicts() {
    for (const [id, ok] of Object.entries(verdicts)) esq?.ponerEstado(id, ok ? 'verifica' : 'no-verifica', VERDICT);
  }

  return {
    el: box,
    ready,
    esquema: () => esq,
    model,
    relayout: () => esq?.reacomodar(),
    setValue: (id, x) => change(id, x, true),
    dispose: () => {
      gone = true;
      box.remove();
    },
  };
}

/** A range's values, row by row (null: not a number). */
function gridOf(o: MotorObject, read: (key: string) => number | null): (number | null)[][] {
  return Array.from({ length: o.rows }, (_, i) => o.keys.slice(i * o.cols, (i + 1) * o.cols).map(read));
}
