import { useState } from 'react';
import { LAYER_COLORS, LAYER_KINDS, layerColor, newLayer, type CanvasSpec, type Layer, type LayerKind } from '../../canvas/types';
import type { Ready } from '../../canvas/layers';
import type { Fact, LayerFacts } from '../../canvas/facts';
import { MAP_PRESETS, presetOf, type MapGrid } from '../../canvas/maps';
import { mapResults, type CellWrite } from '../../canvas/mapResults';
import type { CanvasUpdate } from './CanvasArea';
import { afterRelease } from '../afterRelease';

// Beside the drawing: its layers, each editable in place, and what the canvas reads from them
// (roots, extremes, crossings, the conic's type and axes…).

interface Props {
  spec: CanvasSpec;
  ready: Ready[];
  facts: { layers: LayerFacts[]; shared: Fact[] };
  change(fn: CanvasUpdate): void;
  /** The current selection ("C6:E8") and active cell ("B2"), to fill a range or a cell. */
  selection: string;
  activeKey: string;
  /** Maps: how far each has carried the plane, the slider and the animation. */
  morph: Record<string, number>;
  setMorph(id: string, t: number): void;
  animate(id: string): void;
  writeCells(cells: CellWrite[]): void;
}

/** A text field that saves when it loses focus or on Enter, so typing doesn't recalc at each key. */
function Field({ value, onSave, label, placeholder, mono = true }: { value: string; onSave(v: string): void; label: string; placeholder?: string; mono?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className={`field${mono ? ' mono' : ''}`}
      aria-label={label}
      placeholder={placeholder}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        // Saved when the press that took the focus is released, so the button pressed still gets its click.
        if (draft !== null && draft !== value) afterRelease(() => onSave(draft));
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(null);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

function LayerEditor({ layer, set, selection, activeKey, map }: { layer: Layer; set(patch: Partial<Layer>): void; selection: string; activeKey: string; map?: MapTools }) {
  const expr = (key: 'expr' | 'expr2', label: string, placeholder: string) => (
    <label className="cv-row">
      <span>{label}</span>
      <Field label={label} value={layer[key] ?? ''} placeholder={placeholder} onSave={(v) => set({ [key]: v })} />
    </label>
  );
  const interval = (
    <div className="cv-row cv-pair">
      <span>{layer.kind === 'polar' ? 'θ de' : 't de'}</span>
      <Field label="Desde" value={layer.from ?? ''} placeholder="0" onSave={(v) => set({ from: v })} />
      <span>a</span>
      <Field label="Hasta" value={layer.to ?? ''} placeholder="2*pi" onSave={(v) => set({ to: v })} />
    </div>
  );
  const range = (label: string, key: 'range' | 'data' = 'range') => (
    <div className="cv-row">
      <span>{label}</span>
      <Field label={label} value={layer[key] ?? ''} placeholder="C6:E8" onSave={(v) => set({ [key]: v.toUpperCase().replace(/\$/g, '').trim() })} />
      <button type="button" className="pill" title={`Usar ${selection}`} onClick={() => set({ [key]: selection })}>
        Usar {selection}
      </button>
    </div>
  );
  const cell = (key: 'input' | 'output', label: string) => (
    <div className="cv-row">
      <span>{label}</span>
      <Field label={label} value={layer[key] ?? ''} placeholder="B2" onSave={(v) => set({ [key]: v.toUpperCase().replace(/\$/g, '').trim() })} />
      <button type="button" className="pill" title={`Usar ${activeKey}`} onClick={() => set({ [key]: activeKey })}>
        Usar {activeKey}
      </button>
    </div>
  );
  switch (layer.kind) {
    case 'function': return expr('expr', 'y =', 'x^2 - 2x');
    case 'polar': return <>{expr('expr', 'r =', 'cos(3θ)')}{interval}</>;
    case 'parametric': return <>{expr('expr', 'x(t) =', 'cos(t)')}{expr('expr2', 'y(t) =', 'sen(t)')}{interval}</>;
    case 'implicit': return expr('expr', '0 =', 'x^2 + y^2 = 4');
    case 'conic': return range('Matriz M');
    case 'transform': return range('Matriz A');
    case 'system': return range('Ecuaciones (a b c)');
    case 'complex': return range('Rango (a+bi)');
    case 'map': return <MapEditor layer={layer} set={set} range={range} tools={map!} />;
    case 'points': return range('Rango (x, y)');
    case 'vectors': return range('Matriz (columnas)');
    case 'sheet': return <>{cell('input', 'x es')}{cell('output', 'y es')}</>;
  }
}

interface MapTools {
  t: number;
  setT(t: number): void;
  animate(): void;
  /** Writes the results beside the data; undefined when there is nothing to write. */
  write?: () => void;
}

/** A map of the plane: which one, its (u, v) grid, the sheet's data it carries, and the transition. */
function MapEditor({ layer, set, range, tools }: { layer: Layer; set(patch: Partial<Layer>): void; range(label: string, key?: 'range' | 'data'): JSX.Element; tools: MapTools }) {
  const preset = presetOf(layer.preset);
  const grid = layer.grid ?? preset?.grid ?? MAP_PRESETS[0].grid;
  const complex = layer.mode === 'complex';
  const g = (key: keyof MapGrid, label: string) => <Field label={label} value={grid[key]} onSave={(v) => set({ grid: { ...grid, [key]: v } })} />;
  const [nu, nv] = complex ? ['Re z', 'Im z'] : ['u', 'v'];
  return (
    <>
      <label className="cv-row">
        <span>Cuál</span>
        <select
          className="field"
          aria-label="Transformación"
          value={layer.preset ?? ''}
          onChange={(e) => {
            const p = presetOf(e.target.value);
            if (p) set({ preset: p.id, mode: p.mode, expr: p.expr, expr2: p.expr2, grid: { ...p.grid } });
          }}
        >
          {MAP_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>
      </label>
      {layer.mode === 'complex' && (
        <label className="cv-row">
          <span>w =</span>
          <Field label="w = f(z)" value={layer.expr ?? ''} placeholder="z^2" onSave={(v) => set({ expr: v })} />
        </label>
      )}
      {layer.mode === 'coords' && (
        <>
          <label className="cv-row"><span>x =</span><Field label="x(u, v)" value={layer.expr ?? ''} placeholder="u cos(v)" onSave={(v) => set({ expr: v })} /></label>
          <label className="cv-row"><span>y =</span><Field label="y(u, v)" value={layer.expr2 ?? ''} placeholder="u sen(v)" onSave={(v) => set({ expr2: v })} /></label>
        </>
      )}
      {layer.mode === 'matrix' && range('Matriz 2×2 o 3×3')}
      <div className="cv-row cv-pair">
        <span>{nu} de</span>{g('u0', `${nu} desde`)}<span>a</span>{g('u1', `${nu} hasta`)}<span>cada</span>{g('du', `${nu} cada`)}
      </div>
      <div className="cv-row cv-pair">
        <span>{nv} de</span>{g('v0', `${nv} desde`)}<span>a</span>{g('v1', `${nv} hasta`)}<span>cada</span>{g('dv', `${nv} cada`)}
      </div>
      {range(layer.inverse ? 'Puntos (x, y) a leer' : complex ? 'Datos (a+bi o x, y)' : 'Datos (u, v)', 'data')}
      <label className="cv-check">
        <input type="checkbox" checked={!!layer.inverse} onChange={(e) => set({ inverse: e.target.checked })} />
        Los datos están en el plano de llegada: buscar de dónde vienen ({complex ? 'z' : 'u, v'})
      </label>
      {complex && (
        <label className="cv-check">
          <input type="checkbox" checked={!!layer.triangles} onChange={(e) => set({ triangles: e.target.checked })} />
          Triángulo de cada imagen: |w|² = (Re w)² + (Im w)²
        </label>
      )}
      <label className="cv-check">
        <input type="checkbox" checked={layer.nodes !== false} onChange={(e) => set({ nodes: e.target.checked })} />
        Marcar los nodos de la cuadrícula
      </label>
      <div className="cv-row cv-morph">
        <span>Transición</span>
        <input type="range" min={0} max={1} step={0.01} value={tools.t} aria-label="Transición: del plano original (0) al transformado (1)" onChange={(e) => tools.setT(+e.target.value)} />
        <button type="button" className="pill" title="Ver cómo se deforma el plano, de 0 a 1" onClick={tools.animate}>▶ Animar</button>
      </div>
      {tools.write && (
        <button type="button" className="pill" title="Escribe en las celdas de al lado de los datos dónde cae cada punto (o sus coordenadas u, v)" onClick={tools.write}>
          Escribir los resultados en la hoja
        </button>
      )}
    </>
  );
}

export function CanvasSide({ spec, ready, facts, change, selection, activeKey, morph, setMorph, animate, writeCells }: Props) {
  const [adding, setAdding] = useState<LayerKind>('function');
  const setLayer = (id: string, patch: Partial<Layer>) => change((s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  const used = new Set(spec.layers.map((l) => l.color));
  const nextColor = Array.from({ length: LAYER_COLORS }, (_, i) => i).find((i) => !used.has(i)) ?? spec.layers.length % LAYER_COLORS;

  return (
    <div className="cv-side">
      {spec.layers.map((layer, i) => {
        const r = ready.find((x) => x.layer.id === layer.id);
        const kind = LAYER_KINDS.find((k) => k.id === layer.kind)!;
        const lf = facts.layers.find((f) => f.id === layer.id);
        return (
          <section key={layer.id} className={`cv-layer${layer.hidden ? ' off' : ''}`} aria-label={`Capa ${i + 1}: ${kind.label}`}>
            <header>
              <button
                type="button"
                className="cv-swatch"
                style={{ background: layerColor(layer.color) }}
                aria-label="Cambiar el color"
                title="Cambiar el color"
                onClick={() => setLayer(layer.id, { color: (layer.color + 1) % LAYER_COLORS })}
              />
              <b>{i + 1}. {kind.label}</b>
              <span className="cv-tools">
                <button type="button" className="icon-btn" aria-pressed={!layer.hidden} title={layer.hidden ? 'Mostrar' : 'Ocultar'} onClick={() => setLayer(layer.id, { hidden: !layer.hidden })}>
                  {layer.hidden ? '◌' : '●'}
                </button>
                <button type="button" className="icon-btn" aria-label="Quitar la capa" title="Quitar la capa" onClick={() => change((s) => ({ ...s, layers: s.layers.filter((l) => l.id !== layer.id) }))}>
                  ×
                </button>
              </span>
            </header>
            <LayerEditor
              layer={layer}
              set={(p) => setLayer(layer.id, p)}
              selection={selection}
              activeKey={activeKey}
              map={{
                t: morph[layer.id] ?? 1,
                setT: (t) => setMorph(layer.id, t),
                animate: () => animate(layer.id),
                write: r?.kind === 'map' && r.points.length ? () => writeCells(mapResults(r)) : undefined,
              }}
            />
            {r?.kind === 'error' && <p className="cv-error" role="alert">{r.message}</p>}
            {lf && lf.facts.length > 0 && (
              <dl className="cv-facts">
                {lf.facts.map((f) => (
                  <div key={f.label}>
                    <dt>{f.label}</dt>
                    <dd>{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        );
      })}
      {facts.shared.length > 0 && (
        <dl className="cv-facts shared">
          {facts.shared.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="cv-add">
        <select className="field" aria-label="Tipo de capa" value={adding} onChange={(e) => setAdding(e.target.value as LayerKind)}>
          {LAYER_KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label} — {k.hint}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="pill"
          onClick={() => {
            const patch: Partial<Layer> =
              adding === 'conic' || adding === 'transform' || adding === 'system' || adding === 'complex' || adding === 'points' || adding === 'vectors' ? { range: selection }
              : adding === 'map' ? (selection.includes(':') ? { data: selection } : {}) : adding === 'sheet' ? { input: activeKey } : {};
            change((s) => ({ ...s, layers: [...s.layers, newLayer(adding, nextColor, patch)] }));
          }}
        >
          Agregar capa
        </button>
      </div>
      <p className="hint">
        Escribí como en papel: 2x, x², sen(x), raiz(x), pi, y celdas como A1. Arrastrá el fondo para moverte, la rueda para
        acercar y los puntos para cambiar sus celdas. Doble clic: ajustar.
      </p>
    </div>
  );
}
