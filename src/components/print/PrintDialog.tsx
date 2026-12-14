import { useEffect, useMemo, useRef, useState } from 'react';
import { rectLabel, type Rect } from '../../model/address';
import type { Sheet, Value, Workbook } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { joinParts, PRESETS, splitParts } from '../../print/headerFooter';
import { paginate } from '../../print/pages';
import { PAPER_CSS, renderPages } from '../../print/render';
import { MARGIN_PRESETS, PAPERS, readSetup, setupPatch, type HeaderFooter, type PageSetup, type Setup } from '../../print/setup';
import { Toggle } from '../ui';
import { sendToPrinter } from './sendToPrinter';

// Archivo → Imprimir (Ctrl+P): the pages as they will come out, with the settings beside them, as
// in Excel's print screen. The settings are saved in the sheet (and travel to Excel); "Imprimir o
// guardar PDF" opens the browser's print window, where the PDF is one of the printers.

type What = 'sheet' | 'selection' | 'book';
type Fit = 'none' | 'page' | 'cols' | 'rows' | 'custom';
const FITS: { id: Fit; label: string }[] = [
  { id: 'none', label: 'Tamaño real' },
  { id: 'page', label: 'Ajustar la hoja en una página' },
  { id: 'cols', label: 'Ajustar todas las columnas en una página' },
  { id: 'rows', label: 'Ajustar todas las filas en una página' },
  { id: 'custom', label: 'Escala personalizada' },
];
const PREVIEW_MAX = 30;

function fitOf(s: Setup): Fit {
  if (!s.fit) return s.scale === 100 ? 'none' : 'custom';
  if (s.fit.w === 1 && s.fit.h === 1) return 'page';
  if (s.fit.w === 1 && s.fit.h === 0) return 'cols';
  if (s.fit.w === 0 && s.fit.h === 1) return 'rows';
  return 'page';
}

