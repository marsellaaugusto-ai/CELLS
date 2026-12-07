import { describe, expect, it } from 'vitest';
import { currentRegion, scrollForZoom, tracksPerScreen, trackAt, zoomToFit } from './gridNav';
import { offsets } from './gridWindow';

describe('moving a page at a time', () => {
  // 100 rows of 20 px under a 26 px header.
  const tops = offsets(100, () => 20, 0, 26);
  it('finds the row at a height', () => {
    expect(trackAt(tops, 26)).toBe(0);
    expect(trackAt(tops, 45)).toBe(0);
    expect(trackAt(tops, 46)).toBe(1);
  });
  it('counts the rows a screen shows whole, under the header', () => {
    // From the top, a 226 px view shows the header and 10 rows.
    expect(tracksPerScreen(tops, 0, 226, 26)).toBe(10);
    // Half a row short: 9 whole ones.
    expect(tracksPerScreen(tops, 0, 216, 26)).toBe(9);
    expect(tracksPerScreen(tops, 0, 10, 26)).toBe(1);
  });
});

describe('Ctrl+A: the current region', () => {
  const filled = new Set(['1,1', '1,2', '2,1', '3,3', '7,7']);
  const used = (r: number, c: number) => filled.has(`${r},${c}`);
  it('grows through cells that touch, diagonals too', () => {
    expect(currentRegion(used, 1, 1, 10, 10)).toEqual({ r0: 1, c0: 1, r1: 3, c1: 3 });
    // From an empty cell next to the block, too.
    expect(currentRegion(used, 0, 0, 10, 10)).toEqual({ r0: 0, c0: 0, r1: 3, c1: 3 });
  });
  it('a cell alone is its own region', () => {
    expect(currentRegion(used, 7, 7, 10, 10)).toEqual({ r0: 7, c0: 7, r1: 7, c1: 7 });
    expect(currentRegion(used, 5, 0, 10, 10)).toEqual({ r0: 5, c0: 0, r1: 5, c1: 0 });
  });
});

describe('zoom', () => {
  it('keeps the point under the pointer still', () => {
    // The pointer 100 px in, scrolled 300: the point is at 400 (200 at 100 % with zoom 2).
    const next = scrollForZoom(300, 100, 2, 1);
    expect((next + 100) / 1).toBe(200);
    expect(scrollForZoom(0, 0, 1, 3)).toBe(0);
  });
  it('fits a block in the view', () => {
    expect(zoomToFit(400, 100, 800, 800)).toBe(2);
    expect(zoomToFit(1600, 100, 800, 800)).toBe(0.5);
  });
});
