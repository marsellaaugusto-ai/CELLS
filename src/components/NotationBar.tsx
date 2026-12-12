import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Sheet, Workbook } from '../model/types';
import type { Computed } from '../engine/evaluate';
import type { Spills } from '../engine/spill';
import type { Edit } from '../state/workbook';
import { notationOf, type Level, type VarStyle } from '../notation/notation';
import type { LineName } from '../notation/naming';
import { MathTex } from './MathTex';
import { ContextMenu } from './ContextMenu';
import type { UnitResult } from '../units/infer';
import { plainer } from '../units/units';

// The strip under the formula bar that shows the active cell's formula as math, at three
// levels: Celdas (E10 = C10 · D10), Nombres (Total_i = Cantidad_i · Precio_i) and Matemática
// (what a copied formula approximates: ∇²T ≈ 0, dy/dx…, marked as an interpretation).
// Hovering a symbol lights up its cells; right click renames it or confirms a proposed name.

export const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'cells', label: 'Celdas', hint: 'La fórmula tal cual, con las direcciones de las celdas' },
  { id: 'names', label: 'Nombres', hint: 'Con nombres de variables y los índices i (filas) y j (columnas) de las fórmulas copiadas' },
  { id: 'math', label: 'Matemática', hint: 'Lo que aproxima la fórmula copiada (derivadas, Laplace, integrales…), marcado como interpretación' },
];

const VAR_STYLES: { id: VarStyle; label: string; hint: string }[] = [
  { id: 'names', label: 'Por nombre', hint: 'Cada variable con su nombre: Cantidad_i' },
  { id: 'cells', label: 'Por celda', hint: 'Cada variable con su columna, fila o bloque de Excel: C_i' },
];

export interface Highlight {
  sheetId: string;
  keys: string[];
}

/** At most this many break cells are listed one by one; the rest are only marked on the sheet. */
const MAX_BREAK_PILLS = 6;

