import { useEffect, useState } from 'react';
import { rectLabel, type Rect } from '../model/address';
import { isError, type Sheet, type Value, type Workbook, type WorkbookSummary } from '../model/types';
import { linkLabel, type LinkValue } from '../links/catalog';
import { absoluteRef, validName } from '../links/read';
import type { LinksState } from '../links/useLinks';
import { when } from '../quotes/describe';
import type { Edit } from '../state/workbook';
import { notify } from './Notices';
import { Card } from './ui';

// Datos → Libros enlazados: ENLACE brings a value (or a block) of another of your books and
// keeps it up to date when that book is saved. Here: writing one, seeing where each came from,
// freezing it, and naming this book's cells so other books can use them.

interface Props {
  wb: Workbook;
  sheet: Sheet;
  rect: Rect;
  asked: Map<string, Set<string>> | undefined;
  links: LinksState;
  /** The books of this store, when the links haven't listed them yet. */
  books: WorkbookSummary[];
  activeKey: string;
  edit(e: Edit): void;
  put(raw: string): void;
  goTo(sheetId: string, key: string): void;
  loadBook(id: string): Promise<Workbook | null>;
}

const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;

function preview(v: LinkValue): string {
  if (!v.rows.length) return '—';
  if (v.rows.length === 1 && v.rows[0].length === 1) {
    const x: Value = v.rows[0][0];
    if (x === null) return '(vacía)';
    if (isError(x)) return x.error;
    return typeof x === 'number' ? x.toLocaleString('es-AR', { maximumFractionDigits: 4 }) : String(x);
  }
  return `${v.rows.length} × ${v.rows[0].length}`;
}

