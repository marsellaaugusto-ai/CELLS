import { useEffect, useMemo, useRef, useState } from 'react';
import { findCells, replaceIn, type FindOptions } from '../model/find';
import type { Sheet, Value } from '../model/types';

// Buscar y reemplazar (Ctrl+F, Ctrl+H), as a bar over the sheet: the matches are walked with
// Enter / Mayús+Enter, and Reemplazar todo is one undo step.

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  /** Opens with the replace row (Ctrl+H). */
  replace: boolean;
  goTo(key: string): void;
  setCell(key: string, raw: string): void;
  notify(text: string): void;
  onClose(): void;
  /** Told the matches and which one is shown, so the sheet can frame them. */
  onHits?(hits: string[], current: number): void;
}

export function FindBar({ sheet, values, replace: withReplace, goTo, setCell, notify, onClose, onHits }: Props) {
  const [query, setQuery] = useState('');
  const [by, setBy] = useState('');
  const [showReplace, setShowReplace] = useState(withReplace);
  const [o, setO] = useState<FindOptions>({});
  const [at, setAt] = useState(0);
  const [walked, setWalked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setShowReplace((s) => s || withReplace), [withReplace]);
  useEffect(() => input.current?.select(), [withReplace]);
  // Replacing works on what was typed, so it searches there too.
  const opts = showReplace ? { ...o, inFormulas: true } : o;
  const hits = useMemo(() => findCells(sheet, values, query, opts), [sheet, values, query, opts.matchCase, opts.wholeCell, opts.inFormulas]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = hits.length ? Math.min(at, hits.length - 1) : -1;
  useEffect(() => onHits?.(hits, walked ? cur : -1), [hits, cur, walked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onHits?.([], -1), []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (i: number) => {
    if (!hits.length) return;
    const n = (i + hits.length) % hits.length;
    setAt(n);
    setWalked(true);
    goTo(hits[n]);
  };
  const replaceOne = () => {
    if (cur < 0) return;
    const key = hits[cur];
    const raw = sheet.cells[key]?.raw;
    if (raw === undefined) return go(cur + 1);
    setCell(key, replaceIn(raw, query, by, opts));
    goTo(key);
  };
  const replaceAll = () => {
    let n = 0;
    for (const key of hits) {
      const raw = sheet.cells[key]?.raw;
      if (raw === undefined) continue;
      const next = replaceIn(raw, query, by, opts);
      if (next !== raw) {
        setCell(key, next);
        n++;
      }
    }
    notify(n ? `Se reemplazaron ${n === 1 ? '1 celda' : `${n} celdas`}.` : 'No hay nada para reemplazar.');
  };
  const flag = (k: keyof FindOptions, label: string) => (
    <label className="find-flag">
      <input type="checkbox" checked={!!o[k]} onChange={(e) => setO({ ...o, [k]: e.target.checked })} /> {label}
    </label>
  );

  return (
    <div className="find-bar" role="search" aria-label="Buscar en la hoja" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="find-row">
        <input
          ref={input}
          autoFocus
          className="field"
          aria-label="Buscar"
          placeholder="Buscar en la hoja"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
            setWalked(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              // The first Enter shows the first match; the next ones walk on.
              go(!walked ? (e.shiftKey ? -1 : 0) : cur + (e.shiftKey ? -1 : 1));
            }
          }}
        />
        <span className="find-count" aria-live="polite">{query ? (hits.length ? `${cur + 1} de ${hits.length}` : 'Sin resultados') : ''}</span>
        <button type="button" className="tool" aria-label="Anterior" title="Anterior (Mayús+Enter)" disabled={!hits.length} onClick={() => go(cur - 1)}>↑</button>
        <button type="button" className="tool" aria-label="Siguiente" title="Siguiente (Enter)" disabled={!hits.length} onClick={() => go(cur + 1)}>↓</button>
        <button type="button" className="tool" aria-pressed={showReplace} title="Reemplazar (Ctrl+H)" onClick={() => setShowReplace(!showReplace)}>Reemplazar…</button>
        <button type="button" className="tool" aria-label="Cerrar la búsqueda" title="Cerrar (Esc)" onClick={onClose}>×</button>
      </div>
      {showReplace && (
        <div className="find-row">
          <input className="field" aria-label="Reemplazar con" placeholder="Reemplazar con" value={by} onChange={(e) => setBy(e.target.value)} />
          <button type="button" className="pill" disabled={!hits.length} onClick={replaceOne}>Reemplazar</button>
          <button type="button" className="pill" disabled={!hits.length} onClick={replaceAll}>Reemplazar todo</button>
        </div>
      )}
      <div className="find-row find-flags">
        {flag('matchCase', 'Mayúsculas y minúsculas')}
        {flag('wholeCell', 'Celda completa')}
        {!showReplace && flag('inFormulas', 'Buscar en fórmulas')}
      </div>
    </div>
  );
}
