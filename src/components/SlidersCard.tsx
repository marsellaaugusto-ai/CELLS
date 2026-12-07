import { useState } from 'react';
import { parseLiteral } from '../engine/evaluate';
import { checkSlider, defaultSlider, SLIDER_MODES, type SliderSpec } from '../model/slider';
import type { Sheet, Workbook } from '../model/types';
import type { Edit } from '../state/workbook';
import { notify } from './Notices';
import { Card } from './ui';
import { allSliders, type useSliders } from './useSliders';

// Explorar → Deslizadores: make the active cell a slider, and every slider of the book with its
// handle, its play button and its properties (range, step, mode, duration).

type Sliders = ReturnType<typeof useSliders>;

/** A slider for the active cell, or why it can't be one. */
export function sliderFor(sheet: Sheet, key: string): SliderSpec | string {
  const raw = sheet.cells[key]?.raw ?? '';
  if (raw.startsWith('=')) return `${key} tiene una fórmula: un deslizador mueve un dato (un número).`;
  const v = parseLiteral(raw);
  if (raw !== '' && typeof v !== 'number') return `${key} no tiene un número.`;
  return defaultSlider(typeof v === 'number' ? v : 0);
}

const label = (wb: Workbook, sheetId: string, key: string) => {
  const sheet = wb.sheets.find((s) => s.id === sheetId);
  // The text to its left names it, as in a table of data.
  const m = /^([A-Z]+)(\d+)$/.exec(key);
  if (!sheet || !m) return '';
  const left = Object.entries(sheet.cells).filter(([k, c]) => k.endsWith(m[2]) && /^[A-Z]+\d+$/.test(k) && k.replace(/\d+$/, '') < m[1] && isNaN(Number(c.raw)) && c.raw && !c.raw.startsWith('='));
  return left.sort((a, b) => b[0].length - a[0].length || b[0].localeCompare(a[0]))[0]?.[1].raw ?? '';
};

export function SlidersCard({ wb, sheet, activeKey, edit, sliders }: { wb: Workbook; sheet: Sheet; activeKey: string; edit(e: Edit): void; sliders: Sliders }) {
  const list = allSliders(wb);
  const [openId, setOpenId] = useState<string | null>(null);
  const activeSlider = sheet.cells[activeKey]?.slider;
  const set = (sheetId: string, key: string, spec: SliderSpec | null) => {
    const why = spec ? checkSlider(spec) : null;
    if (why) return notify(why);
    edit({ type: 'slider', sheetId, key, spec });
  };
  return (
    <Card title="Deslizadores">
      <p>
        Un deslizador mueve el número de una celda entre un mínimo y un máximo, a mano o reproduciéndolo, y todo lo que lo lee se recalcula:
        por ejemplo, el borde de la placa con calor. Mientras corre no se guarda cada paso; al pausar, el valor queda.
      </p>
      {activeSlider ? (
        <button type="button" className="pill" style={{ alignSelf: 'flex-start' }} onClick={() => set(sheet.id, activeKey, null)}>
          Quitar el deslizador de {activeKey}
        </button>
      ) : (
        <button
          type="button"
          className="pill"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => {
            const s = sliderFor(sheet, activeKey);
            if (typeof s === 'string') return notify(s);
            set(sheet.id, activeKey, s);
            setOpenId(`${sheet.id}!${activeKey}`);
          }}
        >
          Convertir {activeKey} en deslizador
        </button>
      )}
      {list.length > 1 && (
        <div className="row">
          <button type="button" className="pill" onClick={sliders.playAll}>▶ Reproducir todos</button>
          <button type="button" className="pill" onClick={sliders.pauseAll}>❚❚ Pausar todos</button>
        </div>
      )}
      <div className="slider-list">
        {list.map(({ id, sheetId, key, spec }) => {
          const playing = sliders.playingIds.includes(id);
          const value = sliders.valueOf(id);
          const where = sheetId === sheet.id ? key : `${wb.sheets.find((s) => s.id === sheetId)?.name}!${key}`;
          const name = label(wb, sheetId, key);
          return (
            <div key={id} className="slider-item">
              <div className="slider-head">
                <button type="button" className="slider-play-btn" aria-label={playing ? `Pausar ${where}` : `Reproducir ${where}`} onClick={() => sliders.toggle(id)}>
                  {playing ? '❚❚' : '▶'}
                </button>
                <b>{where}</b>
                <span className="muted">{name}</span>
                <span className="slider-value">{String(value).replace('.', ',')}</span>
                <button type="button" className="icon-btn" aria-label={`Propiedades de ${where}`} aria-expanded={openId === id} onClick={() => setOpenId(openId === id ? null : id)}>
                  ⚙
                </button>
              </div>
              <input
                type="range"
                aria-label={`Valor de ${where}`}
                min={spec.min}
                max={spec.max}
                step={spec.step || 'any'}
                value={value}
                onChange={(e) => sliders.scrub(id, Number(e.target.value), false)}
                onPointerUp={(e) => sliders.scrub(id, Number((e.target as HTMLInputElement).value), true)}
                onKeyUp={(e) => sliders.scrub(id, Number((e.target as HTMLInputElement).value), true)}
              />
              {openId === id && <SliderProps spec={spec} onSave={(next) => set(sheetId, key, next)} onRemove={() => set(sheetId, key, null)} />}
            </div>
          );
        })}
      </div>
      {!list.length && <p className="muted">Este libro no tiene deslizadores. Elegí una celda con un número y convertila.</p>}
    </Card>
  );
}

function SliderProps({ spec, onSave, onRemove }: { spec: SliderSpec; onSave(s: SliderSpec): void; onRemove(): void }) {
  const num = (v: string) => Number(v.replace(',', '.'));
  const field = (labelText: string, k: 'min' | 'max' | 'step' | 'seconds') => (
    <label>
      {labelText}
      <input
        className="field"
        defaultValue={String(spec[k]).replace('.', ',')}
        aria-label={labelText}
        onBlur={(e) => num(e.target.value) !== spec[k] && onSave({ ...spec, [k]: num(e.target.value) })}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
  return (
    <div className="slider-props">
      {field('Mínimo', 'min')}
      {field('Máximo', 'max')}
      {field('Paso (0 = continuo)', 'step')}
      {field('Segundos por pasada', 'seconds')}
      <label className="slider-mode">
        Modo
        <select className="field" aria-label="Modo" value={spec.mode} onChange={(e) => onSave({ ...spec, mode: e.target.value as SliderSpec['mode'] })}>
          {SLIDER_MODES.map((m) => (
            <option key={m.id} value={m.id} title={m.hint}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <label className="ex-check slider-wait">
        <input type="checkbox" checked={!!spec.wait} onChange={(e) => onSave({ ...spec, wait: e.target.checked })} />
        Esperar a que el cálculo iterativo converja en cada paso
      </label>
      <button type="button" className="pill danger" onClick={onRemove}>
        Quitar el deslizador
      </button>
    </div>
  );
}
