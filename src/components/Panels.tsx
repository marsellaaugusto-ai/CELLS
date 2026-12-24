import { SparklinesCard } from './SparklinesCard';
import { CellSliderCard } from './SlidersCard';
import { ConstantPricesCard } from './ConstantPricesCard';
import { CleanDataCard } from './CleanDataCard';
import { StatsCard } from './stats/StatsCard';
import { FiltersCard } from './FiltersCard';
import { PivotCard } from './pivot/PivotCard';
import { ValidationCard } from './review/ValidationCard';
import { SemaphoreToggle } from './review/SemaphoreToggle';
import { TemplatesCard } from './TemplatesCard';
import { SourcesCard } from './SourcesCard';
import { LinksCard } from './LinksCard';
import { useEffect, useState, type ReactNode } from 'react';
import { FUNCTION_GROUPS } from '../engine/functionCatalog';
import { rectLabel, rectKeys, type Rect } from '../model/address';
import type { CellFormat, NumFmt, Sheet, Tint, Value, Workbook, WorkbookSummary } from '../model/types';
import { isError } from '../model/types';
import { parseCsv } from '../model/csv';
import type { Edit } from '../state/workbook';
import type { Peer } from '../collab/presence';
import type { CollabState } from '../App';
import type { ImportReport } from '../io/xlsx';
import type { Finding } from '../equations/audit';
import { blockVarId, cellVarId, colVarId, describeVarId, nameOf, texToPlain } from '../equations/names';
import { spillRect, spillTargets } from '../engine/spill';
import { supabaseUrl } from '../storage/cloud';
import { Card, PlayIcon, Toggle } from './ui';
import { ZonesCard } from './ZonesCard';
import { CHART_EDIT_CARD } from './dock/dockState';
import { afterRelease } from './afterRelease';
import type { Spacing } from './Grid';
import { FONTS, FONT_GROUPS, ensureFont } from '../model/fonts';
import { LINE_STYLES, DIAGRAM_COLORS, DEFAULT_LINES, type LineOptions } from '../equations/lines';
import type { CanvasSpec } from '../canvas/types';
import { CANVAS_PLACES, placeOf } from '../canvas/types';
import type { DockTab } from './dock/dockState';
import { View3DCard } from './view3d/View3DCard';
import { starterCanvas } from '../canvas/starter';
import { CHART_TYPES, guessChartType, parseRange, currentRegion, type ChartSpec } from '../model/charts';
import { DATA_BAR_COLORS, addDataBar, removeDataBars } from '../model/databars';
import { ConditionalCard } from './format/ConditionalCard';
import type { Evaluation } from '../engine/evaluate';
import { DEFAULT_ITERATION } from '../engine/iterate';
import { diagramDashes } from '../equations/lines';
import { DIAGRAM_CREDITS } from '../equations/credits';
import { allFormulas, finalFormulas, formulasIn, safeFileName } from '../equations/report';
import { exportMany, exportPicture } from '../equations/exportDiagrams';
import { download } from '../model/csv';
import type { UiScalePref } from '../uiScale';
import { HistoryCard } from './History';
import { UnitCard } from './UnitCard';
import { OUTLINE_STYLES, type OutlineStyle } from './ActiveOutline';
import { OutlinePreview } from './OutlinePreview';

export interface ShowOptions {
  colHeads: boolean;
  rowHeads: boolean;
  formulas: boolean;
  compact: boolean;
  spacing: Spacing;
  /** Font for cells that don't set one; '' keeps the file's own (or Cells' default). */
  cellFont: string;
  /** The formatting toolbar above the sheet. */
  toolbar: boolean;
  /** Brackets around matrices (named blocks and spilled results). */
  matrices: boolean;
  /** How the active cell's outline shows what it holds. */
  outline?: OutlineStyle;
  /** Exacto: results of formulas as fractions, π, √… where they have a simple exact form. */
  exact?: boolean;
  /** How tight the panels, buttons and menus are (Vista → Densidad); Compacta if not chosen. */
  density?: Density;
  /** The panels' sections: one open at a time (plus the pinned ones), or each on its own. */
  accordion?: boolean;
  /** Letter of numbers in cells: 'mono' (the default) or the cells' own font with even-width digits. */
  numFont?: NumFont;
  /** The app's own letter (menus, panels, buttons); '' keeps IBM Plex Sans. */
  uiFont?: string;
}

export type NumFont = 'mono' | 'text';
const NUM_FONTS: { id: NumFont; label: string; help: string }[] = [
  { id: 'mono', label: 'Monoespaciada', help: 'Los números en IBM Plex Mono: cada cifra ocupa lo mismo y las columnas se alinean.' },
  { id: 'text', label: 'Como el texto', help: 'Los números con la misma letra que el texto, con cifras de igual ancho para que sigan alineados.' },
];

export type Density = 'comoda' | 'compacta' | 'densa';
const DENSITIES: { id: Density; label: string; help: string }[] = [
  { id: 'comoda', label: 'Cómoda', help: 'Botones y textos más grandes, con más aire: para pantallas táctiles.' },
  { id: 'compacta', label: 'Compacta', help: 'Lo justo alrededor de cada botón y texto: entra más en la pantalla.' },
  { id: 'densa', label: 'Densa', help: 'Lo más chico que se lee bien, para pantallas chicas o mucha información a la vez.' },
];

export interface PanelProps {
  wb: Workbook;
  sheet: Sheet;
  values: Record<string, Value>;
  evaluation: Evaluation;
  rect: Rect;
  edit(e: Edit): void;
  show: ShowOptions;
  setShow(s: ShowOptions): void;
  themePref: 'dark' | 'light' | 'system';
  /** The theme shown now. */
  theme: 'dark' | 'light';
  setThemePref(t: 'dark' | 'light' | 'system'): void;
  /** The book's sliders, playing or not (see useSliders.ts). */
  sliders: ReturnType<typeof import('./useSliders').useSliders>;
  /** Exercise mode: the last check of the student's answers, and checking them. */
  exerciseResult: import('../model/exercise').CheckResult | null;
  checkExercise(): void;
  /** The group being edited, and opening or closing one. */
  openGroup: string | null;
  setOpenGroup(id: string | null): void;
  /** Selects a block of cells (a group). */
  selectRect(r: import('../model/address').Rect): void;
  /** The size of the whole app. */
  uiScale: UiScalePref;
  setUiScale(s: UiScalePref): void;
  /** Opens the right dock on a tab (and brings a chart, canvas or view into view). */
  showDock(tab: DockTab, focus?: string | null): void;
  recalc(): void;
  /** Ctrl+Alt+F9: forgets the last values and calculates from zero. */
  restartCalc(): void;
  /** Paso a paso: one sweep of the loops per recalculation (F9). */
  stepIter: boolean;
  setStepIter(on: boolean): void;
  /** Sweeps done since starting from zero. */
  sweeps: number;
  insertFunction(name: string): void;
  books: WorkbookSummary[];
  openBook(id: string): void;
  newBook(): void;
  /** Opens an example (Guía panel) as a new workbook. */
  openExample(wb: Workbook): void;
  deleteBook(id: string): void;
  exportCsv(): void;
  exportJson(): void;
  openFile(file: File): Promise<void>;
  exportXlsx(): Promise<void>;
  /** Opens the print screen (Ctrl+P). */
  openPrint(): void;
  report: ImportReport | null;
  clearReport(): void;
  busy: string | null;
  storeKind: 'local' | 'cloud' | 'shared';
  cloudConfigured: boolean;
  userEmail: string | null;
  signIn(email: string): Promise<string>;
  signOut(): void;
  /** Why the last email link didn't sign in, if it didn't. */
  authNotice?: string | null;
  activeKey: string;
  /** Programas: the program open in the editor. */
  programId: string | null;
  setProgramId(id: string | null): void;
  eqDepth: number;
  setEqDepth(n: number): void;
  eqLines: LineOptions;
  setEqLines(v: LineOptions): void;
  eqPlot: boolean;
  setEqPlot(v: boolean): void;
  chartId: string | null;
  setChartId(id: string | null): void;
  /** Shows a canvas where it is placed, opening it if it was closed. */
  showCanvas(spec: CanvasSpec): void;
  findings: Finding[] | null;
  runAudit(): void;
  /** The semáforo view of the sheet (see review/semaphore.ts). */
  semOn: boolean;
  setSemOn(on: boolean): void;
  lights?: ReadonlyMap<string, import('../review/semaphore').Lamp>;
  goTo(sheetId: string, key: string): void;
  /** Outlines some cells of a sheet (null clears them). */
  markCells(h: { sheetId: string; keys: string[] } | null): void;
  me: Peer;
  peers: Peer[];
  collab: CollabState;
  isOwner: boolean;
  members: string[];
  invite(email: string): Promise<void>;
  uninvite(email: string): Promise<void>;
  /** Values brought from outside by COTIZACION (Datos → Fuentes). */
  quotes: import('../quotes/useQuotes').QuotesState;
  /** Writes into the active cell. */
  putActive(raw: string): void;
  /** Values of other books brought by ENLACE (Datos → Libros enlazados). */
  links: import('../links/useLinks').LinksState;
  /** Another book of this store, as it was last saved. */
  loadBook(id: string): Promise<Workbook | null>;
}

