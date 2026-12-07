import { useState } from 'react';
import { LAYER_COLORS, LAYER_KINDS, layerColor, newLayer, type CanvasSpec, type Layer, type LayerKind } from '../../canvas/types';
import type { Ready } from '../../canvas/layers';
import type { Fact, LayerFacts } from '../../canvas/facts';

// Beside the drawing: its layers, each editable in place, and what the canvas reads from them
// (roots, extremes, crossings, the conic's type and axes…).

interface Props {
  spec: CanvasSpec;
  ready: Ready[];
  facts: { layers: LayerFacts[]; shared: Fact[] };
  change(spec: CanvasSpec): void;
  /** The current selection ("C6:E8") and active cell ("B2"), to fill a range or a cell. */
  selection: string;
  activeKey: string;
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
        if (draft !== null && draft !== value) onSave(draft);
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

function LayerEditor({ layer, set, selection, activeKey }: { layer: Layer; set(patch: Partial<Layer>): void; selection: string; activeKey: string }) {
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
  const range = (label: string) => (
    <div className="cv-row">
      <span>{label}</span>
      <Field label={label} value={layer.range ?? ''} placeholder="C6:E8" onSave={(v) => set({ range: v.toUpperCase().replace(/\$/g, '').trim() })} />
      <button type="button" className="pill" title={`Usar ${selection}`} onClick={() => set({ range: selection })}>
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
    case 'points': return range('Rango (x, y)');
    case 'vectors': return range('Matriz (columnas)');
    case 'sheet': return <>{cell('input', 'x es')}{cell('output', 'y es')}</>;
  }
}

export function CanvasSide({ spec, ready, facts, change, selection, activeKey }: Props) {
  const [adding, setAdding] = useState<LayerKind>('function');
  const setLayer = (id: string, patch: Partial<Layer>) => change({ ...spec, layers: spec.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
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
                <button type="button" className="icon-btn" aria-label="Quitar la capa" title="Quitar la capa" onClick={() => change({ ...spec, layers: spec.layers.filter((l) => l.id !== layer.id) })}>
                  ×
                </button>
              </span>
            </header>
            <LayerEditor layer={layer} set={(p) => setLayer(layer.id, p)} selection={selection} activeKey={activeKey} />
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
              adding === 'conic' || adding === 'transform' || adding === 'system' || adding === 'complex' || adding === 'points' || adding === 'vectors' ? { range: selection } : adding === 'sheet' ? { input: activeKey } : {};
            change({ ...spec, layers: [...spec.layers, newLayer(adding, nextColor, patch)] });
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
