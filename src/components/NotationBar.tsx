import { useCallback, useMemo, useState } from 'react';
import type { Sheet, Workbook } from '../model/types';
import type { Computed } from '../engine/evaluate';
import type { Edit } from '../state/workbook';
import { notationOf, type Level } from '../notation/notation';
import type { LineName } from '../notation/naming';
import { MathTex } from './MathTex';
import { ContextMenu } from './ContextMenu';

// The strip under the formula bar that shows the active cell's formula as math.
// Two levels: Celdas (E10 = C10 · D10) and Nombres (Total_i = Cantidad_i · Precio_i).
// Hovering a symbol lights up its cells; right click renames it or confirms a proposed name.

export const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'cells', label: 'Celdas', hint: 'La fórmula tal cual, con las direcciones de las celdas' },
  { id: 'names', label: 'Nombres', hint: 'Con nombres de variables y los índices i (filas) y j (columnas) de las fórmulas copiadas' },
];

export interface Highlight {
  sheetId: string;
  keys: string[];
}

export function NotationBar({ wb, computed, sheet, cellKey, level, setLevel, edit, onHighlight }: {
  wb: Workbook;
  computed: Computed;
  sheet: Sheet;
  cellKey: string;
  level: Level;
  setLevel(level: Level): void;
  edit(e: Edit): void;
  onHighlight(h: Highlight | null): void;
}) {
  const n = useMemo(() => notationOf(wb, computed, sheet, cellKey, level), [wb, computed, sheet, cellKey, level]);
  const [menu, setMenu] = useState<{ x: number; y: number; name: LineName | undefined } | null>(null);
  const [renaming, setRenaming] = useState<LineName | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const confirm = (names: LineName[]) => {
    for (const name of names) edit({ type: 'setVar', id: name.varId, def: { symbol: name.symbol!, label: name.label } });
  };

  return (
    <div className="notation" aria-label="Notación matemática">
      <div className="nt-head">
        <span className="seg" role="radiogroup" aria-label="Nivel de notación">
          {LEVELS.map((l) => (
            <button key={l.id} type="button" role="radio" className={level === l.id ? 'on' : undefined} aria-checked={level === l.id} title={l.hint} onClick={() => setLevel(l.id)}>
              {l.label}
            </button>
          ))}
        </span>
        {n?.indexNote && <span className="nt-note">{n.indexNote}</span>}
      </div>

      {n ? (
        <MathTex
          className="nt-math"
          tex={n.tex}
          onSymbol={(i) => {
            const s = i === null ? null : n.symbols[i];
            onHighlight(s ? { sheetId: s.sheetId, keys: s.keys } : null);
          }}
          onSymbolMenu={(i, x, y) => setMenu({ x, y, name: n.symbols[i]?.name })}
        />
      ) : (
        <p className="nt-empty">
          {sheet.cells[cellKey]?.raw?.startsWith('=') ? 'Cells no pudo leer esta fórmula.' : 'Elegí una celda con fórmula para verla escrita como matemática.'}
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
