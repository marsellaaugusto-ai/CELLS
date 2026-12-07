import { describe, expect, it } from 'vitest';
import { offsets, scrollToShow, windowOf } from './gridWindow';

describe('the window of rows drawn', () => {
  const tops = offsets(1000, (i) => (i === 5 ? 0 : 28), 1, 27);

  it('adds up the rows and the gaps after the header', () => {
    expect(tops.slice(0, 3)).toEqual([27, 56, 85]);
    expect(tops[6] - tops[5]).toBe(1); // a hidden row still has its gap
  });

  it('draws the rows in view and some around them', () => {
    const w = windowOf(tops, 2900, 3800);
    expect(w.from).toBeLessThanOrEqual(99 - 24);
    expect(w.to).toBeGreaterThanOrEqual(130 + 24);
    expect(windowOf(tops, 0, 500).from).toBe(0);
    expect(windowOf(tops, 1e9, 1e9 + 10).to).toBe(999);
  });

  it('scrolls just enough to show a cell, past the sticky headers', () => {
    expect(scrollToShow(0, 500, 100, 128, 27)).toBeNull();
    expect(scrollToShow(1000, 500, 900, 928, 27)).toBe(873);
    expect(scrollToShow(0, 500, 600, 628, 27)).toBe(128);
  });
});
