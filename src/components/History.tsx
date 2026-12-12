import { useEffect, useRef, useState } from 'react';
import type { Workbook } from '../model/types';
import { newId } from '../model/types';
import { describeDiff, diffBooks, shouldSnapshot, type VersionInfo } from '../model/versions';
import { listVersions, loadVersion, removeVersions, renameVersion, saveVersion } from '../storage/history';
import type { Edit } from '../state/workbook';
import { Card } from './ui';
import { VersionCompare } from './VersionCompare';
import type { Evaluation } from '../engine/evaluate';

// The book's history (Archivo → Historial de versiones): versions taken by themselves while one
// edits, and named ones saved by hand; each can be compared with now, restored (one step, which
// Ctrl+Z undoes) or opened as a copy.

/** Tells the history card that the list changed (a snapshot was taken). */
const changed = new EventTarget();
const announce = () => changed.dispatchEvent(new Event('change'));

/**
 * Takes the automatic snapshots: at the first edit after opening a book (the book as it was
 * opened, so the work of the day can be undone as a whole), then every 10 minutes of editing.
 */
export function useAutoVersions(wb: Workbook, ready: boolean) {
  const state = useRef<{ bookId: string; opened: Workbook; lastAt?: string; edited: boolean } | null>(null);
  const timer = useRef(0);
  useEffect(() => {
    if (!ready) return;
    const s = state.current;
    if (!s || s.bookId !== wb.id) {
      // A book just opened: what it holds now is the starting point, not an edit.
      const fresh = { bookId: wb.id, opened: wb, edited: false } as NonNullable<typeof state.current>;
      state.current = fresh;
      listVersions(wb.id)
        .then((list) => (fresh.lastAt = list[0]?.at))
        .catch(() => {});
      return;
    }
    if (wb === s.opened) return;
    const first = !s.edited;
    s.edited = true;
    window.clearTimeout(timer.current);
    // After a pause in the editing, so a version isn't taken in the middle of a paste.
    timer.current = window.setTimeout(() => {
      if (!shouldSnapshot(s.lastAt, Date.now())) return;
      s.lastAt = new Date().toISOString();
      saveVersion(first ? s.opened : wb, { auto: true })
        .then(announce)
        .catch(() => {});
    }, 2000);
  }, [wb, ready]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
}

const DAY = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "Hoy 17:20", "Ayer 09:05", "3 dic 2026 18:40". */
export function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  return `${days === 0 ? 'Hoy' : days === 1 ? 'Ayer' : DAY.format(d)} ${TIME.format(d)}`;
}

export function HistoryCard({ wb, edit, openCopy, evaluation, goTo, mark }: {
  wb: Workbook;
  edit(e: Edit): void;
  openCopy(wb: Workbook): void;
  evaluation: Evaluation;
  goTo(sheetId: string, key: string): void;
  mark(h: { sheetId: string; keys: string[] } | null): void;
}) {
  const [list, setList] = useState<VersionInfo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [label, setLabel] = useState('');
  const [open, setOpen] = useState<{ id: string; wb: Workbook } | null>(null);
  const [more, setMore] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  const refresh = () =>
    listVersions(wb.id)
      .then((l) => {
        setList(l);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  useEffect(() => {
    void refresh();
    const on = () => void refresh();
    changed.addEventListener('change', on);
    return () => changed.removeEventListener('change', on);
  }, [wb.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The diff with now follows the book while a version is open.
  const openDiff = open ? describeDiff(diffBooks(open.wb, wb)) : '';

  const show = async (id: string) => {
    setComparing(false);
    if (open?.id === id) return setOpen(null);
    const v = await loadVersion(id);
    if (v) setOpen({ id, wb: v.wb });
  };
  const restore = async (v: VersionInfo) => {
    const full = open?.id === v.id ? open.wb : (await loadVersion(v.id))?.wb;
    if (!full) return;
    // The book as it is now stays in the history too, so the restore can be undone later as well.
    await saveVersion(wb, { auto: true, label: `Antes de volver a la de ${when(v.at)}` });
    edit({ type: 'restore', wb: full });
    setOpen(null);
    announce();
  };
  const copy = async (v: VersionInfo) => {
    const full = open?.id === v.id ? open.wb : (await loadVersion(v.id))?.wb;
    if (full) openCopy({ ...JSON.parse(JSON.stringify(full)), id: newId(), name: `${wb.name} (${when(v.at)})` });
  };

  if (failed) return null;
  const shown = list ? (more ? list : list.slice(0, 8)) : [];
  return (
    <Card title="Historial de versiones">
      <p>Cells guarda una versión sola mientras editás (como mucho una cada 10 minutos) y podés guardar una con nombre. Quedan en este navegador.</p>
      <div className="row">
        <input className="field" placeholder="Nombre (opcional)" aria-label="Nombre de la versión" value={label} onChange={(e) => setLabel(e.target.value)} />
        <button
          type="button"
          className="pill"
          onClick={async () => {
            await saveVersion(wb, { auto: false, label: label.trim() || `Guardada ${when(new Date().toISOString())}` });
            setLabel('');
            announce();
          }}
        >
          Guardar versión
        </button>
      </div>
      {list && !list.length && <p className="muted">Todavía no hay versiones de este libro.</p>}
      <div className="list versions">
        {shown.map((v) => (
          <div key={v.id} className="version-item" aria-current={open?.id === v.id}>
            <button type="button" className="name" aria-expanded={open?.id === v.id} onClick={() => void show(v.id)}>
              <b>{when(v.at)}</b>
              <span>{v.label ?? 'Automática'} · {v.cells} {v.cells === 1 ? 'celda' : 'celdas'}</span>
            </button>
            {open?.id === v.id && (
              <div className="version-detail">
                <p>{openDiff}</p>
                {renaming?.id === v.id ? (
                  <input
                    className="field"
                    aria-label="Nuevo nombre"
                    autoFocus
                    value={renaming.text}
                    onChange={(e) => setRenaming({ id: v.id, text: e.target.value })}
                    onBlur={async () => {
                      await renameVersion(v.id, renaming.text);
                      setRenaming(null);
                      announce();
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  />
                ) : (
                  <div className="row">
                    <button type="button" className="pill" onClick={() => void restore(v)} disabled={openDiff === 'Igual que ahora'}>
                      Volver a esta versión
                    </button>
                    <button type="button" className="pill" aria-expanded={comparing} onClick={() => setComparing(!comparing)} disabled={openDiff === 'Igual que ahora'}>
                      Comparar
                    </button>
                    <button type="button" className="pill" onClick={() => void copy(v)}>
                      Abrir como copia
                    </button>
                    <button type="button" className="pill" onClick={() => setRenaming({ id: v.id, text: v.label ?? '' })}>
                      Nombre
                    </button>
                    <button
                      type="button"
                      className="pill danger"
                      onClick={async () => {
                        await removeVersions([v.id]);
                        setOpen(null);
                        announce();
                      }}
                    >
                      Borrar
                    </button>
                  </div>
                )}
                {comparing && open && <VersionCompare then={open.wb} now={wb} evaluation={evaluation} goTo={goTo} mark={mark} />}
              </div>
            )}
          </div>
        ))}
      </div>
      {list && list.length > 8 && (
        <button type="button" className="pill" style={{ alignSelf: 'flex-start' }} onClick={() => setMore(!more)}>
          {more ? 'Ver menos' : `Ver las ${list.length}`}
        </button>
      )}
    </Card>
  );
}
