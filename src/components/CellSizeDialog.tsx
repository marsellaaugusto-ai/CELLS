import { useEffect, useRef, useState } from 'react';
import { rectLabel, type Rect } from '../model/address';
import { CELL_MAX, CELL_MIN, clampSize, RECT_PRESETS, SQUARE_PRESETS, sizeOf, sizePatch, sizeScope, type SizePreset } from '../model/cellSize';
import type { Sheet } from '../model/types';
import type { Edit } from '../state/workbook';

// Right click → Tamaño de las celdas: square cells (a grid for a simulation) or the usual
// rectangles, from a list or with a width and height of one's own. Nothing changes until Aplicar.

interface Props {
  sheet: Sheet;
  rect: Rect;
  /** The size of a column and a row never changed (the row's depends on Vista → compact). */
  base: { w: number; h: number };
  edit(e: Edit): void;
  onClose(): void;
}

/** A few cells drawn at the chosen size (scaled down to fit), so the shape is seen before applying. */
function Preview({ w, h }: { w: number; h: number }) {
  const cols = 4, rows = 3, gap = 2;
  const k = Math.min(1, 220 / (cols * w + (cols - 1) * gap), 110 / (rows * h + (rows - 1) * gap));
  const cw = w * k, ch = h * k;
  const W = cols * cw + (cols - 1) * gap, H = rows * ch + (rows - 1) * gap;
  return (
    <svg className="cs-preview" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Así quedan: ${w} × ${h} px`}>
      {Array.from({ length: rows * cols }, (_, i) => (
        <rect key={i} x={(i % cols) * (cw + gap)} y={Math.floor(i / cols) * (ch + gap)} width={cw} height={ch} rx={Math.min(3, cw / 4)} />
      ))}
    </svg>
  );
}

export function CellSizeDialog({ sheet, rect, base, edit, onClose }: Props) {
  const now = sizeOf(sheet, rect, base);
  const [w, setW] = useState(now.w);
  const [h, setH] = useState(now.h);
  const [square, setSquare] = useState(now.w === now.h);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);

  const pick = (p: SizePreset) => {
    setW(p.w);
    setH(p.h);
    setSquare(p.w === p.h);
  };
  const apply = (cw: number | null, ch: number | null) => {
    edit({ type: 'layout', sheetId: sheet.id, patch: sizePatch(sheet, rect, cw, ch) });
    onClose();
  };
  const field = (label: string, value: number, set: (v: number) => void) => (
    <label className="cs-field">
      {label}
      <input
        type="number"
        className="field"
        min={CELL_MIN}
        max={CELL_MAX}
        value={value}
        onChange={(e) => {
          const v = Number(e.target.value);
          set(v);
          if (square) {
            setW(v);
            setH(v);
          }
        }}
        onBlur={(e) => set(clampSize(Number(e.target.value)))}
      />
      <span>px</span>
    </label>
  );
  const chosen = (p: SizePreset) => p.w === w && p.h === h;
  const cw = clampSize(w), ch = clampSize(h);

  return (
    <div className="welcome-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div
        className="welcome cell-size"
        role="dialog"
        aria-modal="true"
        aria-label="Tamaño de las celdas"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) apply(cw, ch);
        }}
      >
        <h2>Tamaño de las celdas · {rectLabel(rect)}</h2>
        <p className="cs-note">Cambia {sizeScope(rect)}. Medidas en píxeles, con el zoom al 100 %.</p>

        <div className="cs-body">
          <div className="cs-options">
            <h3>Cuadradas</h3>
            <div className="cs-chips" role="group" aria-label="Celdas cuadradas">
              {SQUARE_PRESETS.map((p, i) => (
                <button key={p.label} ref={i === 0 ? first : undefined} type="button" className="cs-chip" aria-pressed={chosen(p)} title={`${p.w} × ${p.h} px`} onClick={() => pick(p)}>
                  <i aria-hidden="true" style={{ width: Math.max(6, p.w / 3), height: Math.max(6, p.h / 3) }} />
                  {p.label}
                </button>
              ))}
            </div>
            <h3>Rectangulares</h3>
            <div className="cs-chips" role="group" aria-label="Celdas rectangulares">
              {RECT_PRESETS.map((p) => (
                <button key={p.label} type="button" className="cs-chip" aria-pressed={chosen(p)} onClick={() => pick(p)}>
                  {p.label} <small>{p.w} × {p.h}</small>
                </button>
              ))}
            </div>
            <h3>Personalizado</h3>
            <div className="cs-custom">
              {field('Ancho', w, setW)}
              <span aria-hidden="true">×</span>
              {field('Alto', h, setH)}
            </div>
            <label className="cs-lock">
              <input
                type="checkbox"
                checked={square}
                onChange={(e) => {
                  setSquare(e.target.checked);
                  if (e.target.checked) setH(w);
                }}
              />
              Cuadradas: el alto sigue al ancho
            </label>
          </div>
          <div className="cs-look">
            <Preview w={cw} h={ch} />
            <span>
              {cw} × {ch} px{cw === ch ? ' · cuadradas' : ''}
            </span>
          </div>
        </div>

        <div className="cs-actions">
          <button type="button" className="pill" onClick={() => apply(null, null)} title="El ancho y el alto de siempre (los que nunca se cambiaron)">
            Volver al tamaño normal
          </button>
          <span className="cs-spacer" />
          <button type="button" className="pill" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" onClick={() => apply(cw, ch)}>
            Aplicar
          </button>
        </div>
      </div>
    </div>
  );
}
