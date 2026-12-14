import { useCallback, useEffect, useRef, useState } from 'react';
import type { Evaluation } from '../engine/evaluate';
import { parseLiteral } from '../engine/evaluate';
import { advance, positionOf, startFrom, valueAt, type PlayState, type SliderSpec } from '../model/slider';
import { cellSlider, sliderValueOf } from '../model/sliderFormula';
import type { Workbook } from '../model/types';

// Playing sliders. While a slider plays (or is dragged), its value is laid over the book for the
// calculation only — the book itself isn't written at every step, so nothing floods the history
// or the people editing with you. When it stops, its value is saved in one step (Ctrl+Z undoes it).

/** "sheetId!B4" */
export type SliderId = string;
const split = (id: SliderId) => {
  const i = id.indexOf('!');
  return { sheetId: id.slice(0, i), key: id.slice(i + 1) };
};

export function sliderOf(wb: Workbook, id: SliderId): SliderSpec | undefined {
  const { sheetId, key } = split(id);
  return cellSlider(wb.sheets.find((s) => s.id === sheetId)?.cells[key]);
}

/** Every slider of the book, in sheet order. */
export function allSliders(wb: Workbook): { id: SliderId; sheetId: string; key: string; spec: SliderSpec }[] {
  return wb.sheets.flatMap((s) =>
    Object.entries(s.cells).flatMap(([key, c]) => {
      const spec = cellSlider(c);
      return spec ? [{ id: `${s.id}!${key}`, sheetId: s.id, key, spec }] : [];
    }),
  );
}

/** The book with the playing sliders' values in their cells, for the calculation. */
export function withOverrides(wb: Workbook, overrides: Record<SliderId, number>): Workbook {
  const ids = Object.keys(overrides);
  if (!ids.length) return wb;
  return {
    ...wb,
    sheets: wb.sheets.map((s) => {
      const mine = ids.filter((id) => id.startsWith(`${s.id}!`));
      if (!mine.length) return s;
      const cells = { ...s.cells };
      for (const id of mine) {
        const key = split(id).key;
        cells[key] = { ...cells[key], raw: String(overrides[id]) };
      }
      return { ...s, cells };
    }),
  };
}

const currentValue = (wb: Workbook, id: SliderId): number => {
  const { sheetId, key } = split(id);
  return sliderValueOf(wb.sheets.find((s) => s.id === sheetId)?.cells[key]?.raw ?? '', parseLiteral);
};

/**
 * `save` writes a stopped slider's value. The calculation reads `overrides` (so it runs after this
 * hook); `watch` hands the hook its result, to know whether the book's loop has settled.
 */
export function useSliders(wb: Workbook, save: (id: SliderId, value: number) => void) {
  const [overrides, setOverrides] = useState<Record<SliderId, number>>({});
  const playing = useRef(new Map<SliderId, PlayState>());
  const [playingIds, setPlayingIds] = useState<SliderId[]>([]);
  const wbRef = useRef(wb);
  wbRef.current = wb;
  const evalRef = useRef<Evaluation | null>(null);
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;
  const saveRef = useRef(save);
  saveRef.current = save;

  const publish = () => setPlayingIds([...playing.current.keys()]);

  /** Stops one slider and saves where it is. */
  const stop = useCallback((id: SliderId) => {
    playing.current.delete(id);
    const v = overridesRef.current[id];
    setOverrides((o) => {
      const { [id]: _, ...rest } = o;
      void _;
      return rest;
    });
    if (v !== undefined && v !== currentValue(wbRef.current, id)) saveRef.current(id, v);
    publish();
  }, []);

  const play = useCallback((id: SliderId) => {
    const spec = sliderOf(wbRef.current, id);
    if (!spec) return;
    const v = overridesRef.current[id] ?? currentValue(wbRef.current, id);
    playing.current.set(id, startFrom(spec, v));
    publish();
  }, []);

  const toggle = useCallback((id: SliderId) => (playing.current.has(id) ? stop(id) : play(id)), [play, stop]);

  /** Dragging it by hand: the value follows; `done` saves it. */
  const scrub = useCallback((id: SliderId, value: number, done: boolean) => {
    playing.current.delete(id);
    if (done) {
      overridesRef.current = { ...overridesRef.current, [id]: value };
      stop(id);
      return;
    }
    setOverrides((o) => ({ ...o, [id]: value }));
    publish();
  }, [stop]);

  // The animation: one step per frame, each as far as the time that passed (at most 1/10 s, so a
  // slow recalculation doesn't make it jump). A slider that waits for the calculation holds still
  // while the book's loop hasn't settled.
  useEffect(() => {
    if (!playingIds.length) return;
    let frame = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const it = evalRef.current?.iteration;
      const settled = !it || it.converged;
      const next: Record<SliderId, number> = {};
      const finished: SliderId[] = [];
      for (const [id, state] of playing.current) {
        const spec = sliderOf(wbRef.current, id);
        if (!spec) {
          finished.push(id);
          continue;
        }
        const moved = spec.wait && !settled ? state : advance(spec, state, dt);
        playing.current.set(id, moved);
        next[id] = valueAt(spec, moved.pos);
        if (moved.done) finished.push(id);
      }
      setOverrides((o) => ({ ...o, ...next }));
      if (finished.length) {
        overridesRef.current = { ...overridesRef.current, ...next };
        finished.forEach(stop);
      }
      if (playing.current.size) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playingIds, stop]);

  // Another book: nothing plays.
  useEffect(() => {
    playing.current.clear();
    setOverrides({});
    setPlayingIds([]);
  }, [wb.id]);

  const playAll = useCallback(() => allSliders(wbRef.current).forEach((s) => play(s.id)), [play]);
  const pauseAll = useCallback(() => [...playing.current.keys()].forEach(stop), [stop]);

  /** Where each slider of a sheet is shown (0 to 1) and whether it plays, for the grid. */
  const shown = (sheetId: string): Record<string, { pos: number; playing: boolean }> => {
    const out: Record<string, { pos: number; playing: boolean }> = {};
    const sheet = wb.sheets.find((s) => s.id === sheetId);
    if (!sheet) return out;
    for (const [key, c] of Object.entries(sheet.cells)) {
      const spec = cellSlider(c);
      if (!spec) continue;
      const id = `${sheetId}!${key}`;
      out[key] = { pos: positionOf(spec, overrides[id] ?? currentValue(wb, id)), playing: playingIds.includes(id) };
    }
    return out;
  };

  const watch = (ev: Evaluation) => (evalRef.current = ev);

  return { overrides, playingIds, watch, play, stop, toggle, scrub, playAll, pauseAll, shown, valueOf: (id: SliderId) => overrides[id] ?? currentValue(wb, id) };
}
