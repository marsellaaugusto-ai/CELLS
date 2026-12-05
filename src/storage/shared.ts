import * as Y from 'yjs';
import { fromBase64, toBase64, type Book } from '../collab/book';
import { newId, type WorkbookSummary } from '../model/types';
import type { Store } from './store';

// Saves inside the published claude.ai page, in its shared database (the `db` capability):
// everyone who opens the link sees the same books, and changes reach the others live.
//
//   books/<id>                    { name, updatedAt }            one per book, for the list
//   books/<id>/updates/<docId>    { group, part, parts, data }   Yjs updates, base64
//
// Each save writes only what changed since the last one (usually one small document). An
// update bigger than a document allows (256 KiB) is cut into parts that share a group. Merging
// Yjs updates is order-free and idempotent, so a reader just applies every complete group.
// When a book piles up many updates, one viewer folds them into a single fresh update.

/** The parts of the db capability Cells uses (see the platform's db.d.ts). */
interface Snap {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}
interface QuerySnap {
  docs: Snap[];
  docChanges(): { type: 'added' | 'modified' | 'removed'; doc: Snap }[];
}
interface DocRef {
  get(): Promise<Snap>;
  set(data: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
  acquire(o: { holder: string; ttlMs?: number }): Promise<{ acquired: boolean }>;
  collection(path: string): CollRef;
}
interface CollRef {
  doc(id?: string): DocRef;
  get(): Promise<QuerySnap>;
  onSnapshot(next: (s: QuerySnap) => void, error?: (e: { code: string }) => void): () => void;
}
export interface Db {
  doc(path: string): DocRef;
  collection(path: string): CollRef;
}

type Host = { use?(name: string): Promise<unknown> };

/** A capability of the published claude.ai page (db, room, user…), or null anywhere else. */
export async function pageCapability<T>(name: string): Promise<T | null> {
  const host = (window as unknown as { claude?: Host }).claude;
  if (!host?.use) return null;
  return ((await host.use(name).catch(() => null)) as T | null) ?? null;
}

/** The page's shared database when Cells runs as a published claude.ai page, else null. */
export const sharedDb = () => pageCapability<Db>('db');

const PART = 180_000; // base64 characters per document: under 256 KiB with room for the other fields
const COMPACT_AFTER = 120; // updates before one viewer folds them into one

interface Part {
  group: string;
  part: number;
  parts: number;
  data: string;
  by: string;
}

export function sharedStore(db: Db): Store {
  const me = newId(); // this tab: its own writes come back through the listener and are skipped
  const shadows = new Map<string, Y.Doc>(); // per book, what the database holds as far as this tab knows
  const seen = new Map<string, Set<string>>(); // per book, update documents already applied

  const book = (id: string) => db.doc(`books/${id}`);
  const updates = (id: string) => book(id).collection('updates');
  const shadowOf = (id: string) => {
    let d = shadows.get(id);
    if (!d) shadows.set(id, (d = new Y.Doc()));
    return d;
  };
  const seenOf = (id: string) => {
    let s = seen.get(id);
    if (!s) seen.set(id, (s = new Set()));
    return s;
  };

  /** Joins the complete groups among these documents into updates. */
  function assemble(docs: Snap[]): { update: Uint8Array; ids: string[]; by: string }[] {
    const byGroup = new Map<string, { parts: number; got: Map<number, string>; ids: string[]; by: string }>();
    for (const d of docs) {
      const p = d.data() as Part | undefined;
      if (!p?.group) continue;
      const g = byGroup.get(p.group) ?? { parts: p.parts, got: new Map<number, string>(), ids: [] as string[], by: p.by };
      g.got.set(p.part, p.data);
      g.ids.push(d.id);
      byGroup.set(p.group, g);
    }
    return [...byGroup.values()]
      .filter((g) => g.got.size === g.parts) // the rest of an incomplete group is still on its way
      .map((g) => ({ update: fromBase64(Array.from({ length: g.parts }, (_, i) => g.got.get(i) ?? '').join('')), ids: g.ids, by: g.by }));
  }

  async function writeUpdate(id: string, update: Uint8Array) {
    const b64 = toBase64(update);
    const group = newId();
    const parts = Math.max(1, Math.ceil(b64.length / PART));
    for (let i = 0; i < parts; i++) {
      await updates(id).doc().set({ group, part: i, parts, data: b64.slice(i * PART, (i + 1) * PART), by: me } satisfies Part);
    }
  }

  /** Folds every update this tab has seen into one, then removes the old ones. */
  async function compact(id: string) {
    const lease = await book(id).acquire({ holder: me, ttlMs: 60_000 }).catch(() => ({ acquired: false }));
    if (!lease.acquired) return; // someone else is doing it
    // Only documents this tab had already applied go, so nothing written meanwhile is lost.
    const known = [...seenOf(id)];
    await writeUpdate(id, Y.encodeStateAsUpdate(shadowOf(id)));
    for (const docId of known) {
      await updates(id).doc(docId).delete().catch(() => {});
      seenOf(id).delete(docId);
    }
  }

  return {
    kind: 'shared',
    saveDelay: 1200,

    async list() {
      const snap = await db.collection('books').get();
      return snap.docs
        .map((d): WorkbookSummary => {
          const v = d.data() ?? {};
          return { id: d.id, name: String(v.name ?? 'Libro'), updatedAt: String(v.updatedAt ?? '') };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },

    async load(id) {
      const head = await book(id).get();
      if (!head.exists) return null;
      const snap = await updates(id).get();
      const groups = assemble(snap.docs);
      if (!groups.length) return null;
      const state = Y.mergeUpdates(groups.map((g) => g.update));
      const ids = groups.flatMap((g) => g.ids);
      const shadow = new Y.Doc();
      Y.applyUpdate(shadow, state);
      shadows.set(id, shadow);
      seen.set(id, new Set(ids));
      const v = head.data() ?? {};
      return {
        wb: { id, name: String(v.name ?? 'Libro'), updatedAt: String(v.updatedAt ?? ''), sheets: [] },
        state: toBase64(state),
      };
    },

    async save(b: Book) {
      const wb = b.snapshot;
      const shadow = shadowOf(wb.id);
      const diff = Y.encodeStateAsUpdate(b.doc, Y.encodeStateVector(shadow));
      // An update with nothing in it is a couple of bytes: nothing new to store.
      if (diff.length > 2) {
        await writeUpdate(wb.id, diff);
        Y.applyUpdate(shadow, diff);
      }
      await book(wb.id).set({ name: wb.name, updatedAt: wb.updatedAt || new Date().toISOString() });
      if (seenOf(wb.id).size > COMPACT_AFTER) await compact(wb.id).catch(() => {});
    },

    async remove(id) {
      const snap = await updates(id).get().catch(() => null);
      for (const d of snap?.docs ?? []) await updates(id).doc(d.id).delete().catch(() => {});
      await book(id).delete();
      shadows.delete(id);
      seen.delete(id);
    },

    watch(id, onUpdate) {
      return updates(id).onSnapshot(
        (snap) => {
          const already = seenOf(id);
          const added = snap.docChanges().filter((c) => c.type === 'added' && !already.has(c.doc.id));
          if (!added.length) return;
          // Parts of a group can arrive in different snapshots: assemble over everything not yet applied.
          for (const g of assemble(snap.docs.filter((d) => !already.has(d.id)))) {
            g.ids.forEach((x) => already.add(x));
            Y.applyUpdate(shadowOf(id), g.update);
            if (g.by !== me) onUpdate(g.update); // this tab's own saves are already in its book
          }
        },
        () => {
          // The listener died (access changed or the page lost its host); saving still works.
        },
      );
    },
  };
}
