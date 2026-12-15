import { cloneElement, useRef, type ReactElement, type ReactNode } from 'react';
import { rectKeys, type Rect } from '../model/address';
import type { Align, BorderStyle, CellFormat, NumFmt, Sheet, Tint } from '../model/types';
import type { BorderKind } from '../model/cellFormats';
import { useState } from 'react';
import type { Edit } from '../state/workbook';
import { FontSelect } from './Panels';
import { useToolOverflow } from './useToolOverflow';

// The formatting bar above the sheet, like Google Sheets. It can be hidden (its × button, or
// Vista → Barra de herramientas) to go back to the panel-only layout.

interface Props {
  sheet: Sheet;
  rect: Rect;
  edit(e: Edit): void;
  undo(): void;
  redo(): void;
  onHide(): void;
  /** Format painter: armed after a click, it copies the formats onto the next cells chosen. */
  painting: boolean;
  onPaint(): void;
  onAutoSum(): void;
  /** Análisis de contexto (Alt+C). */
  contextOn: boolean;
  onContext(): void;
  /** The active cell as a slider (or, when it is one already, its card in Explorar). */
  sliderOn: boolean;
  onSlider(): void;
  /** Tamaño de las celdas: square cells, presets or one's own. */
  onCellSize(): void;
}

// Each kind of border with a small picture of what it draws (a 3×3 block of cells).
const BORDERS: { kind: BorderKind; label: string; d: string }[] = [
  { kind: 'all', label: 'Todos los bordes', d: 'M2 2h12v12H2zM2 8h12M8 2v12' },
  { kind: 'outer', label: 'Bordes exteriores', d: 'M2 2h12v12H2z' },
  { kind: 'inner', label: 'Bordes interiores', d: 'M2 8h12M8 2v12' },
  { kind: 'top', label: 'Borde superior', d: 'M2 2h12' },
  { kind: 'bottom', label: 'Borde inferior', d: 'M2 14h12' },
  { kind: 'left', label: 'Borde izquierdo', d: 'M2 2v12' },
  { kind: 'right', label: 'Borde derecho', d: 'M14 2v12' },
  { kind: 'none', label: 'Sin bordes', d: 'M3 3l10 10' },
];
const LINES: { id: BorderStyle; label: string }[] = [
  { id: 'thin', label: 'Fina' },
  { id: 'medium', label: 'Media' },
  { id: 'thick', label: 'Gruesa' },
  { id: 'double', label: 'Doble' },
  { id: 'dashed', label: 'Discontinua' },
  { id: 'dotted', label: 'Punteada' },
];

const TINTS: { id: Tint; label: string }[] = [
  { id: 'none', label: 'Sin color' },
  { id: 'blue', label: 'Azul' },
  { id: 'green', label: 'Verde' },
  { id: 'teal', label: 'Turquesa' },
  { id: 'orange', label: 'Naranja' },
  { id: 'yellow', label: 'Amarillo' },
  { id: 'red', label: 'Rojo' },
  { id: 'purple', label: 'Violeta' },
];

const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36];

