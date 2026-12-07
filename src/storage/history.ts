// Where the book's versions are kept: in this browser (IndexedDB, a database of its own), for
// every kind of book (local, cloud or shared), so the history works offline and costs no space
// in the cloud. What a version is and which ones to keep is model/versions.ts.

import { newId, type Workbook } from '../model/types';
import { filledCells, toPrune, type Version, type VersionInfo } from '../model/versions';

const DB = 'cells-history';
const INFO = 'info'; // id → VersionInfo (small: the list loads only these)
const DATA = 'data'; // id → Workbook

let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(INFO).createIndex('bookId', 'bookId');
      req.result.createObjectStore(DATA);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

/**
 * Where IndexedDB can't be used (some embedded pages), the versions live in memory: the history
 * still works while the page is open.
 */
const memory = { info: new Map<string, VersionInfo>(), data: new Map<string, Workbook>() };
let inMemory = typeof indexedDB === 'undefined';

function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const t = d.transaction(stores, mode);
        const req = fn(t);
        t.oncomplete = () => resolve(req ? req.result : (undefined as T));
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

/** Runs `idb`, or `mem` when IndexedDB is unavailable (and from then on). */
async function either<T>(idb: () => Promise<T>, mem: () => T): Promise<T> {
  if (!inMemory) {
    try {
      return await idb();
    } catch (e) {
      if (!(await db().then(() => false, () => true))) throw e;
      inMemory = true;
    }
  }
  return mem();
}

/** The book's versions, newest first (without their content). */
export async function listVersions(bookId: string): Promise<VersionInfo[]> {
  const all = await either(
    () => tx<VersionInfo[]>([INFO], 'readonly', (t) => t.objectStore(INFO).index('bookId').getAll(bookId)),
    () => [...memory.info.values()].filter((v) => v.bookId === bookId),
  );
  return all.sort((a, b) => b.at.localeCompare(a.at));
}

export async function loadVersion(id: string): Promise<Version | null> {
  const [info, wb] = await either(
    () =>
      Promise.all([
        tx<VersionInfo | undefined>([INFO], 'readonly', (t) => t.objectStore(INFO).get(id)),
        tx<Workbook | undefined>([DATA], 'readonly', (t) => t.objectStore(DATA).get(id)),
      ]),
    () => [memory.info.get(id), memory.data.get(id)] as const,
  );
  return info && wb ? { ...info, wb } : null;
}

async function put(info: VersionInfo, wb?: Workbook) {
  await either(
    () =>
      tx([INFO, DATA], 'readwrite', (t) => {
        t.objectStore(INFO).put(info, info.id);
        if (wb) t.objectStore(DATA).put(wb, info.id);
      }),
    () => {
      memory.info.set(info.id, info);
      if (wb) memory.data.set(info.id, wb);
    },
  );
}

/** Keeps a copy of the book as it is now, and thins out the old automatic ones. */
export async function saveVersion(wb: Workbook, opts: { label?: string; auto: boolean }): Promise<VersionInfo> {
  const info: VersionInfo = { id: newId(), bookId: wb.id, at: new Date().toISOString(), auto: opts.auto, cells: filledCells(wb), ...(opts.label ? { label: opts.label } : {}) };
  // A plain copy, so later edits to the book don't reach the stored one.
  await put(info, JSON.parse(JSON.stringify(wb)) as Workbook);
  const drop = toPrune(await listVersions(wb.id), Date.now());
  if (drop.length) await removeVersions(drop);
  return info;
}

export async function renameVersion(id: string, label: string): Promise<void> {
  const v = await loadVersion(id);
  if (!v) return;
  // A name makes it a kept version.
  const next: VersionInfo = { id: v.id, bookId: v.bookId, at: v.at, cells: v.cells, auto: label.trim() ? false : v.auto };
  if (label.trim()) next.label = label.trim();
  else delete next.label;
  await put(next);
}

export async function removeVersions(ids: string[]): Promise<void> {
  await either(
    () =>
      tx([INFO, DATA], 'readwrite', (t) => {
        for (const id of ids) {
          t.objectStore(INFO).delete(id);
          t.objectStore(DATA).delete(id);
        }
      }),
    () => ids.forEach((id) => (memory.info.delete(id), memory.data.delete(id))),
  );
}
