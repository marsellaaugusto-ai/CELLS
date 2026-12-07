import { CALC_TOOLS, paramCell, sliderPos, sliderValue, type CalcKind, type ParamSpec } from '../../canvas/calcTools';
import type { Layer } from '../../canvas/types';
import { Field } from './Field';

// The editor of a tool layer (calculus, linear algebra): its function, and each parameter as a
// field (a number, an expression, a cell or a range) with a slider. The slider previews as it
// moves and saves when released; when the parameter is a cell, the cell is what changes.

/** What the frame lends the editor: the parameters' live values and the animation. */
export interface CalcControls {
  /** The value shown now: being dragged, or saved. */
  value(layer: Layer, key: string): string;
  preview(layer: Layer, key: string, v: string): void;
  commit(layer: Layer, key: string, v: string): void;
  /** ▶: sweeps the tool's main parameter (h down to 0, n up). */
  sweep(layer: Layer): void;
  /** The number a parameter stands for (it may be "2*pi" or B3). */
  number(src: string): number;
}

function Param({ layer, spec, c, set }: { layer: Layer; spec: ParamSpec; c: CalcControls; set(patch: Partial<Layer>): void }) {
  const stored = layer.params?.[spec.key] ?? spec.def;
  const saveText = (v: string) => set({ params: { ...layer.params, [spec.key]: v.trim() || spec.def } });
  if (spec.options) {
    return (
      <label className="cv-row">
        <span>{spec.label}</span>
        <select className="field" aria-label={spec.label} value={stored} onChange={(e) => saveText(e.target.value)}>
          {spec.options.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>
    );
  }
  const cell = paramCell(stored);
  const shown = c.value(layer, spec.key);
  const s = spec.slider;
  const pos = s ? sliderPos(s, c.number(shown)) : 0;
  // Saved when released (only if it moved: a Tab through the slider changes nothing).
  const release = (e: { currentTarget: HTMLInputElement }) => {
    if (c.value(layer, spec.key) !== stored) c.commit(layer, spec.key, String(sliderValue(s!, +e.currentTarget.value / 1000)));
  };
  return (
    <div className={`cv-row cv-param${spec.range ? ' cv-range' : ''}`} title={spec.title}>
      <span>{spec.label}</span>
      <Field label={spec.label} value={stored} placeholder={spec.range ? 'un rango, p. ej. B3:C4' : spec.def} onSave={saveText} />
      {s && (
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(pos * 1000)}
          aria-label={`${spec.label}${cell ? ` (escribe ${cell})` : ''}`}
          title={cell ? `Mueve el valor de ${cell}` : undefined}
          onChange={(e) => c.preview(layer, spec.key, String(sliderValue(s, +e.target.value / 1000)))}
          onPointerUp={release}
          onKeyUp={release}
        />
      )}
      {/* The number itself, when the field holds an expression or a cell, or while dragging. */}
      {s && <output className="cv-param-value">{shown === stored && Number.isFinite(Number(stored)) ? '' : String(+c.number(shown).toPrecision(4)).replace('.', ',')}</output>}
    </div>
  );
}

export function CalcEditor({ layer, set, controls }: { layer: Layer & { kind: CalcKind }; set(patch: Partial<Layer>): void; controls: CalcControls }) {
  const tool = CALC_TOOLS[layer.kind];
  return (
    <>
      {tool.exprLabel && (
        <label className="cv-row">
          <span>{tool.exprLabel}</span>
          <Field label={tool.exprLabel} value={layer.expr ?? ''} placeholder={tool.expr} onSave={(v) => set({ expr: v })} />
        </label>
      )}
      {tool.params.map((p) => (
        <Param key={p.key} layer={layer} spec={p} c={controls} set={set} />
      ))}
      {tool.sweep && (
        <button type="button" className="pill" onClick={() => controls.sweep(layer)}>
          ▶ {tool.sweep.label}
        </button>
      )}
    </>
  );
}