export function LinksCard({ wb, sheet, rect, asked, links, books, activeKey, edit, put, goTo, loadBook }: Props) {
  const others = (links.books ?? books).filter((b) => b.id !== wb.id);
  const [bookId, setBookId] = useState('');
  const [names, setNames] = useState<string[] | null>(null);
  const [target, setTarget] = useState('');
  const [newName, setNewName] = useState('');
  const chosen = others.find((b) => b.id === bookId) ?? others[0];

  useEffect(() => {
    setNames(null);
    if (!chosen) return;
    let gone = false;
    loadBook(chosen.id).then((other) => {
      if (gone) return;
      const list = Object.keys(other?.names ?? {}).sort((a, b) => a.localeCompare(b));
      setNames(list);
      setTarget(list[0] ?? 'A1');
    });
    return () => {
      gone = true;
    };
  }, [chosen?.id, loadBook]);

  const kept = wb.links ?? {};
  const keys = [...new Set([...(asked?.keys() ?? []), ...Object.keys(kept)])].sort();
  const used = keys.filter((k) => asked?.has(k));
  const unused = keys.filter((k) => !asked?.has(k));
  const sheetName = (id: string) => wb.sheets.find((s) => s.id === id)?.name ?? '';
  const ownNames = Object.entries(wb.names ?? {}).sort(([a], [b]) => a.localeCompare(b));

  const row = (k: string) => {
    const v = kept[k];
    const cells = [...(asked?.get(k) ?? [])];
    return (
      <li key={k} className="source-row">
        <div className="source-main">
          <span className="source-name">{linkLabel(k, v)}</span>
          <span className="source-value">{v ? preview(v) : links.busy ? 'Leyendo…' : '—'}</span>
        </div>
        <div className="source-meta">
          {v?.error ? <span className="bad">{v.error}</span> : v ? <span>guardado {when(v.at)}</span> : null}
          {v?.frozen && <span className="source-frozen">Congelado</span>}
          {cells.slice(0, 3).map((id) => {
            const [sheetId, key] = [id.slice(0, id.indexOf('!')), id.slice(id.indexOf('!') + 1)];
            return (
              <button key={id} type="button" className="link" onClick={() => goTo(sheetId, key)}>
                {wb.sheets.length === 1 ? key : `${sheetName(sheetId)}!${key}`}
              </button>
            );
          })}
          {cells.length > 3 && <span>y {cells.length - 3} más</span>}
        </div>
        {v && v.rows.length > 0 && (
          <button type="button" className="pill" onClick={() => edit({ type: 'links', patch: { [k]: { ...v, frozen: !v.frozen } } })}>
            {v.frozen ? 'Descongelar' : 'Congelar'}
          </button>
        )}
      </li>
    );
  };

  const nameIt = () => {
    const n = newName.trim();
    if (!validName(n)) return notify('Un nombre empieza con una letra y lleva letras, números o _ (por ejemplo dolar_blue); no puede ser una celda como B2.');
    edit({ type: 'setName', name: n, ref: absoluteRef(sheet.name, rect.r0, rect.c0, rect.r1, rect.c1) });
    setNewName('');
    notify(`${rectLabel(rect)} se llama ahora «${n}».`);
  };

  return (
    <Card title="Libros enlazados">
      <p>
        <code>=ENLACE("Dólar"; "dolar_blue")</code> trae lo que el libro «Dólar» tiene en el nombre <code>dolar_blue</code> (también una celda o un rango: <code>"B2"</code>, <code>"Hoja 1!B2:C5"</code>). Cuando ese libro se guarda, este se actualiza solo.
      </p>
      {others.length ? (
        <div className="link-build">
          <select className="field" aria-label="Libro para enlazar" value={chosen?.id ?? ''} onChange={(e) => setBookId(e.target.value)}>
            {others.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          {names && names.length > 0 ? (
            <select className="field" aria-label="Nombre en ese libro" value={target} onChange={(e) => setTarget(e.target.value)}>
              {names.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          ) : (
            <input className="field" aria-label="Celda o rango en ese libro" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="B2" />
          )}
          <button type="button" className="pill" disabled={!chosen || !target.trim()} onClick={() => chosen && put(`=ENLACE(${quote(chosen.name)}; ${quote(target.trim())})`)}>
            Poner en {activeKey}
          </button>
        </div>
      ) : (
        <p className="hint">Todavía no tenés otro libro: creá uno en Archivo → Libro nuevo.</p>
      )}
      {used.length > 0 && <ul className="source-list">{used.map(row)}</ul>}
      {unused.length > 0 && (
        <>
          <h4 className="clean-head">Sin usar en el libro</h4>
          <ul className="source-list">{unused.map(row)}</ul>
          <button type="button" className="pill" onClick={() => edit({ type: 'links', patch: Object.fromEntries(unused.map((k) => [k, null])) })}>
            Quitar los que no se usan
          </button>
        </>
      )}
      {used.length > 0 && (
        <button type="button" className="btn-primary" disabled={links.busy} onClick={links.refresh}>
          {links.busy ? 'Leyendo…' : 'Leer de nuevo'}
        </button>
      )}

      <h4 className="clean-head">Nombres de este libro</h4>
      <p className="hint">Para que otro libro use un valor de este, nombrá la celda o el rango (también escribiendo el nombre en el cuadro de nombre, como en Excel).</p>
      <div className="row">
        <input className="field" aria-label="Nombre para la selección" placeholder="dolar_blue" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && nameIt()} />
        <button type="button" className="pill" disabled={!newName.trim()} onClick={nameIt}>
          Nombrar {rectLabel(rect)}
        </button>
      </div>
      {ownNames.length > 0 && (
        <ul className="source-list">
          {ownNames.map(([n, ref]) => (
            <li key={n} className="source-row">
              <div className="source-main">
                <span className="source-name">{n}</span>
                <span className="source-value">{ref.replace(/\$/g, '')}</span>
              </div>
              <button type="button" className="pill" aria-label={`Quitar el nombre ${n}`} onClick={() => edit({ type: 'setName', name: n, ref: null })}>
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