export function NotationBar({ wb, computed, spills, sheet, cellKey, level, setLevel, vars, setVars, edit, onHighlight, onBreaks, goTo, units }: {
  wb: Workbook;
  computed: Computed;
  /** Matrices that spilled, so a cell that spills one is written as that matrix. */
  spills?: Spills;
  sheet: Sheet;
  cellKey: string;
  level: Level;
  setLevel(level: Level): void;
  vars: VarStyle;
  setVars(v: VarStyle): void;
  edit(e: Edit): void;
  onHighlight(h: Highlight | null): void;
  /** The cells that break the pattern of the active cell's block, to mark them in the sheet. */
  onBreaks(keys: string[]): void;
  goTo(key: string): void;
  /** The book's units, when it has any (see units/infer.ts). */
  units?: UnitResult | null;
}) {
  const n = useMemo(() => notationOf(wb, computed, sheet, cellKey, level, { vars, spill: spills?.[sheet.id]?.[cellKey] }), [wb, computed, spills, sheet, cellKey, level, vars]);
  const [menu, setMenu] = useState<{ x: number; y: number; name: LineName | undefined } | null>(null);
  const [renaming, setRenaming] = useState<LineName | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const breaks = n?.block?.breaks ?? [];
  const breaksKey = breaks.join(',');
  const fixedShare = (keys: string[]) => keys.filter((k) => !sheet.cells[k]?.raw?.startsWith('=')).length / keys.length;
  useEffect(() => onBreaks(breaksKey ? breaksKey.split(',') : []), [breaksKey, onBreaks]);

  const confirm = (names: LineName[]) => {
    for (const name of names) edit({ type: 'setVar', id: name.varId, def: { symbol: name.symbol!, label: name.label } });
  };
  const hover = (i: number | null) => {
    const s = i === null || !n ? null : n.symbols[i];
    onHighlight(s ? { sheetId: s.sheetId, keys: s.keys } : null);
  };
  const openMenu = (i: number, x: number, y: number) => setMenu({ x, y, name: n?.symbols[i]?.name });
  // While it's open the bar only grows: going from a formula to a plain cell must not make the
  // sheet below jump up (and under the pointer, in the middle of a drag).
  const box = useRef<HTMLDivElement>(null);
  const [tallest, setTallest] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTallest((t) => Math.max(t, el.offsetHeight)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="notation" aria-label="Notación matemática" ref={box} style={tallest ? { minHeight: tallest } : undefined}>
      <div className="nt-head">
        <Seg label="Nivel de notación" options={LEVELS} value={level} onChange={setLevel} />
        {level !== 'cells' && <Seg label="Variables" prefix="Variables:" options={VAR_STYLES} value={vars} onChange={setVars} />}
        {n?.indexNote && <span className="nt-note">{n.indexNote}</span>}
      </div>

      {n?.interpretation && (
        <p className="nt-interpretation">
          <span className="nt-badge" title="Cells reconoció este patrón en las fórmulas copiadas. La fórmula real está debajo.">≈ interpretado</span>
          <b>{n.interpretation.title}.</b> {n.interpretation.detail}
        </p>
      )}

      {n ? (
        <MathTex className="nt-math" tex={n.tex} onSymbol={hover} onSymbolMenu={openMenu} />
      ) : (
        <p className="nt-empty">
          {sheet.cells[cellKey]?.raw?.startsWith('=') ? 'Cells no pudo leer esta fórmula.' : 'Elegí una celda con fórmula para verla escrita como matemática.'}
        </p>
      )}

      {n && <UnitLine units={units} sheetId={sheet.id} cellKey={cellKey} value={computed[sheet.id]?.[cellKey]} />}

      {n?.discrete && (
        <div className="nt-discrete">
          <span>En las celdas:</span>
          <MathTex tex={n.discrete} onSymbol={hover} onSymbolMenu={openMenu} />
        </div>
      )}
      {n && level === 'math' && !n.interpretation && (
        <p className="nt-empty">
          {n.block
            ? 'No reconozco un patrón conocido en esta fórmula copiada: se muestra con nombres.'
            : 'Esta fórmula no está copiada en otras celdas: sin un bloque no hay derivadas ni sumas que reconocer. Se muestra con nombres.'}
        </p>
      )}

      {breaks.length > 0 && (
        <p className="nt-breaks">
          <span>
            ⚠ Rompe{breaks.length === 1 ? '' : 'n'} el patrón de la fórmula copiada
            {breaks.length > MAX_BREAK_PILLS && fixedShare(breaks) > 0.8
              ? ` (${breaks.length} celdas, casi todas con un número fijo: puede ser un obstáculo o una condición de borde)`
              : ''}
            :
          </span>
          {breaks.slice(0, MAX_BREAK_PILLS).map((k) => (
            <button key={k} type="button" className="pill" title="Ir a la celda" onClick={() => goTo(k)}>
              {k} · {sheet.cells[k]?.raw?.startsWith('=') ? 'fórmula distinta' : 'número escrito a mano'}
            </button>
          ))}
          {breaks.length > MAX_BREAK_PILLS && <span>y {breaks.length - MAX_BREAK_PILLS} más (marcadas en rojo en la hoja).</span>}
        </p>
      )}

      {n && n.proposed.length > 0 && (
        <p className="nt-proposals">
          <span>Nombres leídos de los encabezados, sin confirmar: </span>
          {n.proposed.map((p, i) => (
            <span key={p.varId}>
              {i > 0 && ' · '}
              <b className="mono">{p.symbol}</b> <small>({p.scope})</small>
            </span>
          ))}
          <button type="button" className="pill" onClick={() => confirm(n.proposed)}>
            Confirmar {n.proposed.length === 1 ? 'el nombre' : 'todos'}
          </button>
          <small> o clic derecho en un símbolo para cambiarlo.</small>
        </p>
      )}

      {n && n.unnamed.length > 0 && (
        <p className="nt-proposals">
          <span>Sin nombre todavía: </span>
          {n.unnamed.map((u, i) => (
            <span key={u.varId}>
              {i > 0 && ' · '}
              <button type="button" className="link-btn" onClick={() => setRenaming(u)}>{u.scope}</button>
            </span>
          ))}
          <small> — tocá uno (o clic derecho en su símbolo) para ponerle nombre.</small>
        </p>
      )}

      {renaming && <RenameForm name={renaming} onCancel={() => setRenaming(null)} onSave={(def) => {
        edit({ type: 'setVar', id: renaming.varId, def });
        setRenaming(null);
      }} />}

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={closeMenu}>
          {menu.name ? (
            <>
              <div className="ctx-title">{menu.name.scope}</div>
              {menu.name.status === 'proposed' && <button type="button" onClick={() => confirm([menu.name!])}>Confirmar «{menu.name.symbol}»</button>}
              <button type="button" onClick={() => setRenaming(menu.name!)}>{menu.name.status === 'address' ? 'Ponerle nombre…' : 'Cambiar el nombre…'}</button>
              {menu.name.status === 'confirmed' && (
                <button type="button" className="ctx-quiet" onClick={() => edit({ type: 'setVar', id: menu.name!.varId, def: null })}>
                  Volver al nombre automático
                </button>
              )}
            </>
          ) : (
            <button type="button" onClick={() => setLevel('names')}>Ver con nombres para cambiarlo</button>
          )}
        </ContextMenu>
      )}
    </div>
  );
}