function Tool({ label, pressed, onClick, children, disabled }: { label: string; pressed?: boolean; onClick(): void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className="tool" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export function Toolbar({ sheet, rect, edit, undo, redo, onHide, painting, onPaint, onAutoSum, contextOn, onContext, sliderOn, onSlider, onCellSize }: Props) {
  const [line, setLine] = useState<BorderStyle>('thin');
  const [lineColor, setLineColor] = useState('');
  const first: CellFormat = sheet.cells[rectKeys(rect).next().value as string]?.fmt ?? {};
  const apply = (patch: CellFormat) => edit({ type: 'format', sheetId: sheet.id, rect, patch });
  const align = (a: Align) => apply({ align: first.align === a ? undefined : a });
  const single = rect.r0 === rect.r1 && rect.c0 === rect.c1;
  const numFmt = first.numFmtCode ? 'code' : (first.numFmt ?? 'general');
  const bar = useRef<HTMLDivElement>(null);
  const groups: ReactElement[] = [
      <div className="tool-group" key="g0">
        <Tool label="Deshacer (Ctrl+Z)" onClick={undo}>
          <Icon d="M5 4 2 7l3 3M2 7h7.5a4 4 0 0 1 0 8H7" />
        </Tool>
        <Tool label="Rehacer (Ctrl+Y)" onClick={redo}>
          <Icon d="m11 4 3 3-3 3M14 7H6.5a4 4 0 0 0 0 8H9" />
        </Tool>
        <Tool label={painting ? 'Copiar formato: elegí las celdas (Esc cancela)' : 'Copiar formato (brocha)'} pressed={painting} onClick={onPaint}>
          <Icon d="M3 2h8v4H3zM11 4h2v4H7.5v2M6.5 10h2v4h-2z" />
        </Tool>
        <Tool label="Borrar formato" onClick={() => edit({ type: 'clearFormat', sheetId: sheet.id, rect })}>
          <Icon d="M3 3h9M7.5 3 5.5 13M10 9l4 4M14 9l-4 4" />
        </Tool>
      </div>,
      <div className="tool-group" key="g1">
        <span className="tool-font">
          <FontSelect id="tb-font" value={first.fontFamily ?? ''} emptyLabel="Fuente del libro" onChange={(v) => apply({ fontFamily: v || undefined })} />
        </span>
        <select
          className="field tool-size"
          aria-label="Tamaño de letra"
          value={first.fontSize ?? ''}
          onChange={(e) => apply({ fontSize: e.target.value ? Number(e.target.value) : undefined })}
        >
          <option value="">Tam.</option>
          {SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>,
      <div className="tool-group" key="g2">
        <Tool label="Negrita (Ctrl+B)" pressed={!!first.bold} onClick={() => apply({ bold: !first.bold })}>
          <b>N</b>
        </Tool>
        <Tool label="Cursiva" pressed={!!first.italic} onClick={() => apply({ italic: !first.italic })}>
          <i>K</i>
        </Tool>
        <Tool label="Subrayado" pressed={!!first.underline} onClick={() => apply({ underline: !first.underline })}>
          <u>S</u>
        </Tool>
        <Tool label="Tachado" pressed={!!first.strike} onClick={() => apply({ strike: !first.strike })}>
          <s>T</s>
        </Tool>
      </div>,
      <div className="tool-group" key="g3">
        <Tool label="Alinear a la izquierda" pressed={first.align === 'left'} onClick={() => align('left')}>
          <Icon d="M2 3h12M2 6.5h8M2 10h12M2 13.5h8" />
        </Tool>
        <Tool label="Centrar" pressed={first.align === 'center'} onClick={() => align('center')}>
          <Icon d="M2 3h12M4 6.5h8M2 10h12M4 13.5h8" />
        </Tool>
        <Tool label="Alinear a la derecha" pressed={first.align === 'right'} onClick={() => align('right')}>
          <Icon d="M2 3h12M6 6.5h8M2 10h12M6 13.5h8" />
        </Tool>
        <Tool label="Ajustar texto" pressed={!!first.wrap} onClick={() => apply({ wrap: !first.wrap })}>
          <Icon d="M2 3h12M2 7h9a2.5 2.5 0 0 1 0 5H8m1.5-2L8 12l1.5 2M2 12h3" />
        </Tool>
        <details className="tool-colors tool-borders">
          <summary aria-label="Bordes" title="Bordes">
            <Icon d="M2 2h12v12H2zM2 8h12M8 2v12" />
          </summary>
          <div className="tool-pop border-pop">
            <div className="border-kinds">
              {BORDERS.map((b) => (
                <button
                  key={b.kind}
                  type="button"
                  className="tool"
                  aria-label={b.label}
                  title={b.label}
                  onClick={(e) => {
                    edit({ type: 'borders', sheetId: sheet.id, rect, kind: b.kind, side: { style: line, ...(lineColor ? { color: lineColor } : {}) } });
                    (e.currentTarget.closest('details') as HTMLDetailsElement).open = false;
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
                    <path d="M2 2h12v12H2zM2 8h12M8 2v12" strokeWidth="1" strokeDasharray="1 2" opacity="0.5" />
                    <path d={b.d} strokeWidth="2" />
                  </svg>
                </button>
              ))}
            </div>
            <label className="border-opt">
              Línea{' '}
              <select className="field" aria-label="Tipo de línea" value={line} onChange={(e) => setLine(e.target.value as BorderStyle)}>
                {LINES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="border-opt">
              <input type="checkbox" checked={!lineColor} onChange={(e) => setLineColor(e.target.checked ? '' : '#4a90e2')} /> Color automático
            </label>
            {lineColor && <input type="color" aria-label="Color del borde" value={lineColor} onChange={(e) => setLineColor(e.target.value)} />}
          </div>
        </details>
        <Tool label="Combinar celdas" disabled={single} onClick={() => edit({ type: 'merge', sheetId: sheet.id, rect })}>
          <Icon d="M2 3v10M14 3v10M5 8h6M9 6l2 2-2 2M7 6 5 8l2 2" />
        </Tool>
      </div>,
      <div className="tool-group" key="g4">
        <select
          className="field tool-num"
          aria-label="Formato de número"
          value={numFmt}
          onChange={(e) => apply({ numFmt: e.target.value as NumFmt, numFmtCode: undefined })}
        >
          {numFmt === 'code' && <option value="code">Del archivo</option>}
          <option value="general">General</option>
          <option value="number2">0,00</option>
          <option value="currency">$ Moneda</option>
          <option value="percent">% Porcentaje</option>
          <option value="fraction">½ Fracción</option>
          <option value="exact">π Exacto</option>
        </select>
        <Tool label="Autosuma (Alt+=)" onClick={onAutoSum}>
          <b aria-hidden="true">Σ</b>
        </Tool>
        <Tool label={contextOn ? 'Análisis de contexto: activo (Esc lo cierra)' : 'Análisis de contexto: la fila y la columna en un mapa de calor (Alt+C)'} pressed={contextOn} onClick={onContext}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="6" y="1" width="4" height="14" rx="1" fill="#d7191c" opacity="0.85" />
            <rect x="1" y="6" width="14" height="4" rx="1" fill="#2c7bb6" opacity="0.85" />
            <rect x="6" y="6" width="4" height="4" fill="#ffffbf" />
          </svg>
        </Tool>
        <details className="tool-colors">
          <summary aria-label="Color de celda" title="Color de celda">
            <span className="swatch-dot" style={{ background: first.fill ?? (first.tint && first.tint !== 'none' ? `var(--tint-${first.tint})` : 'var(--tile)') }} />
          </summary>
          <div className="tool-pop">
            {TINTS.map((t) => (
              <button
                key={t.id}
                type="button"
                className="swatch"
                aria-label={t.label}
                title={t.label}
                style={{ background: t.id === 'none' ? 'var(--tile)' : `var(--tint-${t.id})` }}
                onClick={(e) => {
                  apply({ tint: t.id, fill: undefined });
                  (e.currentTarget.closest('details') as HTMLDetailsElement).open = false;
                }}
              />
            ))}
          </div>
        </details>
      </div>,
      <div className="tool-group" key="g5">
        <Tool label={sliderOn ? 'Deslizador de esta celda (Explorar → Deslizadores)' : 'Convertir en deslizador: mueve el número entre un mínimo y un máximo'} pressed={sliderOn} onClick={onSlider}>
          <Icon d="M2 8h12M5.5 5.5v5" />
        </Tool>
        <Tool label="Tamaño de las celdas (cuadradas, rectangulares o personalizado)" onClick={onCellSize}>
          <Icon d="M2.5 2.5h11v11h-11zM2.5 8h11M8 2.5v11" />
        </Tool>
      </div>,
  ];
  const shown = useToolOverflow(bar, groups.length);

  return (
    <div
      ref={bar}
      className="toolbar"
      role="toolbar"
      aria-label="Formato"
      // A click on a button keeps the keyboard on the sheet, as in Excel: after Negrita the arrows
      // still move and typing still writes. Lists and fields take the focus as usual.
      onMouseDown={(e) => {
        const button = (e.target as HTMLElement).closest('button');
        if (button && document.activeElement?.classList.contains('grid-scroll')) e.preventDefault();
      }}
    >
      {groups.slice(0, shown).map((g, i) => cloneElement(g, { 'data-tool-group': i }))}
      {shown < groups.length && <MoreTools>{groups.slice(shown)}</MoreTools>}
      <button type="button" className="tool tool-hide" aria-label="Ocultar la barra de herramientas" title="Ocultar la barra (se vuelve a activar en Vista)" onClick={onHide}>
        <Icon d="m4 4 8 8M12 4l-8 8" />
      </button>
    </div>
  );
}

/** «⋯» at the bar's right: the groups of tools that don't fit on the bar, in a box under it. */
function MoreTools({ children }: { children: ReactNode }) {
  return (
    <details
      className="tool-colors tool-more"
      onToggle={(e) => {
        const d = e.currentTarget;
        if (!d.open) return;
        const away = (ev: PointerEvent) => {
          if (d.contains(ev.target as Node)) return;
          d.open = false;
          d.ownerDocument.removeEventListener('pointerdown', away, true);
        };
        d.ownerDocument.addEventListener('pointerdown', away, true);
      }}
    >
      <summary aria-label="Más herramientas" title="Más herramientas (las que no entran en la barra)">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="3.5" cy="8" r="1.4" fill="currentColor" />
          <circle cx="8" cy="8" r="1.4" fill="currentColor" />
          <circle cx="12.5" cy="8" r="1.4" fill="currentColor" />
        </svg>
      </summary>
      <div className="tool-pop tool-more-pop" role="group" aria-label="Más herramientas">
        {children}
      </div>
    </details>
  );
}
