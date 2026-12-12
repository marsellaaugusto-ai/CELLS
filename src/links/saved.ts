// "This book was just saved": told to the other tabs of this browser, so a book that links to it
// (ENLACE) reads it again at once instead of waiting for its next check.
const CHANNEL = 'cells:saved';

export function announceSaved(id: string) {
  try {
    const bc = new BroadcastChannel(CHANNEL);
    bc.postMessage({ id });
    bc.close();
  } catch {
    /* no BroadcastChannel: the regular check finds it */
  }
}

export function onSaved(fn: (id: string) => void): () => void {
  try {
    const bc = new BroadcastChannel(CHANNEL);
    bc.onmessage = (e: MessageEvent<{ id?: string }>) => e.data?.id && fn(e.data.id);
    return () => bc.close();
  } catch {
    return () => {};
  }
}