/** A small form to name a column, a row, a block or a cell. */
function RenameForm({ name, onSave, onCancel }: { name: LineName; onSave(def: { symbol: string; label?: string }): void; onCancel(): void }) {
  const [symbol, setSymbol] = useState(name.symbol ?? '');
  const [label, setLabel] = useState(name.label ?? '');
  return (
    <form
      className="nt-rename"
      onSubmit={(e) => {
        e.preventDefault();
        if (symbol.trim()) onSave({ symbol: symbol.trim(), label: label.trim() || undefined });
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <span>Nombre {name.scope.startsWith('bloque') ? 'del' : 'de la'} {name.scope}</span>
      <input className="field mono" autoFocus aria-label="Símbolo" placeholder="T, Precio, K_zt, alfa…" value={symbol} onChange={(e) => setSymbol(e.target.value)} />
      <input className="field" aria-label="Qué es" placeholder="Qué es (opcional)" value={label} onChange={(e) => setLabel(e.target.value)} />
      <button type="submit" className="btn-primary" disabled={!symbol.trim()}>Guardar</button>
      <button type="button" className="pill" onClick={onCancel}>Cancelar</button>
    </form>
  );
}

/** A row of exclusive choices (the app's segmented control). */
function Seg<T extends string>({ label, prefix, options, value, onChange }: {
  label: string;
  prefix?: string;
  options: { id: T; label: string; hint: string }[];
  value: T;
  onChange(v: T): void;
}) {
  return (
    <span className="nt-seg-wrap">
      {prefix && <span className="nt-note">{prefix}</span>}
      <span className="seg" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} type="button" role="radio" className={value === o.id ? 'on' : undefined} aria-checked={value === o.id} title={o.hint} onClick={() => onChange(o.id)}>
            {o.label}
          </button>
        ))}
      </span>
    </span>
  );
}

/** The result's unit under the formula, read in its quantity's SI unit, and what's wrong with the units. */
function UnitLine({ units, sheetId, cellKey, value }: { units?: UnitResult | null; sheetId: string; cellKey: string; value: unknown }) {
  // A unit only read from the header isn't announced as the result's: it's a guess.
  const found = units?.units[sheetId]?.[cellKey];
  const u = found?.fromHeader ? undefined : found;
  const issue = units?.issues[sheetId]?.[cellKey];
  if (!u && !issue) return null;
  const easy = u && typeof value === 'number' ? plainer(value, u) : null;
  return (
    <p className={`nt-units${issue ? ' bad' : ''}`}>
      {u && (
        <span>
          Unidad del resultado: <b>{u.label}</b>
          {easy && <> (= {easy})</>}
        </span>
      )}
      {issue && <span>⚠ {issue}</span>}
    </p>
  );
}
