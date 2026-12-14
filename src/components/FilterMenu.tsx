import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BLANKS, cellText, columnChoices, type AutoFilter } from '../model/autoFilter';
import { colName } from '../model/address';
import type { Sheet, Value } from '../model/types';

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  filter: AutoFilter;
  /** The column whose ▾ was pressed. */
  c: number;
  /** Where to open it (under the button), in screen pixels. */
  x: number;
  y: number;
  /** Aceptar: the values this column now hides. */
  apply(hide: string[]): void;
  sort(desc: boolean): void;
  onClose(): void;
}

/** A header's filter: sort the rows by this column, or tick the values whose rows are seen. */
export function FilterMenu({ sheet, values, filter, c, x, y, apply, sort, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const all = useRef<HTMLInputElement>(null);
  const choices = useMemo(() => columnChoices(sheet, values, filter, c), [sheet, values, filter, c]);
  const [on, setOn] = useState(() => new Map(choices.map((ch) => [ch.text, ch.on])));
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState({ left: x, top: y });
  const head = cellText(sheet, values, filter.ref.r0, c) || `columna ${colName(c)}`;

  const q = query.trim().toLocaleLowerCase('es');
  const shown = q ? choices.filter((ch) => (ch.text || BLANKS).toLocaleLowerCase('es').includes(q)) : choices;
  const ticked = shown.filter((ch) => on.get(ch.text)).length;
  useEffect(() => {
    if (all.current) all.current.indeterminate = ticked > 0 && ticked < shown.length;
  }, [ticked, shown.length]);

  useEffect(() => {
    const el = ref.current;
    if (el) {
      // It follows the app's size (CSS zoom), so its place is in its own zoomed pixels.
      const z = parseFloat(getComputedStyle(el).zoom) || 1;
      const r = el.getBoundingClientRect();
      setPos({ left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)) / z, top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) / z });
    }
    search.current?.focus({ preventScroll: true });
    const down = (e: Event) => !el?.contains(e.target as Node) && onClose();
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('resize', onClose);
    };
  }, [x, y, onClose]);

  const setAll = (v: boolean) => setOn((m) => new Map([...m, ...shown.map((ch) => [ch.text, v] as const)]));
  const accept = () => {
    const listed = new Set(choices.map((ch) => ch.text));
    // Values the other columns leave out aren't listed: what this column hid of them stays hidden.
    const before = (filter.cols?.[c]?.hide ?? []).filter((t) => !listed.has(t));
    apply([...choices.filter((ch) => !on.get(ch.text)).map((ch) => ch.text), ...before]);
    onClose();
  };
  const nothing = choices.every((ch) => !on.get(ch.text));

  return createPortal(
    <div
      ref={ref}
      className="ctx-menu af-menu"
      role="dialog"
      aria-label={`Filtro de ${head}`}
      style={pos}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && !nothing) accept();
      }}
    >
      <div className="ctx-title">Filtro de {head}</div>
      <button type="button" onClick={() => { sort(false); onClose(); }}>Ordenar de A a Z</button>
      <button type="button" onClick={() => { sort(true); onClose(); }}>Ordenar de Z a A</button>
      <hr />
      <input ref={search} type="search" className="af-search" placeholder="Buscar" aria-label="Buscar valores" value={query} onChange={(e) => setQuery(e.target.value)} />
      <label className="af-item af-all">
        <input ref={all} type="checkbox" checked={shown.length > 0 && ticked === shown.length} onChange={(e) => setAll(e.target.checked)} />
        {q ? 'Seleccionar los encontrados' : 'Seleccionar todo'}
      </label>
      <div className="af-list" role="group" aria-label="Valores">
        {shown.map((ch) => (
          <label key={ch.text} className="af-item">
            <input type="checkbox" checked={!!on.get(ch.text)} onChange={(e) => setOn((m) => new Map(m).set(ch.text, e.target.checked))} />
            <span className={ch.text ? undefined : 'af-blank'}>{ch.text || BLANKS}</span>
            <span className="af-count">{ch.count}</span>
          </label>
        ))}
        {!shown.length && <p className="af-none">Ningún valor coincide.</p>}
      </div>
      {nothing && <p className="af-none" role="status">Tildá al menos un valor.</p>}
      <div className="af-actions">
        <button type="button" onClick={onClose}>Cancelar</button>
        <button type="button" className="primary" disabled={nothing} onClick={accept}>Aceptar</button>
      </div>
    </div>,
    document.body,
  );
}
