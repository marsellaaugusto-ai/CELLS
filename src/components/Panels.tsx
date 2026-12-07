import { useEffect, useState } from 'react';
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
import { afterRelease } from './afterRelease';
import type { Spacing } from './Grid';
import { FONTS, FONT_GROUPS, ensureFont } from '../model/fonts';
import { LINE_STYLES, PRODUCER_COLORS, DEFAULT_LINES, type LineOptions } from '../equations/lines';
import type { CanvasSpec } from '../canvas/types';
import { CANVAS_PLACES } from '../canvas/types';
import { starterCanvas } from '../canvas/starter';
import { CHART_TYPES, guessChartType, parseRange, currentRegion, type ChartSpec } from '../model/charts';
import { DATA_BAR_COLORS, addDataBar, removeDataBars } from '../model/databars';
import { COLOR_SCALES, addColorScale, removeColorScales } from '../model/colorScales';
import type { Evaluation } from '../engine/evaluate';
import { DEFAULT_ITERATION } from '../engine/iterate';
import { edgeDashes } from '../equations/lines';
import { allFormulas, finalFormulas, formulasIn, safeFileName } from '../equations/report';
import { exportMany, exportPicture } from '../equations/exportDiagrams';
import { download } from '../model/csv';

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
}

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
  chartOn: boolean;
  setChartOn(v: boolean): void;
  recalc(): void;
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
  goTo(sheetId: string, key: string): void;
  me: Peer;
  peers: Peer[];
  collab: CollabState;
  isOwner: boolean;
  members: string[];
  invite(email: string): Promise<void>;
  uninvite(email: string): Promise<void>;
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
        <div className="row">
          <label>
            Iteraciones máximas
            <input type="number" min={1} max={100000} value={calc.maxIterations} onChange={(e) => set({ maxIterations: Math.max(1, Number(e.target.value) || 1) })} />
          </label>
          <label>
            Cambio máximo
            <input type="number" min={0} step="any" value={calc.maxChange} onChange={(e) => set({ maxChange: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
        </div>
      )}
      {report && (
        <p className={report.converged ? 'ok' : 'bad'}>
          {report.cells} celdas en bucle.{' '}
          {report.converged
            ? `Convergió: ningún valor cambia más de ${calc.maxChange} (el último recálculo hizo ${report.iterations} ${report.iterations === 1 ? 'pasada' : 'pasadas'}).`
            : `Todavía cambian (hasta ${report.change.toPrecision(2)}). «Recalcular hoja» sigue iterando desde acá.`}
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
        <button type="button" className="btn-primary" onClick={p.recalc}>
          <PlayIcon />
          Recalcular hoja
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
      <Card title={`Ordenar ${rectLabel(p.rect)}`}>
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
];

export function FormatoPanel(p: PanelProps) {
  const first = p.sheet.cells[rectKeys(p.rect).next().value as string]?.fmt ?? {};
  const apply = (patch: CellFormat) => p.edit({ type: 'format', sheetId: p.sheet.id, rect: p.rect, patch });
  return (
    <>
      <Card title={`Barras de datos · ${rectLabel(p.rect)}`}>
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
      <Card title={`Escala de color · ${rectLabel(p.rect)}`}>
        <p>Pinta cada celda según su número, del más chico al más grande: un mapa de calor de una placa o de un flujo.</p>
        <div className="row" role="group" aria-label="Colores de la escala">
          {COLOR_SCALES.map((sc) => (
            <button
              key={sc.name}
              type="button"
              className="pill"
              onClick={() => p.edit({ type: 'layout', sheetId: p.sheet.id, patch: { conditional: addColorScale(p.sheet.layout?.conditional, p.rect, sc) } })}
            >
              <span className="scale-swatch" style={{ background: `linear-gradient(90deg, ${sc.colors.map((c) => `#${c.slice(2)}`).join(', ')})` }} /> {sc.name}
            </button>
          ))}
        </div>
        <button type="button" className="pill" onClick={() => p.edit({ type: 'layout', sheetId: p.sheet.id, patch: { conditional: removeColorScales(p.sheet.layout?.conditional, p.rect) } })}>
          Quitar la escala de la selección
        </button>
      </Card>
      <Card title={`Texto · ${rectLabel(p.rect)}`}>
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

/** The functions offered in «Insertar función», by subject. */
const FUNCTION_GROUPS: { title: string; items: { name: string; help: string }[] }[] = [
  {
    title: 'Básicas',
    items: [
      { name: 'SUMA', help: 'Suma un rango: =SUMA(A1:A10)' },
      { name: 'PROMEDIO', help: 'Promedio: =PROMEDIO(B2:B20)' },
      { name: 'CONTAR', help: 'Cuenta celdas con números' },
      { name: 'MAX', help: 'El valor más grande' },
      { name: 'MIN', help: 'El valor más chico' },
      { name: 'SI', help: '=SI(A1>10; "alto"; "bajo")' },
      { name: 'SUMAR.SI', help: '=SUMAR.SI(B:B; "Acero"; E:E)' },
      { name: 'CONTAR.SI', help: '=CONTAR.SI(G:G; "Activo")' },
      { name: 'BUSCARV', help: '=BUSCARV(valor; A:D; 3; FALSO)' },
      { name: 'REDONDEAR', help: '=REDONDEAR(A1; 2)' },
      { name: 'CONCATENAR', help: 'Une textos' },
      { name: 'HOY', help: 'La fecha de hoy' },
    ],
  },
  {
    title: 'Aritmética y teoría de números',
    items: [
      { name: 'ES.PAR', help: '¿Es par? =ES.PAR(14) → VERDADERO' },
      { name: 'ES.IMPAR', help: '¿Es impar? =ES.IMPAR(7) → VERDADERO' },
      { name: 'ES.PRIMO', help: '¿Es primo? =ES.PRIMO(97) → VERDADERO' },
      { name: 'ES.DIVISIBLE', help: '¿21 es divisible por 7? =ES.DIVISIBLE(21; 7)' },
      { name: 'RESIDUO', help: 'Resto de la división: =RESIDUO(17; 5) → 2' },
      { name: 'COCIENTE', help: 'División entera: =COCIENTE(17; 5) → 3' },
      { name: 'M.C.D', help: 'Máximo común divisor: =M.C.D(12; 18) → 6' },
      { name: 'M.C.M', help: 'Mínimo común múltiplo: =M.C.M(4; 6) → 12' },
      { name: 'FACTORIZAR', help: 'Factores primos: =FACTORIZAR(360) → 2³ · 3² · 5' },
      { name: 'DIVISORES', help: 'Lista de divisores: =DIVISORES(12) → 1, 2, 3, 4, 6, 12' },
      { name: 'NUM.DIVISORES', help: 'Cuántos divisores tiene: τ(n)' },
      { name: 'SUMA.DIVISORES', help: 'Suma de sus divisores: σ(n)' },
      { name: 'ES.PERFECTO', help: '¿Es igual a la suma de sus divisores propios? (6, 28…)' },
      { name: 'SON.COPRIMOS', help: '¿No comparten factores? =SON.COPRIMOS(8; 15)' },
      { name: 'PRIMO.SIGUIENTE', help: 'El primo que sigue: =PRIMO.SIGUIENTE(13) → 17' },
      { name: 'PRIMO.N', help: 'El n-ésimo primo: =PRIMO.N(10) → 29' },
      { name: 'CONTAR.PRIMOS', help: 'Primos hasta n: π(100) = 25' },
      { name: 'PHI.EULER', help: 'Función φ de Euler: coprimos con n hasta n' },
      { name: 'POTENCIA.MOD', help: 'Potencia modular exacta: =POTENCIA.MOD(7; 128; 13)' },
      { name: 'FIBONACCI', help: 'El n-ésimo número de Fibonacci: =FIBONACCI(10) → 55' },
      { name: 'FACT', help: 'Factorial: =FACT(5) → 120' },
      { name: 'COMBINAT', help: 'Combinaciones: =COMBINAT(5; 2) → 10' },
      { name: 'SUMA.DIGITOS', help: 'Suma de las cifras: =SUMA.DIGITOS(1234) → 10' },
    ],
  },
  {
    title: 'Matrices: operaciones',
    items: [
      { name: 'MMULT', help: 'Producto de matrices: =MMULT(A1:B2; D1:D2). El resultado ocupa las celdas de al lado' },
      { name: 'MINVERSA', help: 'Matriz inversa: =MINVERSA(A1:C3)' },
      { name: 'TRANSPONER', help: 'Matriz transpuesta' },
      { name: 'MPOTENCIA', help: 'Potencia de una matriz: =MPOTENCIA(A1:B2; 3) es A·A·A' },
      { name: 'MATRIZ.UNIDAD', help: 'Matriz identidad de n×n: =MATRIZ.UNIDAD(3)' },
      { name: 'SECUENCIA', help: 'Números seguidos: =SECUENCIA(5) es 1…5 en una columna; =SECUENCIA(filas; columnas; inicio; paso)' },
      { name: 'ESCALONADA', help: 'Forma escalonada reducida por filas (Gauss–Jordan)' },
      { name: 'NUCLEO', help: 'Una base del núcleo (espacio nulo), en columnas' },
      { name: 'INDICE', help: 'Un elemento: =INDICE(MMULT(MINVERSA(K); F); 2; 1)' },
      { name: 'A1:B2*2', help: 'Operaciones elemento a elemento: =A1:B2+D1:E2, =A1:B2*10' },
    ],
  },
  {
    title: 'Matrices: propiedades',
    items: [
      { name: 'RANGO.MATRIZ', help: 'Rango: cuántas filas (o columnas) son linealmente independientes' },
      { name: 'NULIDAD', help: 'Dimensión del núcleo: columnas − rango' },
      { name: 'MDETERM', help: 'Determinante: cuánto cambia el volumen; 0 si no es invertible' },
      { name: 'TRAZA', help: 'Suma de la diagonal (= suma de los autovalores)' },
      { name: 'NORMA.MATRIZ', help: 'Norma de Frobenius: raíz de la suma de todos los elementos al cuadrado' },
      { name: 'AUTOVALORES', help: 'Autovalores en una columna, repetidos según su multiplicidad; los complejos como 1+2i' },
      { name: 'AUTOVECTORES', help: 'Autovectores de los autovalores reales, en columnas y de largo 1' },
      { name: 'POLI.CARACTERISTICO', help: 'det(A − λI): coeficientes de mayor a menor grado; con ;VERDADERO, como texto' },
      { name: 'POLI.MINIMAL', help: 'Polinomio mónico de menor grado con m(A) = 0; con ;VERDADERO, como texto' },
      { name: 'FORMA.JORDAN', help: 'Forma de Jordan (real): bloques en la diagonal, con 1 arriba de ella' },
      { name: 'SIGNATURA', help: 'De una matriz simétrica: cuántos autovalores positivos, negativos y nulos' },
      { name: 'ES.SIMETRICA', help: '¿A = Aᵀ? También ES.INVERTIBLE, ES.ORTOGONAL, ES.DIAGONALIZABLE, ES.DEF.POSITIVA' },
    ],
  },
  {
    title: 'Matrices: Gauss y descomposiciones',
    items: [
      { name: 'GAUSS.PASOS', help: 'Eliminación de Gauss paso a paso, con cada operación (F₂ ← F₂ − 3·F₁); con ;VERDADERO sigue hasta la escalonada reducida' },
      { name: 'GAUSS.PASO', help: 'La matriz después de k operaciones: =GAUSS.PASO(A1:C3; 2). GAUSS.OPERACION(A1:C3; 2) dice cuál fue' },
      { name: 'LU', help: 'P·A = L·U: =LU(A) es L; =LU(A; "U") y =LU(A; "P") las otras' },
      { name: 'QR', help: 'A = Q·R: =QR(A) es Q (columnas ortonormales), =QR(A; "R") es R' },
      { name: 'CHOLESKY', help: 'A = L·Lᵀ, para A simétrica y definida positiva' },
      { name: 'SVD', help: 'A = U·Σ·Vᵀ: =SVD(A) es U; =SVD(A; "S") es Σ y =SVD(A; "V") es V' },
      { name: 'VALORES.SINGULARES', help: 'σ₁ ≥ σ₂ ≥ … en una columna: cuánto estira A en cada dirección' },
      { name: 'GRAM.SCHMIDT', help: 'Ortonormaliza las columnas de A (con ;FALSO, solo ortogonales)' },
      { name: 'MINIMOS.CUADRADOS', help: 'El x que hace mínimo ‖A·x − b‖: =MINIMOS.CUADRADOS(A; b)' },
    ],
  },
  {
    title: 'Vectores y Aᵏx',
    items: [
      { name: 'PRODUCTO.ESCALAR', help: 'u·v = u₁v₁ + u₂v₂ + …; vectores en fila o en columna' },
      { name: 'PRODUCTO.VECTORIAL', help: 'u × v, de vectores de 3 componentes: perpendicular a los dos' },
      { name: 'ANGULO.VECTORES', help: 'El ángulo entre u y v, en radianes (con GRADOS, en grados)' },
      { name: 'PROYECCION', help: 'Proyección de b sobre un vector, o sobre el espacio de las columnas de una matriz' },
      { name: 'ITERAR.MATRIZ', help: 'x₀, A·x₀, A²·x₀ … Aᵏ·x₀, una fila por paso: =ITERAR.MATRIZ(A; x₀; 20)' },
      { name: 'ESTADO.ESTACIONARIO', help: 'De una matriz de Markov (columnas que suman 1): el vector que P deja fijo' },
    ],
  },
  {
    title: 'Cónicas y sistemas',
    items: [
      { name: 'TIPO.CONICA', help: 'Qué es la cónica de una matriz 3×3 M ([x y 1]·M·[x y 1]ᵀ = 0): elipse, hipérbola, parábola…' },
      { name: 'CENTRO.CONICA', help: 'El centro (x; y) de la cónica, en una fila; #¡NUM! si es una parábola' },
      { name: 'CONICA.REDUCIDA', help: "La ecuación en sus ejes principales, por ejemplo 2x'² + 8y'² − 8 = 0" },
      { name: 'CLASIFICAR.SISTEMA', help: 'A·x = b por Rouché–Frobenius: compatible determinado, indeterminado o incompatible' },
      { name: 'RESOLVER.SISTEMA', help: 'La solución de A·x = b en una columna (con parámetros libres, la que los pone en 0)' },
    ],
  },
  {
    title: 'Números complejos',
    items: [
      { name: 'CCR', help: 'Coeficiente conjunto real: CCR(a+bi) = a + b, porque a + (bi)/i = a + b' },
      { name: 'COMPLEJO', help: 'COMPLEJO(a; b) escribe a+bi. Los complejos se escriben como en Excel: 3+2i, -i, 0.5-2j' },
      { name: 'IM.REAL', help: 'Parte real; IMAGINARIO da la parte imaginaria' },
      { name: 'IM.ABS', help: 'Módulo |z| = √(a² + b²)' },
      { name: 'IM.ANGULO', help: 'Argumento de z en radianes (con GRADOS, en grados)' },
      { name: 'IM.CONJUGADA', help: 'Conjugado: a − bi' },
      { name: 'IM.SUM', help: 'Suma; también IM.SUSTR, IM.PRODUCT, IM.DIV' },
      { name: 'IM.POT', help: 'Potencia zⁿ (De Moivre); IM.RAIZ2 es la raíz cuadrada principal' },
      { name: 'IM.RAICES', help: 'Las n raíces n-ésimas de z en una columna: los vértices de un polígono regular' },
      { name: 'IM.POLAR', help: 'Forma polar r∠θ° (módulo y argumento en grados)' },
      { name: 'COMPLEJO.POLAR', help: 'De polar a binómica: COMPLEJO.POLAR(r; θ; [VERDADERO si θ está en grados])' },
      { name: 'IM.EXP', help: 'e^z; también IM.LN, IM.SENO, IM.COS' },
    ],
  },
];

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
    p.setChartOn(true);
  };
  return (
    <>
      <CanvasCard {...p} />
      <Card title="Insertar gráfico">
        <button type="button" className="btn-primary" onClick={insert}>
          Insertar gráfico con {single ? 'los datos alrededor' : rectLabel(p.rect)}
        </button>
        <p>
          Seleccioná los datos con sus encabezados. La primera fila con texto da los nombres de las series y la primera
          columna con texto, las categorías. Para X-Y, la primera columna de números es el eje X.
        </p>
        {charts.length > 0 && <Toggle on={p.chartOn} onChange={p.setChartOn}>Mostrar los gráficos de la hoja</Toggle>}
      </Card>
      {active && (
        <Card title={`Editar · ${active.title || `Gráfico ${charts.indexOf(active) + 1}`}`}>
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
          <p>Los gráficos se guardan en la hoja y se actualizan con los datos. Al descargar en .xlsx no viajan (todavía).</p>
        </Card>
      )}
      {charts.length > 1 && (
        <Card title={`Gráficos de ${p.sheet.name} (${charts.length})`}>
          <div className="row">
            {charts.map((c, i) => (
              <button key={c.id} type="button" className="pill" aria-pressed={c.id === active?.id} onClick={() => { p.setChartId(c.id); p.setChartOn(true); }}>
                {c.title || `Gráfico ${i + 1}`}
              </button>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

export function ConectarPanel(p: PanelProps) {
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
        <p>Automático sigue la configuración de tu computadora. También podés cambiarlo con el botón de abajo del menú.</p>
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
      <Card title="Fuente de las celdas">
        <FontSelect id="view-font" value={p.show.cellFont} emptyLabel="La del archivo" onChange={(v) => p.setShow({ ...p.show, cellFont: v })} />
        <p>Solo cambia cómo ves las celdas sin fuente propia; el archivo no cambia. Para darle una fuente a celdas concretas, usá Formato.</p>
      </Card>
      <Card title="Qué mostrar">
        <Toggle on={p.show.toolbar} onChange={(v) => p.setShow({ ...p.show, toolbar: v })}>Barra de herramientas</Toggle>
        <Toggle on={p.show.colHeads} onChange={(v) => p.setShow({ ...p.show, colHeads: v })}>Letras de columna</Toggle>
        <Toggle on={p.show.rowHeads} onChange={(v) => p.setShow({ ...p.show, rowHeads: v })}>Números de fila</Toggle>
        <Toggle on={p.show.formulas} onChange={(v) => p.setShow({ ...p.show, formulas: v })}>Fórmulas en celdas</Toggle>
        <Toggle on={p.show.compact} onChange={(v) => p.setShow({ ...p.show, compact: v })}>Filas más bajas</Toggle>
        <Toggle on={p.show.matrices} onChange={(v) => p.setShow({ ...p.show, matrices: v })}>Corchetes en las matrices</Toggle>
      </Card>
      <Card title="Más espacio para la hoja">
        <p>Hacé clic otra vez en el modo abierto del menú de la izquierda para ocultar este panel.</p>
      </Card>
    </>
  );
}

/** A font picker grouped like the library; each option is drawn in its own font. */
export function FontSelect({ value, onChange, emptyLabel, id }: { value: string; onChange(v: string): void; emptyLabel: string; id: string }) {
  useEffect(() => FONTS.forEach((f) => ensureFont(f.family)), []);
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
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
      <Card title={`Variable · ${p.activeKey}`}>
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
            <button key={n} type="button" className="pill" aria-pressed={p.eqDepth === n} onClick={() => p.setEqDepth(n)}>{n}</button>
          ))}
        </div>
        <p>Desde la celda elegida hacia las fórmulas que la alimentan. Clic en una ecuación lleva a su celda.</p>
      </Card>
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
            {PRODUCER_COLORS.map((c, i) => {
              const id = p.eqLines.byColor[i] ?? LINE_STYLES[i].id;
              const dash = LINE_STYLES.find((l) => l.id === id)?.dash ?? '';
              return (
                <div key={c.light} className="line-row">
                  <span className="swatch" style={{ background: p.theme === 'light' ? c.light : c.dark }} title={c.name} />
                  <select
                    aria-label={`Línea para el color ${c.name}`}
                    value={id}
                    onChange={(e) => p.setEqLines({ ...p.eqLines, byColor: PRODUCER_COLORS.map((_, j) => (j === i ? e.target.value : p.eqLines.byColor[j] ?? LINE_STYLES[j].id)) })}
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
      <Card title="Revisar la planilla">
        <button type="button" className="btn-primary" onClick={p.runAudit}>{p.findings ? 'Volver a revisar' : 'Buscar defectos'}</button>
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
        dashes: edgeDashes(p.eqLines),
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
        filas, sus vectores columna. Con clic derecho en el lienzo elegís dónde verlo: flotando, como carta a la derecha, en
        el panel derecho o en una pestaña.
      </p>
      {canvases.length > 0 && (
        <div className="list">
          {canvases.map((c, i) => (
            <div key={c.id} className="row">
              <button type="button" className="pill" onClick={() => p.showCanvas(c)} title={c.closed ? 'Abrir' : 'Mostrar'}>
                {c.title || `Lienzo ${i + 1}`}
              </button>
              <span className="hint">{c.closed ? 'cerrado' : CANVAS_PLACES.find((x) => x.id === c.place)?.label.toLowerCase()}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
