import { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_FUNCTIONS, FUNCTION_GROUPS, plain, type FunctionInfo } from '../engine/functionCatalog';
import { evaluateWorkbook } from '../engine/evaluate';
import { fitGeneral, formatValue } from '../engine/format';
import { isError, type Sheet, type Workbook } from '../model/types';

// Insertar función (the fx button, Mayús+F3): find a function by name or by what it does, fill
// in its arguments one per box, see the result, and write it in the active cell.

interface Props {
  wb: Workbook;
  sheet: Sheet;
  activeKey: string;
  /** The selection as a range ("A1:B5"), offered for the first argument. */
  selection: string;
  onInsert(raw: string): void;
  onClose(): void;
}

/** "tasa; períodos; [valor_final]; …" → the boxes to show: name, optional, repeats. */
export function argBoxes(sig: string | undefined): { label: string; optional: boolean }[] {
  if (!sig) return [{ label: 'argumentos', optional: true }];
  return sig
    .split(';')
    .map((a) => a.trim())
    .filter((a) => a && a !== '…' && a !== '...')
    .map((a) => ({ label: a.replace(/^\[|\]$/g, ''), optional: a.startsWith('[') }));
}

/** The formula from the boxes; empty optional boxes at the end are left out. */
export function buildCall(name: string, args: string[]): string {
  const used = [...args];
  while (used.length && !used[used.length - 1].trim()) used.pop();
  return `=${name}(${used.map((a) => a.trim()).join('; ')})`;
}

const LIMIT_PREVIEW = 20000;

export function InsertFunction({ wb, sheet, activeKey, selection, onInsert, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [picked, setPicked] = useState<FunctionInfo | null>(null);
  const [args, setArgs] = useState<string[]>([]);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => search.current?.focus({ preventScroll: true }), []);

  const list = useMemo(() => {
    const q = plain(query.trim());
    const inGroup = group ? new Set(FUNCTION_GROUPS.find((g) => g.title === group)?.items.map((i) => plain(i.name))) : null;
    return ALL_FUNCTIONS.filter((f) => (!inGroup || inGroup.has(plain(f.name))) && (!q || plain(f.name).includes(q) || plain(f.help ?? '').includes(q))).slice(0, 200);
  }, [query, group]);

  const pick = (f: FunctionInfo) => {
    setPicked(f);
    const boxes = argBoxes(f.args);
    // A selected block goes in the first box, as Excel proposes the range next to the cell.
    setArgs(boxes.map((_, i) => (i === 0 && selection.includes(':') ? selection : '')));
  };

  const formula = picked ? buildCall(picked.name, args) : '';
  // The result, calculated on a copy of the book with the formula in the cell (a moment after typing).
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!formula) return setPreview('');
    const size = wb.sheets.reduce((n, s) => n + Object.keys(s.cells).length, 0);
    if (size > LIMIT_PREVIEW) return setPreview('');
    const t = window.setTimeout(() => {
      try {
        const copy: Workbook = { ...wb, sheets: wb.sheets.map((s) => (s.id === sheet.id ? { ...s, cells: { ...s.cells, [activeKey]: { ...s.cells[activeKey], raw: formula } } } : s)) };
        const v = evaluateWorkbook(copy).values[sheet.id]?.[activeKey] ?? null;
        const fmt = sheet.cells[activeKey]?.fmt;
        setPreview(v === null ? '' : isError(v) ? v.error : typeof v === 'number' && !fmt?.numFmt && !fmt?.numFmtCode ? fitGeneral(v, 12) : formatValue(v, fmt));
      } catch {
        setPreview('');
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [formula, wb, sheet, activeKey]);

  const boxes = picked ? argBoxes(picked.args) : [];
  return (
    <div className="welcome-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="welcome insert-fn" role="dialog" aria-modal="true" aria-label="Insertar función">
        <h2>Insertar función en {activeKey}</h2>
        {!picked ? (
          <>
            <div className="insert-fn-search">
              <input
                ref={search}
                className="field"
                aria-label="Buscar una función"
                placeholder="Nombre o lo que hace: «promedio», «cuota», «primo»…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && list[0] && pick(list[0])}
              />
              <select className="field" aria-label="Categoría" value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="">Todas</option>
                {FUNCTION_GROUPS.map((g) => (
                  <option key={g.title} value={g.title}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="insert-fn-list" role="listbox" aria-label="Funciones">
              {list.map((f) => (
                <button key={f.name} type="button" role="option" aria-selected={false} className="insert-fn-item" onClick={() => pick(f)}>
                  <span className="fx-name">{f.name}</span>
                  {f.args && <span className="fx-args">({f.args})</span>}
                  {f.help && <span className="fx-help">{f.help}</span>}
                </button>
              ))}
              {!list.length && <p className="muted">No hay funciones con ese nombre.</p>}
            </div>
          </>
        ) : (
          <>
            <p className="insert-fn-about">
              <span className="fx-name">{picked.name}</span> {picked.help ?? ''}
            </p>
            <div className="insert-fn-args">
              {boxes.map((b, i) => (
                <label key={i}>
                  <span>
                    {b.label}
                    {b.optional && <small> (opcional)</small>}
                  </span>
                  <input
                    className="field mono"
                    autoFocus={i === 0}
                    aria-label={b.label}
                    value={args[i] ?? ''}
                    placeholder={b.optional ? '' : 'una celda, un rango o un valor'}
                    onChange={(e) => setArgs(args.map((a, j) => (j === i ? e.target.value : a)))}
                    onKeyDown={(e) => e.key === 'Enter' && onInsert(formula)}
                  />
                </label>
              ))}
            </div>
            <p className="insert-fn-formula">
              <span className="mono">{formula}</span>
              {preview && (
                <>
                  {' '}
                  → <b>{preview}</b>
                </>
              )}
            </p>
            <div className="row insert-fn-actions">
              <button type="button" className="pill" onClick={() => setPicked(null)}>
                ← Otra función
              </button>
              <button type="button" className="btn-primary" onClick={() => onInsert(formula)}>
                Insertar
              </button>
            </div>
          </>
        )}
        <button type="button" className="tool insert-fn-close" aria-label="Cerrar" onClick={onClose}>
          ×
        </button>
      </div>
    </div>
  );
}
