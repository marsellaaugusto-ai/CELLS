import type { SupabaseClient } from '@supabase/supabase-js';
import type { Peer } from './presence';

/** Messages exchanged between copies of the same workbook. Binary Yjs data travels as base64. */
export type Message =
  | { type: 'update'; from: string; data: string }
  | { type: 'hello'; from: string; sv: string }
  /** What the receiver is missing; `sv` asks the receiver to send back what the sender is missing. */
  | { type: 'state'; from: string; to: string; data: string; sv?: string };

export interface Transport {
  send(msg: Message): void;
  onMessage(fn: (msg: Message) => void): void;
  /** Announces who I am and where my cursor is. */
  setPresence(me: Peer): void;
  onPeers(fn: (peers: Peer[]) => void): void;
  /** Resolves once the connection can carry messages. */
  ready: Promise<void>;
  close(): void;
}

type PresenceMsg = { type: 'presence'; peer: Peer } | { type: 'bye'; id: string };

/**
 * Tabs of the same browser, without any server. Lets you try collaboration locally
 * and keeps two open tabs of the same workbook in sync.
 */
export function tabTransport(workbookId: string): Transport {
  const bc = new BroadcastChannel(`cells:${workbookId}`);
  const seen = new Map<string, { peer: Peer; at: number }>();
  let onMsg: (m: Message) => void = () => {};
  let onPeers: (p: Peer[]) => void = () => {};
  let me: Peer | null = null;

  const emitPeers = () => onPeers([...seen.values()].map((s) => s.peer));
  bc.onmessage = (e: MessageEvent<Message | PresenceMsg>) => {
    const m = e.data;
    if (m.type === 'presence') {
      const isNew = !seen.has(m.peer.id);
      seen.set(m.peer.id, { peer: m.peer, at: Date.now() });
      emitPeers();
      if (isNew && me) bc.postMessage({ type: 'presence', peer: me } satisfies PresenceMsg);
    } else if (m.type === 'bye') {
      seen.delete(m.id);
      emitPeers();
    } else onMsg(m);
  };

  const heartbeat = setInterval(() => {
    if (me) bc.postMessage({ type: 'presence', peer: me } satisfies PresenceMsg);
    const cutoff = Date.now() - 10_000;
    let changed = false;
    for (const [id, s] of seen) if (s.at < cutoff) changed = seen.delete(id) || changed;
    if (changed) emitPeers();
  }, 4_000);

  const bye = () => me && bc.postMessage({ type: 'bye', id: me.id } satisfies PresenceMsg);
  window.addEventListener('pagehide', bye);

  return {
    ready: Promise.resolve(),
    send: (msg) => bc.postMessage(msg),
    onMessage: (fn) => (onMsg = fn),
    setPresence(peer) {
      me = peer;
      bc.postMessage({ type: 'presence', peer } satisfies PresenceMsg);
    },
    onPeers: (fn) => (onPeers = fn),
    close() {
      bye();
      clearInterval(heartbeat);
      window.removeEventListener('pagehide', bye);
      bc.close();
    },
  };
}

/**
 * Supabase Realtime: people on different devices. The channel is private, so only
 * users with access to the workbook can join (policies in supabase/schema.sql).
 */
export function cloudTransport(client: SupabaseClient, workbookId: string, meId: string): Transport {
  const channel = client.channel(`wb:${workbookId}`, {
    config: { private: true, broadcast: { self: false }, presence: { key: meId } },
  });
  let onMsg: (m: Message) => void = () => {};
  let onPeers: (p: Peer[]) => void = () => {};
  let latest: Peer | null = null;
  let subscribed = false;

  channel.on('broadcast', { event: 'y' }, ({ payload }) => onMsg(payload as Message));
  channel.on('presence', { event: 'sync' }, () => {
    const state = channel.presenceState<Peer>();
    onPeers(Object.values(state).map((list) => list[list.length - 1]).filter((p) => p.id !== meId));
  });

  const ready = (async () => {
    await client.realtime.setAuth();
    await new Promise<void>((resolve, reject) =>
      channel.subscribe((status, err) => {
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          if (latest) void channel.track(latest);
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(err ?? new Error(status));
      }),
    );
  })();

  return {
    ready,
    send: (msg) => void channel.send({ type: 'broadcast', event: 'y', payload: msg }),
    onMessage: (fn) => (onMsg = fn),
    setPresence(peer) {
      latest = peer;
      if (subscribed) void channel.track(peer);
    },
    onPeers: (fn) => (onPeers = fn),
    close() {
      void client.removeChannel(channel);
    },
  };
}

/** The parts of the page's `room` and `user` capabilities used for cursors (see room.d.ts, user.d.ts). */
interface RoomPeer {
  peer: string;
  by: string | null;
  sameTab: boolean;
  kind: 'viewer' | 'agent';
  presence: Readonly<Record<string, unknown>>;
}
export interface Room {
  presence(patch: Record<string, unknown>): Promise<void>;
  onPeers(fn: (change: { peers: readonly RoomPeer[] }) => void, onError?: () => void): () => void;
}
export interface Users {
  profiles(ids: string[]): Promise<Record<string, { name: string; color: string }>>;
}

/**
 * Everyone with the published claude.ai page open: only presence (who is here and which cell
 * they're on) travels this way. The book's changes go through the page's shared database.
 * Names come from the platform for each person's id, never from what another page sent.
 */
export function roomTransport(room: Room, users: Users | null, bookId: string, who?: { c: string; t: number }): Transport {
  let onPeers: (p: Peer[]) => void = () => {};
  let latest: readonly RoomPeer[] = [];
  const names = new Map<string, string>();

  const publish = () => {
    onPeers(
      latest
        // Only people on this same workbook: the page holds several.
        .filter((p) => !p.sameTab && p.kind === 'viewer' && (p.presence.cells as { book?: string } | undefined)?.book === bookId)
        .map((p) => {
          const c = p.presence.cells as Peer;
          return { ...c, id: p.peer, name: (p.by && names.get(p.by)) || c.name || 'Alguien' };
        }),
    );
  };
  const unsubscribe = room.onPeers(({ peers }) => {
    latest = peers;
    const unknown = [...new Set(peers.map((p) => p.by).filter((id): id is string => !!id && !names.has(id)))];
    if (users && unknown.length) {
      void users.profiles(unknown).then((ps) => {
        for (const id of unknown) names.set(id, ps[id]?.name || '');
        publish();
      });
    }
    publish();
  });

  return {
    ready: Promise.resolve(),
    send: () => {},
    onMessage: () => {},
    // `who` lets claude.ai paint this person's face in the same colour as their cursor.
    setPresence: (me) => void room.presence({ cells: { ...me, book: bookId }, ...(who ? { who } : {}) }).catch(() => {}),
    onPeers: (fn) => (onPeers = fn),
    close: () => unsubscribe(),
  };
}
