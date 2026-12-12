// Runs a generator in short slices on timers, so the page keeps answering while a long job goes on.

const BUDGET_MS = 40;

export interface Running {
  stop(): void;
}

export function runInChunks<P, R>(it: Generator<P, R>, onProgress: (p: P) => void, onDone: (r: R) => void): Running {
  let timer = 0;
  let cancelled = false;
  const step = () => {
    if (cancelled) return;
    const t0 = performance.now();
    let last: P | undefined;
    while (performance.now() - t0 < BUDGET_MS) {
      const r = it.next();
      if (r.done) return onDone(r.value);
      last = r.value;
    }
    if (last !== undefined) onProgress(last);
    timer = window.setTimeout(step, 0);
  };
  timer = window.setTimeout(step, 0);
  return {
    stop() {
      cancelled = true;
      clearTimeout(timer);
    },
  };
}
