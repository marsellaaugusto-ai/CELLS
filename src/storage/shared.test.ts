import { describe, expect, it } from 'vitest';
import { Book } from '../collab/book';
import { newWorkbook } from '../model/types';
import { sharedStore, type Db } from './shared';

/** An in-memory stand-in for the page's db capability: documents, queries and live listeners. */
function fakeDb(): Db & { count(prefix: string): number } {
  const docs = new Map<string, Record<string, unknown>>();
  const listeners = new Set<{ coll: string; fn: (s: unknown) => void; known: Set<string> }>();
  const snap = (path: string) => ({ id: path.split('/').pop()!, exists: docs.has(path), data: () => docs.get(path) });
  const childrenOf = (coll: string) => [...docs.keys()].filter((p) => p.startsWith(coll + '/') && p.split('/').length === coll.split('/').length + 1);
  const notify = () => {
    for (const l of listeners) {
      const now = childrenOf(l.coll);
      const changes = [
        ...now.filter((p) => !l.known.has(p)).map((p) => ({ type: 'added' as const, doc: snap(p) })),
        ...[...l.known].filter((p) => !now.includes(p)).map((p) => ({ type: 'removed' as const, doc: snap(p) })),
      ];
      l.known = new Set(now);
      if (changes.length) l.fn({ docs: now.map(snap), docChanges: () => changes });
    }
  };
  let n = 0;
  const coll = (path: string) => ({
    doc: (id?: string) => docRef(`${path}/${id ?? `d${++n}`}`),
    get: async () => {
      const now = childrenOf(path);
      return { docs: now.map(snap), docChanges: () => now.map((p) => ({ type: 'added' as const, doc: snap(p) })) };
    },
    onSnapshot: (fn: (s: unknown) => void) => {
      const l = { coll: path, fn, known: new Set<string>() };
      listeners.add(l);
      notify();
      return () => listeners.delete(l);
    },
  });
  const docRef = (path: string) => ({
    get: async () => snap(path),
    set: async (data: Record<string, unknown>) => {
      expect(JSON.stringify(data).length).toBeLessThan(256 * 1024);
      docs.set(path, structuredClone(data));
      notify();
    },
    delete: async () => {
      docs.delete(path);
      notify();
    },
    acquire: async () => ({ acquired: true }),
    collection: (sub: string) => coll(`${path}/${sub}`),
  });
  return { doc: docRef, collection: coll, count: (prefix: string) => [...docs.keys()].filter((p) => p.startsWith(prefix)).length } as never;
}

const sheetId = (b: Book) => b.snapshot.sheets[0].id;

describe('sharedStore', () => {
  it('saves only differences, and others receive them live', async () => {
    const db = fakeDb();
    const ana = sharedStore(db);
    const beto = sharedStore(db);

    const a = Book.fromWorkbook(newWorkbook('Obra'));
    a.edit({ type: 'setCell', sheetId: sheetId(a), key: 'A1', raw: 'hola' });
    await ana.save(a);
    expect(await beto.list()).toEqual([expect.objectContaining({ id: a.snapshot.id, name: 'Obra' })]);

    const stored = await beto.load(a.snapshot.id);
    const b = new Book(Uint8Array.from(atob(stored!.state!), (c) => c.charCodeAt(0)));
    expect(b.snapshot.sheets[0].cells.A1.raw).toBe('hola');

    const received: Uint8Array[] = [];
    beto.watch!(a.snapshot.id, (u) => {
      received.push(u);
      b.merge(u);
    });
    const before = db.count('books/');
    a.edit({ type: 'setCell', sheetId: sheetId(a), key: 'B2', raw: '=A1' });
    await ana.save(a);
    expect(db.count('books/') - before).toBe(1); // one small update document
    expect(b.snapshot.sheets[0].cells.B2.raw).toBe('=A1');

    // Beto's own save doesn't come back to him as someone else's change.
    b.edit({ type: 'setCell', sheetId: sheetId(b), key: 'C3', raw: 'de Beto' });
    const n = received.length;
    await beto.save(b);
    expect(received.length).toBe(n);
  });

  it('splits big books across documents and reads them back whole', async () => {
    const db = fakeDb();
    const store = sharedStore(db);
    const wb = newWorkbook('Grande');
    for (let r = 1; r <= 4000; r++) wb.sheets[0].cells[`A${r}`] = { raw: `fila número ${r} con bastante texto para ocupar lugar` };
    const big = Book.fromWorkbook(wb);
    await store.save(big);
    expect(db.count(`books/${wb.id}/updates/`)).toBeGreaterThan(1);
    const back = await sharedStore(db).load(wb.id);
    const copy = new Book(Uint8Array.from(atob(back!.state!), (c) => c.charCodeAt(0)));
    expect(Object.keys(copy.snapshot.sheets[0].cells)).toHaveLength(4000);
  });

  it('folds many small updates into one', async () => {
    const db = fakeDb();
    const store = sharedStore(db);
    const a = Book.fromWorkbook(newWorkbook('Muchos'));
    store.watch!(a.snapshot.id, () => {});
    for (let i = 0; i < 130; i++) {
      a.edit({ type: 'setCell', sheetId: sheetId(a), key: `A${i + 1}`, raw: String(i) });
      await store.save(a);
    }
    expect(db.count(`books/${a.snapshot.id}/updates/`)).toBeLessThan(20);
    const back = await sharedStore(db).load(a.snapshot.id);
    const copy = new Book(Uint8Array.from(atob(back!.state!), (c) => c.charCodeAt(0)));
    expect(copy.snapshot.sheets[0].cells.A130.raw).toBe('129');
  });
});
