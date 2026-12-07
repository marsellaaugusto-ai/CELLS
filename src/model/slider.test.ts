import { describe, expect, it } from 'vitest';
import { advance, checkSlider, defaultSlider, startFrom, valueAt, type SliderSpec } from './slider';

const spec = (mode: SliderSpec['mode']): SliderSpec => ({ min: 0, max: 100, step: 1, mode, seconds: 10 });

describe('sliders', () => {
  it('snap to their step, without floating-point dust', () => {
    expect(valueAt(spec('once'), 0.333)).toBe(33);
    expect(valueAt({ min: 0, max: 1, step: 0.1, mode: 'once', seconds: 1 }, 0.3)).toBe(0.3);
    expect(valueAt({ ...spec('once'), step: 0 }, 0.5)).toBe(50);
  });

  it('once: up to the maximum, and stop there', () => {
    let s = startFrom(spec('once'), 0);
    s = advance(spec('once'), s, 5);
    expect([s.pos, s.done]).toEqual([0.5, false]);
    s = advance(spec('once'), s, 6);
    expect([s.pos, s.done]).toEqual([1, true]);
    // Played again from the end: it starts over.
    expect(startFrom(spec('once'), 100).pos).toBe(0);
  });

  it('repeat: from the maximum back to the minimum; back and forth: bounces', () => {
    expect(advance(spec('loop'), { pos: 0.9, dir: 1, done: false }, 2).pos).toBeCloseTo(0.1);
    const b = advance(spec('pingpong'), { pos: 0.9, dir: 1, done: false }, 2);
    expect(b.pos).toBeCloseTo(0.9);
    expect(b.dir).toBe(-1);
    const c = advance(spec('pingpong'), { pos: 0.1, dir: -1, done: false }, 2);
    expect(c.pos).toBeCloseTo(0.1);
    expect(c.dir).toBe(1);
  });

  it('a sensible default around the value, and checks', () => {
    expect(defaultSlider(4)).toMatchObject({ min: 0, max: 10, step: 0.1 });
    expect(defaultSlider(75)).toMatchObject({ min: 0, max: 200, step: 2 });
    expect(defaultSlider(-3)).toMatchObject({ min: -10, max: 0 });
    expect(checkSlider({ ...spec('once'), max: 0 })).toContain('mayor');
    expect(checkSlider(spec('once'))).toBeNull();
  });
});
