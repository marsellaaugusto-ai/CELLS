import type { ReactNode } from 'react';
import { rectKeys, type Rect } from '../model/address';
import type { Align, CellFormat, NumFmt, Sheet, Tint } from '../model/types';
import type { Edit } from '../state/workbook';
import { FontSelect } from './Panels';

// The formatting bar above the sheet, like Google Sheets. It can be hidden (its × button, or
// Vista → Barra de herramientas) to go back to the panel-only layout.

interface Props {
  sheet: Sheet;
  rect: Rect;
  edit(e: Edit): void;
  undo(): void;
  redo(): void;
  onHide(): void;
}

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

export function Toolbar({ sheet, rect, edit, undo, redo, onHide }: Props) {
  const first: CellFormat = sheet.cells[rectKeys(rect).next().value as string]?.fmt ?? {};
  const apply = (patch: CellFormat) => edit({ type: 'format', sheetId: sheet.id, rect, patch });
  const align = (a: Align) => apply({ align: first.align === a ? undefined : a });
  const single = rect.r0 === rect.r1 && rect.c0 === rect.c1;
  const numFmt = first.numFmtCode ? 'code' : (first.numFmt ?? 'general');

  return (
    <div className="toolbar" role="toolbar" aria-label="Formato">
      <div className="tool-group">
        <Tool label="Deshacer (Ctrl+Z)" onClick={undo}>
          <Icon d="M5 4 2 7l3 3M2 7h7.5a4 4 0 0 1 0 8H7" />
        </Tool>
        <Tool label="Rehacer (Ctrl+Y)" onClick={redo}>
          <Icon d="m11 4 3 3-3 3M14 7H6.5a4 4 0 0 0 0 8H9" />
        </Tool>
      </div>
      <div className="tool-group">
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
      </div>
      <div className="tool-group">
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
      </div>
      <div className="tool-group">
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
        <Tool label="Combinar celdas" disabled={single} onClick={() => edit({ type: 'merge', sheetId: sheet.id, rect })}>
          <Icon d="M2 3v10M14 3v10M5 8h6M9 6l2 2-2 2M7 6 5 8l2 2" />
        </Tool>
      </div>
      <div className="tool-group">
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
        </select>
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
      </div>
      <button type="button" className="tool tool-hide" aria-label="Ocultar la barra de herramientas" title="Ocultar la barra (se vuelve a activar en Vista)" onClick={onHide}>
        <Icon d="m4 4 8 8M12 4l-8 8" />
      </button>
    </div>
  );
}