export function ArchivoPanel(p: PanelProps) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [name, setName] = useState(p.wb.name);
  const [prevName, setPrevName] = useState(p.wb.name);
  if (p.wb.name !== prevName) {
    setPrevName(p.wb.name);
    setName(p.wb.name);
  }
  return (
    <>
      <Card title="Libro">
        <p>
          <label htmlFor="book-name">Nombre</label>
        </p>
        <input
          id="book-name"
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name !== p.wb.name && afterRelease(() => p.edit({ type: 'renameBook', name }))}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <button type="button" className="btn-primary" onClick={p.newBook}>
          + Libro nuevo
        </button>
      </Card>
      <TemplatesCard wb={p.wb} open={p.openExample} />
      <HistoryCard wb={p.wb} edit={p.edit} openCopy={p.openExample} evaluation={p.evaluation} goTo={p.goTo} mark={p.markCells} />
      <Card title={p.storeKind === 'cloud' ? 'Mis libros (en la nube)' : p.storeKind === 'shared' ? 'Libros de esta página' : 'Mis libros (en este navegador)'}>
        <div className="list">
          {p.books.map((b) => (
            <div key={b.id} className="list-item" aria-current={b.id === p.wb.id}>
              <button type="button" className="name" onClick={() => p.openBook(b.id)}>
                {b.name}
              </button>
              {confirming === b.id ? (
                <>
                  <button type="button" className="pill danger" onClick={() => { setConfirming(null); p.deleteBook(b.id); }}>
                    Borrar
                  </button>
                  <button type="button" className="pill" onClick={() => setConfirming(null)}>
                    No
                  </button>
                </>
              ) : (
                <button type="button" className="icon-btn" aria-label={`Borrar ${b.name}`} onClick={() => setConfirming(b.id)}>
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </Card>
      <Card title="Abrir y guardar">
        <label className="btn-primary" style={{ cursor: 'pointer' }}>
          Abrir archivo de Excel o CSV…
          <input
            type="file"
            accept=".xlsx,.xlsm,.csv,.tsv,text/csv"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void p.openFile(file);
            }}
          />
        </label>
        <div className="row">
          <button type="button" className="pill" onClick={() => void p.exportXlsx()}>
            Descargar .xlsx
          </button>
          <button type="button" className="pill" onClick={p.exportCsv}>
            Descargar CSV
          </button>
          <button type="button" className="pill" onClick={p.exportJson}>
            Descargar JSON
          </button>
          <button type="button" className="pill" onClick={p.openPrint}>
            Imprimir o PDF (Ctrl+P)
          </button>
        </div>
        {p.busy && <p>{p.busy}</p>}
        <p>
          Se abre como un libro nuevo. El .xlsx se abre en Excel, LibreOffice, Numbers y Google Sheets con sus fórmulas y
          formatos.
        </p>
      </Card>
      {p.report && <ReportCard report={p.report} onClose={p.clearReport} />}
      <Card title="Desde y hacia Google Sheets">
        <p>
          <b>Traer:</b> en Google Sheets, Archivo → Descargar → Microsoft Excel (.xlsx), y abrilo acá.
          <br />
          <b>Llevar:</b> descargá el .xlsx, subilo a Google Drive y abrilo con Hojas de cálculo de Google.
        </p>
      </Card>
      <Card title="Pegar un CSV en la hoja">
        <label className="pill" style={{ display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start' }}>
          Importar CSV en la selección…
          <input
            type="file"
            accept=".csv,text/csv,.tsv,text/plain"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              const rows = parseCsv(await file.text());
              p.edit({ type: 'paste', sheetId: p.sheet.id, r: p.rect.r0, c: p.rect.c0, rows });
            }}
          />
        </label>
      </Card>
    </>
  );
}

/** Iterative calculation: for formulas that depend on themselves (a plate with heat, a flow). */
function IterationCard(p: PanelProps) {
  const calc = { ...DEFAULT_ITERATION, ...p.wb.calc };
  const set = (patch: NonNullable<Workbook['calc']>) => p.edit({ type: 'setCalc', patch });
  const report = p.evaluation.iteration;
  return (
    <Card title="Cálculo iterativo">
      <Toggle on={calc.on} onChange={(on) => set({ on })}>
        Resolver fórmulas en bucle iterando
      </Toggle>
      <p>
        Cuando una celda depende de sí misma (por ejemplo, cada temperatura es el promedio de sus vecinas), Cells la
        recalcula una y otra vez hasta que los valores dejan de cambiar. Con esto apagado, muestra <span className="mono">#CIRC!</span>.
      </p>
      {calc.on && (
        <div className="iter-limits">
          <label>
            Iteraciones máximas
            <input className="field mono" type="number" min={1} max={100000} value={calc.maxIterations} onChange={(e) => set({ maxIterations: Math.max(1, Number(e.target.value) || 1) })} />
          </label>
          <label>
            Cambio máximo
            <input className="field mono" type="number" min={0} step="any" value={calc.maxChange} onChange={(e) => set({ maxChange: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
        </div>
      )}
      {calc.on && (
        <Toggle on={p.stepIter} onChange={p.setStepIter}>
          <span>
            Paso a paso: cada <kbd>F9</kbd> hace una sola pasada
          </span>
        </Toggle>
      )}
      {calc.on && p.stepIter && (
        <p className="hint">
          Para ver cómo avanza la solución: cada <kbd>F9</kbd> (o «Un paso más») recalcula los bucles una vez desde los valores actuales.
          {report ? ` Van ${p.sweeps} ${p.sweeps === 1 ? 'pasada' : 'pasadas'}.` : ''}{' '}
          <button type="button" className="pill" onClick={p.restartCalc} title="Ctrl+Alt+F9">
            Empezar de cero
          </button>
        </p>
      )}
      {report && (
        <p className={report.converged ? 'ok' : 'bad'}>
          {report.cells} celdas en bucle.{' '}
          {report.converged
            ? `Convergió: ningún valor cambia más de ${calc.maxChange} (el último recálculo hizo ${report.iterations} ${report.iterations === 1 ? 'pasada' : 'pasadas'}).`
            : `Todavía cambian (hasta ${report.change.toPrecision(2)}). ${p.stepIter ? 'F9 hace la pasada siguiente.' : '«Recalcular hoja» (F9) sigue iterando desde acá.'}`}
        </p>
      )}
    </Card>
  );
}

export function DatosPanel(p: PanelProps) {
  const errors = Object.values(p.values).filter(isError).length;
  const sortable = p.rect.r1 > p.rect.r0;
  return (
    <>
      <Card title="Calcular">
        <button type="button" className="btn-primary" onClick={p.recalc} title="F9">
          <PlayIcon />
          {p.stepIter && p.evaluation.iteration ? 'Un paso más' : 'Recalcular hoja'} <kbd>F9</kbd>
        </button>
        {errors === 0 ? (
          <p className="ok">Todas las fórmulas están al día.</p>
        ) : (
          <p className="bad">
            {errors} {errors === 1 ? 'celda tiene' : 'celdas tienen'} un error. Pasá el mouse encima para ver cuál.
          </p>
        )}
      </Card>
      <IterationCard {...p} />
      <SourcesCard wb={p.wb} asked={p.evaluation.quotes} quotes={p.quotes} activeKey={p.activeKey} edit={p.edit} put={p.putActive} goTo={p.goTo} />
      <LinksCard wb={p.wb} sheet={p.sheet} rect={p.rect} asked={p.evaluation.links} links={p.links} books={p.books} activeKey={p.activeKey} edit={p.edit} put={p.putActive} goTo={p.goTo} loadBook={p.loadBook} />
      <Card title="Ordenar" cell={rectLabel(p.rect)} join=" ">
        <div className="row">
          <button
            type="button"
            className="pill"
            disabled={!sortable}
            onClick={() => p.edit({ type: 'sortRows', sheetId: p.sheet.id, rect: p.rect, byCol: p.rect.c0, desc: false })}
          >
            A → Z
          </button>
          <button
            type="button"
            className="pill"
            disabled={!sortable}
            onClick={() => p.edit({ type: 'sortRows', sheetId: p.sheet.id, rect: p.rect, byCol: p.rect.c0, desc: true })}
          >
            Z → A
          </button>
        </div>
        <p>{sortable ? 'Ordena las filas seleccionadas por la primera columna.' : 'Seleccioná varias filas para ordenar.'}</p>
      </Card>
      <FiltersCard sheet={p.sheet} values={p.values} rect={p.rect} edit={p.edit} />
      <PivotCard wb={p.wb} sheet={p.sheet} values={p.evaluation.values} spills={p.evaluation.spills[p.sheet.id] ?? {}} rect={p.rect} activeKey={p.activeKey} edit={p.edit} goTo={p.goTo} />
      <ConstantPricesCard wb={p.wb} sheet={p.sheet} values={p.values} rect={p.rect} edit={p.edit} />
      <CellSliderCard sheet={p.sheet} activeKey={p.activeKey} edit={p.edit} sliders={p.sliders} />
      <ValidationCard key={`${p.sheet.id}!${rectLabel(p.rect)}`} sheet={p.sheet} values={p.values} rect={p.rect} edit={p.edit} />
      <CleanDataCard sheet={p.sheet} values={p.values} rect={p.rect} edit={p.edit} />
      <StatsCard sheet={p.sheet} values={p.values} rect={p.rect} edit={p.edit} />
      <Card title="Fijar al desplazarse">
        <Toggle
          on={(p.sheet.layout?.frozen?.rows ?? 0) > 0}
          onChange={(v) => p.edit({ type: 'layout', sheetId: p.sheet.id, patch: { frozen: { rows: v ? 1 : 0, cols: p.sheet.layout?.frozen?.cols ?? 0 } } })}
        >
          Primera fila
        </Toggle>
        <Toggle
          on={(p.sheet.layout?.frozen?.cols ?? 0) > 0}
          onChange={(v) => p.edit({ type: 'layout', sheetId: p.sheet.id, patch: { frozen: { rows: p.sheet.layout?.frozen?.rows ?? 0, cols: v ? 1 : 0 } } })}
        >
          Primera columna
        </Toggle>
        <button
          type="button"
          className="pill"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => p.edit({ type: 'layout', sheetId: p.sheet.id, patch: { frozen: { rows: p.rect.r0, cols: p.rect.c0 } } })}
        >
          Fijar hasta la selección
        </button>
      </Card>
    </>
  );
}

const TINTS: { id: Tint; label: string; color: string }[] = [
  { id: 'none', label: 'Sin color', color: 'var(--tile)' },
  { id: 'blue', label: 'Azul', color: 'var(--tint-blue)' },
  { id: 'green', label: 'Verde', color: 'var(--tint-green)' },
  { id: 'teal', label: 'Turquesa', color: 'var(--tint-teal)' },
  { id: 'orange', label: 'Naranja', color: 'var(--tint-orange)' },
  { id: 'yellow', label: 'Amarillo', color: 'var(--tint-yellow)' },
  { id: 'red', label: 'Rojo', color: 'var(--tint-red)' },
  { id: 'purple', label: 'Violeta', color: 'var(--tint-purple)' },
];

const NUM_FMTS: { id: NumFmt; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'number2', label: '0,00' },
  { id: 'currency', label: '$ Moneda' },
  { id: 'percent', label: '% Porcentaje' },
  { id: 'fraction', label: '½ Fracción' },
  { id: 'exact', label: 'π Exacto' },
];

export function FormatoPanel(p: PanelProps) {
  const first = p.sheet.cells[rectKeys(p.rect).next().value as string]?.fmt ?? {};
  const apply = (patch: CellFormat) => p.edit({ type: 'format', sheetId: p.sheet.id, rect: p.rect, patch });
  return (
    <>
      <UnitCard rect={p.rect} unit={first.unit} apply={apply} />
      <Card title="Barras de datos" cell={rectLabel(p.rect)}>
        <p>Una barra dentro de cada celda, del largo de su número, como el formato condicional de Excel y Sheets.</p>
        <div className="row" role="group" aria-label="Color de las barras">
          {DATA_BAR_COLORS.map((c) => (
            <button
              key={c.argb}
              type="button"
              className="pill"
              onClick={() => p.edit({ type: 'layout', sheetId: p.sheet.id, patch: { conditional: addDataBar(p.sheet.layout?.conditional, p.rect, c.argb) } })}
            >
              <span className="dot" style={{ background: `#${c.argb.slice(2)}` }} /> {c.name}
            </button>
          ))}
        </div>
        <button type="button" className="pill" onClick={() => p.edit({ type: 'layout', sheetId: p.sheet.id, patch: { conditional: removeDataBars(p.sheet.layout?.conditional, p.rect) } })}>
          Quitar las barras de la selección
        </button>
      </Card>
      <ConditionalCard sheet={p.sheet} rect={p.rect} values={p.values} cond={p.evaluation.cond?.[p.sheet.id]} edit={p.edit} />
      <Card title="Texto" cell={rectLabel(p.rect)}>
        <div className="row">
          <button type="button" className="pill" aria-pressed={!!first.bold} onClick={() => apply({ bold: !first.bold })} style={{ fontWeight: 700 }}>
            Negrita
          </button>
          <button type="button" className="pill" aria-pressed={!!first.italic} onClick={() => apply({ italic: !first.italic })} style={{ fontStyle: 'italic' }}>
            Cursiva
          </button>
          <button type="button" className="pill" aria-pressed={!!first.underline} onClick={() => apply({ underline: !first.underline })} style={{ textDecoration: 'underline' }}>
            Subrayado
          </button>
          <button type="button" className="pill" aria-pressed={!!first.strike} onClick={() => apply({ strike: !first.strike })} style={{ textDecoration: 'line-through' }}>
            Tachado
          </button>
          <button type="button" className="pill" aria-pressed={!!first.wrap} onClick={() => apply({ wrap: !first.wrap })}>
            Ajustar texto
          </button>
        </div>
        <div className="row">
          {(['left', 'center', 'right'] as const).map((a) => (
            <button key={a} type="button" className="pill" aria-pressed={first.align === a} onClick={() => apply({ align: first.align === a ? undefined : a })}>
              {a === 'left' ? 'Izquierda' : a === 'center' ? 'Centro' : 'Derecha'}
            </button>
          ))}
        </div>
      </Card>
      <Card title="Fuente">
        <FontSelect id="cell-font" value={first.fontFamily ?? ''} emptyLabel="Predeterminada del libro" onChange={(v) => apply({ fontFamily: v || undefined })} />
        <div className="row">
          <label htmlFor="cell-size" style={{ fontSize: 13 }}>
            Tamaño
          </label>
          <select id="cell-size" className="field" style={{ width: 'auto' }} value={first.fontSize ?? ''} onChange={(e) => apply({ fontSize: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">Predeterminado</option>
            {SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </Card>
      <Card title="Celdas">
        <div className="row">
          <button
            type="button"
            className="pill"
            disabled={p.rect.r0 === p.rect.r1 && p.rect.c0 === p.rect.c1}
            title={p.rect.r0 === p.rect.r1 && p.rect.c0 === p.rect.c1 ? 'Seleccioná dos o más celdas para combinarlas' : `Combinar ${rectLabel(p.rect)}`}
            onClick={() => p.edit({ type: 'merge', sheetId: p.sheet.id, rect: p.rect })}
          >
            Combinar
          </button>
          <button type="button" className="pill" onClick={() => p.edit({ type: 'unmerge', sheetId: p.sheet.id, rect: p.rect })}>
            Separar
          </button>
        </div>
        <p>Al combinar queda solo el valor de arriba a la izquierda, como en Excel.</p>
      </Card>
      <Card title="Número">
        <div className="row">
          {NUM_FMTS.map((f) => (
            <button key={f.id} type="button" className="pill" aria-pressed={!first.numFmtCode && (first.numFmt ?? 'general') === f.id} onClick={() => apply({ numFmt: f.id, numFmtCode: undefined })}>
              {f.label}
            </button>
          ))}
        </div>
        {first.numFmtCode && (
          <p>
            Formato del archivo: <span className="mono">{first.numFmtCode}</span>
          </p>
        )}
      </Card>
      <Card title="Color de celda">
        <div className="swatches">
          {TINTS.map((t) => (
            <button
              key={t.id}
              type="button"
              className="swatch"
              aria-label={t.label}
              title={t.label}
              aria-pressed={!first.fill && (first.tint ?? 'none') === t.id}
              style={{ background: t.color }}
              onClick={() => apply({ tint: t.id, fill: undefined })}
            />
          ))}
        </div>
      </Card>
    </>
  );
}

export function FormulasPanel(p: PanelProps) {
  return (
    <>
      {FUNCTION_GROUPS.map((g) => (
        <Card key={g.title} title={g.title}>
          <div className="list">
            {g.items.map((f) => (
              <div key={f.name} className="list-item">
                <button type="button" className="name" onClick={() => p.insertFunction(f.name)}>
                  <span className="mono" style={{ color: 'var(--mode)' }}>{f.name}</span>
                  <br />
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>{f.help}</span>
                </button>
              </div>
            ))}
          </div>
        </Card>
      ))}
      <Card title="Cómo escribir fórmulas">
        <p>
          Empezá con <span className="mono">=</span>. Podés usar nombres en español (SUMA, SI) o en inglés (SUM, IF), y separar
          con <span className="mono">;</span> o <span className="mono">,</span>. Otra hoja: <span className="mono">'Hoja 2'!A1</span>.
          Hay más de 250 funciones disponibles.
        </p>
      </Card>
    </>
  );
}

export function GraficosPanel(p: PanelProps) {
  const charts = p.sheet.layout?.charts ?? [];
  const active = charts.find((c) => c.id === p.chartId) ?? charts[0];
  const save = (next: ChartSpec[]) => p.edit({ type: 'layout', sheetId: p.sheet.id, patch: { charts: next } });
  const change = (patch: Partial<ChartSpec>) => active && save(charts.map((c) => (c.id === active.id ? { ...c, ...patch } : c)));
  const [rangeDraft, setRangeDraft] = useState<string | null>(null);
  const single = p.rect.r0 === p.rect.r1 && p.rect.c0 === p.rect.c1;
  const insert = () => {
    // One cell selected: take the whole block of data around it, as Sheets and Excel do.
    const rect = single ? currentRegion(p.sheet, p.values, p.rect) : p.rect;
    const spec: ChartSpec = { id: Math.random().toString(36).slice(2, 10), type: guessChartType(p.values, rect), range: rectLabel(rect) };
    save([...charts, spec]);
    p.setChartId(spec.id);
    p.showDock('graficos', spec.id);
  };
  return (
    <>
      <Card title="Insertar gráfico">
        <button type="button" className="btn-primary" onClick={insert}>
          Insertar gráfico con {single ? 'los datos alrededor' : rectLabel(p.rect)}
        </button>
        <p>
          Seleccioná los datos con sus encabezados. La primera fila con texto da los nombres de las series y la primera
          columna con texto, las categorías. Para X-Y, la primera columna de números es el eje X.
        </p>
        {charts.length > 0 && (
          <button type="button" className="pill" onClick={() => p.showDock('graficos')}>
            Ver los gráficos en el panel derecho
          </button>
        )}
      </Card>
      <SparklinesCard sheet={p.sheet} rect={p.rect} activeKey={p.activeKey} edit={p.edit} />
      {active && (
        <Card id={CHART_EDIT_CARD} title={`Editar · ${active.title || `Gráfico ${charts.indexOf(active) + 1}`}`}>
          <div className="list">
            <label htmlFor="chart-title" style={{ fontSize: 13 }}>Título</label>
            <input id="chart-title" className="field" value={active.title ?? ''} placeholder="Sin título" onChange={(e) => change({ title: e.target.value })} />
            <span style={{ fontSize: 13 }}>Tipo</span>
            <div className="row" role="radiogroup" aria-label="Tipo de gráfico">
              {CHART_TYPES.map((t) => (
                <button key={t.id} type="button" className="pill" aria-pressed={active.type === t.id} onClick={() => change({ type: t.id })}>{t.label}</button>
              ))}
            </div>
            <label htmlFor="chart-range" style={{ fontSize: 13 }}>Datos</label>
            <div className="row">
              <input
                id="chart-range"
                className="field mono"
                style={{ flex: 1 }}
                value={rangeDraft ?? active.range}
                onChange={(e) => setRangeDraft(e.target.value)}
                onBlur={() => {
                  if (rangeDraft !== null && parseRange(rangeDraft)) {
                    const range = rangeDraft.toUpperCase().replace(/\$/g, '');
                    afterRelease(() => change({ range }));
                  }
                  setRangeDraft(null);
                }}
              />
              <button type="button" className="pill" onClick={() => change({ range: rectLabel(p.rect) })}>Usar la selección</button>
            </div>
            {active.type !== 'pie' && active.type !== 'scatter' && (
              <Toggle on={!!active.byRow} onChange={(v) => change({ byRow: v })}>Series en filas</Toggle>
            )}
            {(active.type === 'column' || active.type === 'bar' || active.type === 'area') && (
              <Toggle on={!!active.stacked} onChange={(v) => change({ stacked: v })}>Apiladas</Toggle>
            )}
            <div className="row">
              <button
                type="button"
                className="pill"
                onClick={() => {
                  save(charts.filter((c) => c.id !== active.id));
                  p.setChartId(null);
                }}
              >
                Borrar gráfico
              </button>
            </div>
          </div>
          <p>Los gráficos se guardan en la hoja y se actualizan con los datos. Para llevarlos a Excel, tocá «A la hoja» en el panel derecho: quedan como imagen en la celda activa y viajan en el .xlsx.</p>
        </Card>
      )}
      {charts.length > 1 && (
        <Card title={`Gráficos de ${p.sheet.name} (${charts.length})`}>
          <div className="row">
            {charts.map((c, i) => (
              <button key={c.id} type="button" className="pill" aria-pressed={c.id === active?.id} onClick={() => { p.setChartId(c.id); p.showDock('graficos', c.id); }}>
                {c.title || `Gráfico ${i + 1}`}
              </button>
            ))}
          </div>
        </Card>
      )}
      <CanvasCard {...p} />
      <View3DCard sheet={p.sheet} rect={p.rect} edit={p.edit} />
    </>
  );
}

/** Compartir: live editing and sharing first, then the cards for teaching (`teach`), then where it's kept and its API. */
export function ConectarPanel(p: PanelProps & { teach?: ReactNode }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [invitee, setInvitee] = useState('');
  const [inviteMsg, setInviteMsg] = useState('');
  const endpoint = `${supabaseUrl}/rest/v1/workbooks?id=eq.${p.wb.id}&select=data`;
  return (
    <>
      <Card title="Edición en vivo">
        {p.collab === 'cloud' && <p className="ok">Conectado. Todo lo que escriban las personas invitadas aparece al instante.</p>}
        {p.collab === 'shared' && (
          <p className="ok">
            Guardado en esta página de claude.ai: quienes abran el link ven los mismos libros, y los cambios de los demás
            llegan en uno o dos segundos.
          </p>
        )}
        {p.collab === 'tabs' && (
          <p>
            Activa entre pestañas de este navegador: abrí este libro en otra pestaña para probarlo. Para editar con otras
            personas, guardá en la nube.
          </p>
        )}
        {p.collab === 'offline' && <p className="bad">No se pudo conectar a la edición en vivo. Tus cambios se siguen guardando.</p>}
        <div className="list">
          <div className="list-item">
            <span className="dot" style={{ background: p.me.color }} />
            <span style={{ fontSize: 13 }}>{p.me.name} (vos)</span>
          </div>
          {p.peers.map((peer) => (
            <div key={peer.id} className="list-item">
              <span className="dot" style={{ background: peer.color }} />
              <span style={{ fontSize: 13 }}>{peer.name}</span>
            </div>
          ))}
        </div>
      </Card>
      {p.isOwner && (
        <Card title="Compartir este libro">
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await p.invite(invitee);
                setInviteMsg(`${invitee} ya puede abrirlo entrando con ese email.`);
                setInvitee('');
              } catch {
                setInviteMsg('No se pudo invitar. Probá de nuevo.');
              }
            }}
          >
            <input className="field" type="email" required placeholder="email de la persona" aria-label="Email a invitar" value={invitee} onChange={(e) => setInvitee(e.target.value)} />
            <button type="submit" className="btn-primary" style={{ width: '100%' }}>
              Invitar a editar
            </button>
          </form>
          {inviteMsg && <p>{inviteMsg}</p>}
          <div className="list">
            {p.members.map((m) => (
              <div key={m} className="list-item">
                <span style={{ flex: 1, fontSize: 13 }}>{m}</span>
                <button type="button" className="icon-btn" aria-label={`Quitar a ${m}`} onClick={() => p.uninvite(m)}>
                  ×
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}
      {p.teach}
      <Card title="Dónde se guarda">
        {p.storeKind === 'cloud' ? (
          <>
            <div className="account-card" role="status">
              <span className="account-check" aria-hidden="true">✓</span>
              <div>
                <b>Conectado</b>
                <span className="account-email">{p.userEmail}</span>
                <small>Email confirmado</small>
              </div>
            </div>
            <p className="ok">Tus libros se guardan en la nube y se sincronizan entre dispositivos.</p>
          </>
        ) : p.storeKind === 'shared' ? (
          <p className="ok">En esta página de claude.ai: no depende de tu navegador y se ve desde cualquier dispositivo.</p>
        ) : (
          <p>En este navegador. Para guardar en la nube y compartir, {p.cloudConfigured ? 'entrá con tu email.' : 'configurá Supabase (ver README).'}</p>
        )}
        {p.cloudConfigured && !p.userEmail && (
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault();
              setMsg(await p.signIn(email));
            }}
          >
            <input className="field" type="email" required placeholder="tu@email.com" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="btn-primary" style={{ width: '100%' }}>
              Enviarme enlace de acceso
            </button>
          </form>
        )}
        {p.authNotice && !p.userEmail && <p className="bad">{p.authNotice}</p>}
        {msg && <p>{msg}</p>}
        {p.userEmail && (
          <button type="button" className="pill" onClick={p.signOut}>
            Cerrar sesión
          </button>
        )}
      </Card>
      <Card title="API de este libro">
        {p.storeKind === 'cloud' ? (
          <>
            <div className="field mono" style={{ display: 'flex', alignItems: 'center', fontSize: 12, overflowX: 'auto', whiteSpace: 'nowrap' }}>
              GET {endpoint}
            </div>
            <button type="button" className="pill" onClick={() => void navigator.clipboard.writeText(endpoint).catch(() => {})}>
              Copiar dirección
            </button>
            <p>
              Otras apps (n8n, Make, Zapier o tu propio código) leen este libro con esa dirección, la clave pública de Supabase y
              un usuario con acceso.
            </p>
          </>
        ) : (
          <p>Disponible cuando el libro se guarda en la nube.</p>
        )}
      </Card>
    </>
  );
}

function ReportCard({ report, onClose }: { report: ImportReport; onClose(): void }) {
  return (
    <section className="card report" aria-label="Resultado de abrir el archivo">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2>Qué se trajo de {report.fileName}</h2>
        <button type="button" className="icon-btn" aria-label="Cerrar" onClick={onClose}>
          ×
        </button>
      </div>
      <p>
        {report.sheets} {report.sheets === 1 ? 'hoja' : 'hojas'}, {report.cells} celdas, {report.formulas} fórmulas.
      </p>
      <h3 className="ok">Funciona igual</h3>
      <ul>
        {report.kept.map((k) => (
          <li key={k}>{k}</li>
        ))}
      </ul>
      {report.preserved.length > 0 && (
        <>
          <h3 style={{ color: 'var(--mode)' }}>Se conserva, con límites</h3>
          <ul>
            {report.preserved.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        </>
      )}
      {report.lost.length > 0 && (
        <>
          <h3 className="bad">No se trae todavía</h3>
          <ul>
            {report.lost.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
          <p>Si guardás desde Cells, estas partes no van a estar en el archivo nuevo. El original no cambia.</p>
        </>
      )}
    </section>
  );
}

const SPACINGS: { id: Spacing; label: string; help: string; gap: number }[] = [
  { id: 'lines', label: 'Rejilla', help: 'Celdas pegadas con líneas finas, como Excel.', gap: 1 },
  { id: 'thin', label: 'Fina', help: 'Separación mínima entre celdas.', gap: 2 },
  { id: 'cards', label: 'Tarjetas', help: 'Celdas separadas, el diseño original.', gap: 4 },
];

const THEMES: { id: 'light' | 'dark' | 'system'; label: string }[] = [
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'system', label: 'Automático' },
];

export function VistaPanel(p: PanelProps) {
  const spacing = SPACINGS.find((s) => s.id === p.show.spacing) ?? SPACINGS[0];
  return (
    <>
      <Card title="Tema">
        <div className="choice" role="group" aria-label="Tema">
          {THEMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={p.themePref === t.id} onClick={() => p.setThemePref(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <p>Automático sigue la configuración de tu computadora. También se cambia desde Ctrl+K («tema claro y oscuro»).</p>
      </Card>
      <Card title="Densidad">
        <div className="choice" role="group" aria-label="Densidad">
          {DENSITIES.map((d) => (
            <button key={d.id} type="button" aria-pressed={(p.show.density ?? 'compacta') === d.id} onClick={() => p.setShow({ ...p.show, density: d.id })}>
              {d.label}
            </button>
          ))}
        </div>
        <p>{(DENSITIES.find((d) => d.id === (p.show.density ?? 'compacta')) ?? DENSITIES[1]).help} Es aparte del tamaño de la app (el porcentaje de arriba).</p>
        <Toggle on={p.show.accordion !== false} onChange={(v) => p.setShow({ ...p.show, accordion: v })}>
          Una sección abierta a la vez
        </Toggle>
        <p>Abrir una sección de un panel pliega las demás, salvo las que fijes con el alfiler.</p>
      </Card>
      <Card title="Espacio entre celdas">
        <div className="choice" role="group" aria-label="Espacio entre celdas">
          {SPACINGS.map((s) => (
            <button key={s.id} type="button" aria-pressed={p.show.spacing === s.id} onClick={() => p.setShow({ ...p.show, spacing: s.id })}>
              <span className="mini" style={{ gap: s.gap }} aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} style={{ borderRadius: s.id === 'lines' ? 0 : s.gap }} />
                ))}
              </span>
              {s.label}
            </button>
          ))}
        </div>
        <p>{spacing.help}</p>
      </Card>
      <Card title="Contorno de la celda activa">
        <div className="choice" role="group" aria-label="Contorno de la celda activa">
          {OUTLINE_STYLES.map((o) => (
            <button key={o.id} type="button" aria-pressed={(p.show.outline ?? 'combinada') === o.id} onClick={() => p.setShow({ ...p.show, outline: o.id })}>
              {o.label}
            </button>
          ))}
        </div>
        <OutlinePreview style={p.show.outline ?? 'combinada'} />
        <p>{(OUTLINE_STYLES.find((o) => o.id === (p.show.outline ?? 'combinada')) ?? OUTLINE_STYLES[0]).help}</p>
      </Card>
      <Card title="Fuente de las celdas">
        <FontSelect id="view-font" title="La letra con que se ven todas las celdas en esta pantalla (no cambia el libro)" value={p.show.cellFont} emptyLabel="La del archivo" onChange={(v) => p.setShow({ ...p.show, cellFont: v })} />
        <p>Solo cambia cómo ves las celdas sin fuente propia; el archivo no cambia. Para darle una fuente a celdas concretas, usá Formato.</p>
        <div className="choice" role="group" aria-label="Letra de los números">
          {NUM_FONTS.map((f) => (
            <button key={f.id} type="button" aria-pressed={(p.show.numFont ?? 'mono') === f.id} onClick={() => p.setShow({ ...p.show, numFont: f.id })}>
              {f.label}
            </button>
          ))}
        </div>
        <p>{(NUM_FONTS.find((f) => f.id === (p.show.numFont ?? 'mono')) ?? NUM_FONTS[0]).help}</p>
      </Card>
      <Card title="Letra de la app">
        <FontSelect id="ui-font" title="La letra de los menús, paneles y botones" value={p.show.uiFont ?? ''} emptyLabel="IBM Plex Sans (la de siempre)" onChange={(v) => p.setShow({ ...p.show, uiFont: v })} />
        <p>Menús, paneles y botones. Las celdas siguen con su propia letra.</p>
      </Card>
      <Card title="Qué mostrar">
        <Toggle on={p.show.toolbar} onChange={(v) => p.setShow({ ...p.show, toolbar: v })}>Barra de herramientas</Toggle>
        <Toggle on={p.show.colHeads} onChange={(v) => p.setShow({ ...p.show, colHeads: v })}>Letras de columna</Toggle>
        <Toggle on={p.show.rowHeads} onChange={(v) => p.setShow({ ...p.show, rowHeads: v })}>Números de fila</Toggle>
        <Toggle on={p.show.formulas} onChange={(v) => p.setShow({ ...p.show, formulas: v })}>Fórmulas en celdas</Toggle>
        <Toggle on={p.show.compact} onChange={(v) => p.setShow({ ...p.show, compact: v })}>Filas más bajas</Toggle>
        <Toggle on={p.show.matrices} onChange={(v) => p.setShow({ ...p.show, matrices: v })}>Corchetes en las matrices</Toggle>
        <Toggle on={!!p.show.exact} onChange={(v) => p.setShow({ ...p.show, exact: v })}>
          Resultados exactos (1/3, π/4, √2) en vez de decimales
        </Toggle>
      </Card>
      <Card title="Más espacio para la hoja">
        <p>Hacé clic otra vez en el modo abierto del menú de la izquierda para ocultar este panel.</p>
      </Card>
    </>
  );
}

/** A font picker grouped like the library; each option is drawn in its own font. */
export function FontSelect({ value, onChange, emptyLabel, id, title = 'La letra de las celdas elegidas' }: { value: string; onChange(v: string): void; emptyLabel: string; id: string; title?: string }) {
  useEffect(() => FONTS.forEach((f) => ensureFont(f.family)), []);
  return (
    <select id={id} className="field" title={title} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{emptyLabel}</option>
      {FONT_GROUPS.map((g) => (
        <optgroup key={g} label={g}>
          {FONTS.filter((f) => f.group === g).map((f) => (
            <option key={f.family} value={f.family} style={{ fontFamily: `'${f.family}', '${f.web ?? f.family}'` }}>
              {f.family}
              {f.web ? ` (se ve con ${f.web})` : ''}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36];

const SOURCE_TEXT = {
  cell: 'del diccionario, para esta celda',
  column: 'del diccionario, para toda la columna',
  header: 'leído del encabezado',
  address: 'la dirección de la celda (no hay encabezado que sirva)',
  matrix: 'una entrada de la matriz con nombre que la contiene',
} as const;

const KIND_TEXT: Record<Finding['kind'], string> = {
  error: 'Errores',
  inconsistent: 'Fórmulas distintas a su columna',
  manual: 'Números a mano entre fórmulas',
  constant: 'Números fijos en fórmulas',
  'empty-ref': 'Referencias a celdas vacías',
  external: 'Vínculos a otros archivos',
  approx: 'Fórmulas que Cells no calcula',
  unreadable: 'Fórmulas que no se pudieron leer',
  outlier: 'Valores fuera de lo común',
  'as-text': 'Números guardados como texto',
  units: 'Unidades que no cuadran',
  rule: 'Fuera de su validación',
  'short-range': 'Rangos que no llegan al final',
  'hand-total': 'Totales a mano que no cuadran',
  'hidden-rows': 'Sumas con filas ocultas',
};

type NameScope = 'cell' | 'column' | 'matrix';

export function EcuacionPanel(p: PanelProps) {
  const name = nameOf(p.wb, p.sheet, p.values, p.activeKey);
  // A cell of a spilled matrix can name the whole matrix (A, K, F…).
  const sheetSpills = p.evaluation.spills[p.sheet.id] ?? {};
  const anchor = sheetSpills[p.activeKey] ? p.activeKey : spillTargets(sheetSpills).get(p.activeKey);
  const matrix = anchor ? rectLabel(spillRect(anchor, sheetSpills[anchor])) : null;
  const [scope, setScope] = useState<NameScope>(name.source === 'column' ? 'column' : 'cell');
  const [symbol, setSymbol] = useState('');
  const [label, setLabel] = useState('');
  const [prevKey, setPrevKey] = useState('');
  const varKey = `${p.sheet.id}!${p.activeKey}`;
  if (varKey !== prevKey) {
    setPrevKey(varKey);
    const found = (['matrix', 'cell', 'column'] as const).find((sc) => (sc !== 'matrix' || matrix) && p.wb.vars?.[idFor(sc)]);
    const own = found ? p.wb.vars?.[idFor(found)] : undefined;
    setSymbol(own?.symbol ?? '');
    setLabel(own?.label ?? '');
    setScope(found ?? (matrix ? 'matrix' : 'cell'));
  }
  function idFor(sc: NameScope) {
    if (sc === 'matrix' && matrix) return blockVarId(p.sheet.id, matrix);
    return sc === 'column' ? colVarId(p.sheet.id, p.activeKey) : cellVarId(p.sheet.id, p.activeKey);
  }
  const scopes: NameScope[] = matrix ? ['cell', 'column', 'matrix'] : ['cell', 'column'];
  const own = scopes.find((sc) => p.wb.vars?.[idFor(sc)]);
  const column = p.activeKey.replace(/\d+$/, '');
  const entries = Object.entries(p.wb.vars ?? {});
  const sheetName = (id: string) => p.wb.sheets.find((s) => s.id === id)?.name ?? '?';
  const counts = new Map<string, number>();
  for (const f of p.findings ?? []) counts.set(f.kind, (counts.get(f.kind) ?? 0) + 1 + (f.more?.length ?? 0));

  return (
    <>
      <Card title="Variable" cell={p.activeKey}>
        {matrix && p.wb.vars?.[idFor('matrix')] ? (
          <p>
            Es parte de la matriz <b className="mono">{p.wb.vars[idFor('matrix')].symbol}</b> ({matrix}), que escribe la fórmula de {anchor}.
          </p>
        ) : (
          <p>
            Se llama <b className="mono">{texToPlain(name.symbol)}</b>, {SOURCE_TEXT[name.source]}.
            {matrix && <> Es parte de la matriz {matrix}, que escribe la fórmula de {anchor}: podés ponerle nombre a toda la matriz.</>}
          </p>
        )}
        <form
          className="list"
          onSubmit={(e) => {
            e.preventDefault();
            for (const other of scopes) if (other !== scope) p.edit({ type: 'setVar', id: idFor(other), def: null });
            p.edit({ type: 'setVar', id: idFor(scope), def: { symbol, label } });
          }}
        >
          <label htmlFor="var-symbol" style={{ fontSize: 13 }}>Símbolo (b, J_alma, K_zt, alfa…)</label>
          <input id="var-symbol" className="field mono" value={symbol} placeholder={texToPlain(name.symbol)} onChange={(e) => setSymbol(e.target.value)} />
          <label htmlFor="var-label" style={{ fontSize: 13 }}>Qué es</label>
          <input id="var-label" className="field" value={label} placeholder={name.label} onChange={(e) => setLabel(e.target.value)} />
          <div className="row" role="radiogroup" aria-label="Para qué celdas">
            <button type="button" className="pill" aria-pressed={scope === 'cell'} onClick={() => setScope('cell')}>Solo {p.activeKey}</button>
            <button type="button" className="pill" aria-pressed={scope === 'column'} onClick={() => setScope('column')}>Toda la columna {column}</button>
            {matrix && (
              <button type="button" className="pill" aria-pressed={scope === 'matrix'} onClick={() => setScope('matrix')}>Toda la matriz {matrix}</button>
            )}
          </div>
          <div className="row">
            <button type="submit" className="btn-primary" disabled={!symbol.trim()}>Guardar nombre</button>
            {own && (
              <button type="button" className="pill" onClick={() => p.edit({ type: 'setVar', id: idFor(own), def: null })}>
                Volver al automático
              </button>
            )}
          </div>
        </form>
        <p>Lo que escribas acá manda sobre los encabezados y queda guardado en el libro.</p>
      </Card>
      <Card title="Cuántos niveles dibujar">
        <div className="row">
          {[1, 2, 3, 4, 6].map((n) => (
            <button key={n} type="button" className="pill" aria-pressed={p.eqDepth === n} title={`Dibuja ${n} ${n === 1 ? 'nivel' : 'niveles'} de fórmulas hacia atrás desde la celda elegida`} onClick={() => p.setEqDepth(n)}>{n}</button>
          ))}
        </div>
        <p>Desde la celda elegida hacia las fórmulas que la alimentan. Clic en una ecuación lleva a su celda.</p>
      </Card>
      <ZonesCard wb={p.wb} evaluation={p.evaluation} sheet={p.sheet} activeKey={p.activeKey} />
      <ExportCard {...p} />
      <Card title="Gráficos de la función">
        <Toggle on={p.eqPlot} onChange={p.setEqPlot}>Gráfico grande debajo del diagrama</Toggle>
        <p>
          <b>Clic derecho</b> en una ecuación o en un dato del diagrama para ponerle un gráfico al lado: en una ecuación,
          cómo cambia su valor según el dato elegido, con su forma (lineal, ∝ x², ∝ x³, ∝ 1/x…); si la ecuación suma o
          promedia un rango (SUMA(E2:E8)), también los datos de ese rango en barras; en un dato, cómo cambia el resultado
          final con ese dato. El punto marca el valor de hoy.
        </p>
        <p>
          «Gráficos en todas», arriba del diagrama, los muestra en todas a la vez. Clic en un gráfico chico lo amplía; la
          hoja no cambia.
        </p>
      </Card>
      <Card title="Flechas">
        <Toggle on={p.eqLines.on} onChange={(on) => p.setEqLines({ ...p.eqLines, on })}>Un tipo de línea por color</Toggle>
        <p>Para imprimir en blanco y negro: cada color de flecha se dibuja con su propio trazo. «Imprimir», arriba del diagrama, lo imprime solo y en fondo blanco.</p>
        {p.eqLines.on && (
          <div className="list">
            {DIAGRAM_COLORS.map((c, i) => {
              const id = p.eqLines.byColor[i] ?? LINE_STYLES[i].id;
              const dash = LINE_STYLES.find((l) => l.id === id)?.dash ?? '';
              return (
                <div key={c.light} className="line-row">
                  <span className="swatch" style={{ background: p.theme === 'light' ? c.light : c.dark }} title={c.name} />
                  <select
                    aria-label={`Línea para el color ${c.name}`}
                    value={id}
                    onChange={(e) => p.setEqLines({ ...p.eqLines, byColor: DIAGRAM_COLORS.map((_, j) => (j === i ? e.target.value : p.eqLines.byColor[j] ?? LINE_STYLES[j].id)) })}
                  >
                    {LINE_STYLES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                  </select>
                  <svg width="60" height="10" aria-hidden="true">
                    <line x1="2" y1="5" x2="58" y2="5" stroke={p.theme === 'light' ? c.light : c.dark} strokeWidth="1.8" strokeDasharray={dash} />
                  </svg>
                </div>
              );
            })}
            <button type="button" className="pill" onClick={() => p.setEqLines({ ...DEFAULT_LINES, on: true })}>Volver a los trazos de fábrica</button>
          </div>
        )}
      </Card>
      <Card title="Créditos del esquema">
        <p>{DIAGRAM_CREDITS.engine}</p>
        <p>{DIAGRAM_CREDITS.layout}</p>
        <pre className="license-text">{DIAGRAM_CREDITS.notice}</pre>
      </Card>
      <Card title="Revisar la planilla">
        <button type="button" className="btn-primary" onClick={p.runAudit}>{p.findings ? 'Volver a revisar' : 'Buscar defectos'}</button>
        <SemaphoreToggle on={p.semOn} set={p.setSemOn} lights={p.lights} />
        {p.findings && !p.findings.length && <p className="ok">No se encontraron defectos.</p>}
        {p.findings && p.findings.length > 0 && (
          <>
            <p>
              {[...counts].map(([k, n]) => `${KIND_TEXT[k as Finding['kind']]}: ${n}`).join(' · ')}
            </p>
            <div className="list findings">
              {p.findings.slice(0, 150).map((f, i) => (
                <button key={i} type="button" className={`finding ${f.severity}`} onClick={() => p.goTo(f.sheetId, f.key)}>
                  <span className="mono">{p.wb.sheets.length > 1 ? `${sheetName(f.sheetId)}!` : ''}{f.key}{f.more?.length ? ` +${f.more.length}` : ''}</span>
                  <b>{f.title}</b>
                  <small>{f.detail}</small>
                </button>
              ))}
            </div>
          </>
        )}
      </Card>
      {entries.length > 0 && (
        <Card title={`Diccionario de variables (${entries.length})`}>
          <div className="list">
            {entries.map(([id, v]) => {
              const { sheetId: sid, where, goKey } = describeVarId(id);
              return (
                <div key={id} className="list-item">
                  <button type="button" className="name" onClick={() => p.goTo(sid, goKey)}>
                    <span className="mono">{v.symbol}</span> · {where}
                    {p.wb.sheets.length > 1 ? ` (${sheetName(sid)})` : ''}
                    {v.label ? <small style={{ display: 'block', color: 'var(--muted)' }}>{v.label}</small> : null}
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Quitar ${v.symbol}`} onClick={() => p.edit({ type: 'setVar', id, def: null })}>×</button>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </>
  );
}

/** Pictures of the diagrams, to show that a model's cells calculate: one, or many in a ZIP. */
function ExportCard(p: PanelProps) {
  const [which, setWhich] = useState<'final' | 'selection' | 'all'>('final');
  const [format, setFormat] = useState<'png' | 'pdf'>('pdf');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [stop, setStop] = useState<{ now: boolean } | null>(null);
  const lists = {
    final: () => finalFormulas(p.wb, p.sheet.id),
    selection: () => formulasIn(p.wb, p.sheet.id, p.rect),
    all: () => allFormulas(p.wb, p.sheet.id),
  };
  const cells = lists[which]();
  const counts = { final: lists.final().length, selection: lists.selection().length, all: lists.all().length };
  const one = async (fmt: 'png' | 'pdf') => {
    setMsg(null);
    try {
      await exportPicture(p.wb, p.evaluation, p.theme, undefined, fmt);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const many = async () => {
    const flag = { now: false };
    setStop(flag);
    setMsg(null);
    try {
      const r = await exportMany(p.wb, p.evaluation, cells, {
        depth: p.eqDepth,
        theme: p.theme,
        dashes: diagramDashes(p.eqLines),
        format,
        width: document.querySelector('.equation-dag')?.clientWidth ?? 900,
        onProgress: (d, t) => setBusy(`Dibujando ${Math.min(d + 1, t)} de ${t}…`),
        cancelled: () => flag.now,
      });
      await download(safeFileName(`Esquemas ${p.wb.name} ${p.sheet.name}.${format === 'pdf' ? 'pdf' : 'zip'}`), r.file, format === 'pdf' ? 'application/pdf' : 'application/zip');
      setMsg(
        `${flag.now ? 'Cortado antes de terminar. ' : ''}${r.ok} sin errores${r.failed ? `, ${r.failed} con error` : ''}${r.skipped ? `, ${r.skipped} sin esquema` : ''}. ${format === 'pdf' ? 'La primera página del PDF resume el estado de cada celda.' : 'En el ZIP, resumen.csv lista cada celda con su estado.'}`,
      );
    } catch (e) {
      setMsg(`No se pudo exportar: ${(e as Error).message}`);
    } finally {
      setBusy(null);
      setStop(null);
    }
  };
  return (
    <Card title="Exportar esquemas (PDF o PNG)">
      <p>
        Cada imagen lleva arriba la celda, su fórmula, el resultado y si todas las fórmulas del esquema calculan sin errores
        (✓ verde, ✗ rojo), con fecha y hora: sirve para mostrar que las celdas de un simulador funcionan.
      </p>
      <div className="row">
        <span>Este esquema:</span>
        <button type="button" className="pill" onClick={() => void one('pdf')}>PDF</button>
        <button type="button" className="pill" onClick={() => void one('png')}>PNG</button>
      </div>
      <p className="hint">Una sola ecuación: clic derecho sobre ella → «Exportar esta ecuación».</p>
      <p>
        <b>Varios a la vez</b>:
      </p>
      <div className="seg" role="radiogroup" aria-label="Formato">
        <button type="button" role="radio" aria-checked={format === 'pdf'} className={format === 'pdf' ? 'on' : ''} onClick={() => setFormat('pdf')}>
          Un PDF
        </button>
        <button type="button" role="radio" aria-checked={format === 'png'} className={format === 'png' ? 'on' : ''} onClick={() => setFormat('png')}>
          ZIP de PNG
        </button>
      </div>
      <p className="hint">
        {format === 'pdf'
          ? 'Un solo archivo: primero un resumen con el estado de cada celda, después una página por esquema.'
          : 'Una imagen por celda y un resumen.csv con el estado de cada una.'}
      </p>
      <div className="list">
        {(
          [
            ['final', `Resultados de la hoja (${counts.final})`, 'Las fórmulas que ninguna otra usa: las salidas del simulador, cada una con todo su cálculo.'],
            ['selection', `Fórmulas de la selección (${counts.selection})`, 'Las celdas con fórmula dentro de lo que tenés seleccionado.'],
            ['all', `Todas las fórmulas de la hoja (${counts.all})`, 'Una imagen por cada celda con fórmula.'],
          ] as const
        ).map(([id, label, hint]) => (
          <label key={id} className="radio-row" title={hint}>
            <input type="radio" name="export-which" checked={which === id} onChange={() => setWhich(id)} /> {label}
          </label>
        ))}
      </div>
      {busy ? (
        <div className="row">
          <span>{busy}</span>
          <button type="button" className="pill" onClick={() => stop && (stop.now = true)}>Cortar</button>
        </div>
      ) : (
        <button type="button" className="btn-primary" style={{ width: '100%' }} disabled={!cells.length} onClick={() => void many()}>
          {cells.length ? `Exportar ${cells.length} esquema${cells.length === 1 ? '' : 's'} (${format === 'pdf' ? 'PDF' : 'ZIP'})` : 'No hay fórmulas para exportar'}
        </button>
      )}
      {msg && <p>{msg}</p>}
      <p className="hint">Salen con los colores que ves: pasá a tema claro (☀ abajo a la izquierda) para fondo blanco.</p>
    </Card>
  );
}

/** Gráficos panel: the canvases of the sheet (functions, conics, points and vectors). */
function CanvasCard(p: PanelProps) {
  const canvases = p.sheet.layout?.canvases ?? [];
  const single = p.rect.r0 === p.rect.r1 && p.rect.c0 === p.rect.c1;
  const create = () => p.showCanvas(starterCanvas(p.values, p.rect));
  return (
    <Card title="Lienzo de funciones">
      <button type="button" className="btn-primary" onClick={create}>
        Nuevo lienzo{single ? '' : ` con ${rectLabel(p.rect)}`}
      </button>
      <p>
        Un plano para dibujar funciones y = f(x), curvas polares y paramétricas, ecuaciones como x² + y² = 4, la cónica de
        una matriz de 3×3, y puntos o vectores tomados de la hoja. Una matriz de 3×3 seleccionada abre su cónica; una de dos
        filas, sus vectores columna. Se abre en el panel derecho; con clic derecho en el lienzo lo dejás flotando sobre la hoja.
      </p>
      {canvases.length > 0 && (
        <div className="list">
          {canvases.map((c, i) => (
            <div key={c.id} className="row">
              <button type="button" className="pill" onClick={() => p.showCanvas(c)} title={c.closed ? 'Abrir' : 'Mostrar'}>
                {c.title || `Lienzo ${i + 1}`}
              </button>
              <span className="hint">{c.closed ? 'cerrado' : CANVAS_PLACES.find((x) => x.id === placeOf(c))?.label.toLowerCase()}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