function fitPatch(f: Fit, scale: number): Partial<PageSetup> {
  switch (f) {
    case 'none': return { fitToPage: undefined, fitToWidth: undefined, fitToHeight: undefined, scale: 100 };
    case 'custom': return { fitToPage: undefined, fitToWidth: undefined, fitToHeight: undefined, scale };
    case 'page': return { fitToPage: true, fitToWidth: 1, fitToHeight: 1 };
    case 'cols': return { fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    case 'rows': return { fitToPage: true, fitToWidth: 0, fitToHeight: 1 };
  }
}

/** One part of the header or footer, chosen from Excel's presets (a code from a file stays as an option). */
function BandSelect({ label, code, set }: { label: string; code: string; set(code: string): void }) {
  const parts = splitParts(code);
  const known = PRESETS.some((p) => p.code === parts.center) && !parts.left && !parts.right;
  return (
    <label className="pp-field">
      {label}
      <select className="field" aria-label={label} value={known ? parts.center : 'own'} onChange={(e) => e.target.value !== 'own' && set(e.target.value ? joinParts({ left: '', center: e.target.value, right: '' }) : '')}>
        {PRESETS.map((p) => (
          <option key={p.code} value={p.code}>
            {p.label}
          </option>
        ))}
        {!known && <option value="own">El del archivo: {[parts.left, parts.center, parts.right].filter(Boolean).join(' · ')}</option>}
      </select>
    </label>
  );
}

export function PrintDialog({ wb, sheet, values, rect, edit, onClose }: { wb: Workbook; sheet: Sheet; values: Record<string, Record<string, Value>>; rect: Rect; edit(e: Edit): void; onClose(): void }) {
  const [what, setWhat] = useState<What>('sheet');
  const [customScale, setCustomScale] = useState(() => String(readSetup(sheet.layout).scale));
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  // The thumbnails are the pages scaled to the width of the preview column.
  const preview = useRef<HTMLDivElement>(null);
  const [thumbW, setThumbW] = useState(420);
  useEffect(() => {
    const el = preview.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setThumbW(Math.max(160, Math.min(620, el.clientWidth - 28))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const setup = readSetup(sheet.layout);
  const selection = rectLabel(rect);
  const save = (change: Partial<PageSetup>, hf?: Partial<HeaderFooter>) => edit({ type: 'layout', sheetId: sheet.id, patch: setupPatch(sheet.layout, change, hf) });

  // The pages of each sheet printed, with its own setup.
  const pages = useMemo(() => {
    const sheets = what === 'book' ? wb.sheets : [sheet];
    return sheets.flatMap((s) => {
      const base = readSetup(s.layout);
      const st = what === 'selection' ? { ...base, area: selection } : base;
      const vals = values[s.id] ?? {};
      const pag = paginate(s, vals, st);
      return renderPages({ sheet: s, values: vals, setup: st, pag, book: wb.name }).map((html) => ({ html, setup: st, scale: pag.scale }));
    });
  }, [what, wb, sheet, values, selection]);
  const scaleNow = pages[0]?.scale ?? 1;
  const fit = fitOf(setup);
  const marginId = MARGIN_PRESETS.find((p) => JSON.stringify(p.m) === JSON.stringify(setup.margins))?.id ?? 'own';

  const print = () => {
    if (!pages.length) return;
    sendToPrinter(pages.map((p) => p.html), pages[0].setup, what === 'book' ? wb.name : `${wb.name} - ${sheet.name}`);
  };

  return (
    <div className="welcome-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="welcome pp-dialog" role="dialog" aria-modal="true" aria-label="Imprimir">
        <style>{PAPER_CSS}</style>
        <div className="pp-settings">
          <h2>Imprimir</h2>
          <div className="pp-actions">
            <button ref={first} type="button" className="btn-primary" disabled={!pages.length} onClick={print}>
              Imprimir o guardar PDF
            </button>
            <button type="button" className="pill" onClick={onClose}>
              Cerrar
            </button>
          </div>
          <p className="pp-count" role="status">
            {pages.length ? `${pages.length} ${pages.length === 1 ? 'página' : 'páginas'}` : 'No hay nada para imprimir en esta hoja.'}
            {scaleNow < 1 && pages.length ? ` · al ${Math.round(scaleNow * 100)} %` : ''}
          </p>
          <label className="pp-field">
            Qué
            <select className="field" aria-label="Qué imprimir" value={what} onChange={(e) => setWhat(e.target.value as What)}>
              <option value="sheet">Esta hoja{setup.area ? ` (área ${setup.area})` : ''}</option>
              <option value="selection">La selección ({selection})</option>
              <option value="book">Todo el libro ({wb.sheets.length} hojas)</option>
            </select>
          </label>
          <label className="pp-field">
            Papel
            <select className="field" aria-label="Papel" value={setup.paper.code} onChange={(e) => save({ paperSize: Number(e.target.value) })}>
              {PAPERS.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="pp-pills" role="group" aria-label="Orientación">
            <button type="button" className="pill" aria-pressed={!setup.landscape} onClick={() => save({ orientation: 'portrait' })}>
              Vertical
            </button>
            <button type="button" className="pill" aria-pressed={setup.landscape} onClick={() => save({ orientation: 'landscape' })}>
              Horizontal
            </button>
          </div>
          <label className="pp-field">
            Márgenes
            <select className="field" aria-label="Márgenes" value={marginId} onChange={(e) => { const p = MARGIN_PRESETS.find((x) => x.id === e.target.value); if (p) save({ margins: p.m }); }}>
              {MARGIN_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              {marginId === 'own' && <option value="own">Los del archivo</option>}
            </select>
          </label>
          <label className="pp-field">
            Escala
            <select className="field" aria-label="Escala" value={fit} onChange={(e) => save(fitPatch(e.target.value as Fit, Number(customScale) || 100))}>
              {FITS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          {fit === 'custom' && (
            <label className="pp-field pp-inline">
              <input
                className="field"
                aria-label="Escala en por ciento"
                inputMode="numeric"
                value={customScale}
                onChange={(e) => setCustomScale(e.target.value)}
                onBlur={() => { const n = Math.min(400, Math.max(10, Number(customScale) || 100)); setCustomScale(String(n)); save({ scale: n }); }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
              %
            </label>
          )}
          <label className="pp-field">
            Área de impresión
            <span className="pp-inline">
              <input
                className="field"
                aria-label="Área de impresión"
                placeholder="todo lo que tiene datos"
                defaultValue={setup.area}
                key={setup.area}
                onBlur={(e) => e.target.value.trim() !== setup.area && save({ printArea: e.target.value.trim().toUpperCase() || undefined })}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
              <button type="button" className="pill" title={`Usar ${selection}`} onClick={() => save({ printArea: selection })}>
                Selección
              </button>
            </span>
          </label>
          <label className="pp-field">
            Filas que se repiten arriba
            <input
              className="field"
              aria-label="Filas que se repiten arriba"
              placeholder="por ejemplo 1:2"
              defaultValue={setup.titleRows}
              key={setup.titleRows}
              onBlur={(e) => e.target.value.trim() !== setup.titleRows && save({ printTitlesRow: e.target.value.trim() || undefined })}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          </label>
          <BandSelect label="Encabezado" code={setup.header} set={(code) => save({}, { oddHeader: code })} />
          <BandSelect label="Pie de página" code={setup.footer} set={(code) => save({}, { oddFooter: code })} />
          <Toggle on={setup.gridLines} onChange={(v) => save({ showGridLines: v })}>
            Líneas de la cuadrícula
          </Toggle>
          <Toggle on={setup.headings} onChange={(v) => save({ showRowColHeaders: v })}>
            Números de fila y letras de columna
          </Toggle>
          <Toggle on={setup.centerH} onChange={(v) => save({ horizontalCentered: v })}>
            Centrar en la página
          </Toggle>
          <p className="hint">Para un PDF, elegí «Guardar como PDF» como impresora. Estos ajustes se guardan en la hoja y viajan al .xlsx.</p>
        </div>
        <div ref={preview} className="pp-preview" aria-label="Vista previa">
          {pages.slice(0, PREVIEW_MAX).map((p, i) => {
            const w = (p.setup.landscape ? p.setup.paper.h : p.setup.paper.w) * 96;
            const h = (p.setup.landscape ? p.setup.paper.w : p.setup.paper.h) * 96;
            const k = thumbW / w;
            return (
              <div key={i} className="pp-thumb" aria-label={`Página ${i + 1}`} style={{ width: thumbW, height: h * k }}>
                <div className="pp-fit" style={{ transform: `scale(${k})` }} dangerouslySetInnerHTML={{ __html: p.html }} />
                <span className="pp-num">{i + 1}</span>
              </div>
            );
          })}
          {pages.length > PREVIEW_MAX && <p className="hint">Y {pages.length - PREVIEW_MAX} páginas más.</p>}
          {!pages.length && <p className="hint">Escribí algo en la hoja, o elegí un área de impresión.</p>}
        </div>
      </div>
    </div>
  );
}
