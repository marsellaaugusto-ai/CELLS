import { describe, expect, it } from 'vitest';
import { groupsThatFit } from './useToolOverflow';
import { bestSpot } from './canvas/FloatingCanvas';
import { anchoredScroll, wheelZoom } from './useDiagramNav';
import { mightNotFit } from './Grid';
import { shortDay } from './AppHeader';
import { matrixTip, type MatrixMark } from '../model/matrixMarks';

describe('toolbar overflow', () => {
  it('shows every group when they all fit', () => {
    expect(groupsThatFit([100, 100, 100], 400)).toBe(3);
  });
  it('keeps room for «⋯» when some groups go behind it', () => {
    expect(groupsThatFit([100, 100, 100], 300)).toBe(2);
    expect(groupsThatFit([100, 100, 100], 100)).toBe(1);
  });
});

describe('free spot for a floating window', () => {
  const r = { x: 0, y: 0, w: 300, h: 200 };
  it('avoids the data it would cover', () => {
    const taken = [{ x: 0, y: 0, w: 500, h: 800 }];
    const spot = bestSpot(taken, 1000, 800, r, 0)!;
    expect(spot.x).toBeGreaterThanOrEqual(500);
    expect(spot.x + spot.w).toBeLessThanOrEqual(1000);
    expect(spot.y + spot.h).toBeLessThanOrEqual(800);
  });
  it('stays inside the visible box', () => {
    const spot = bestSpot([], 600, 400, r, 0)!;
    expect(spot.x).toBeGreaterThanOrEqual(0);
    expect(spot.x + spot.w).toBeLessThanOrEqual(600);
    expect(spot.y + spot.h).toBeLessThanOrEqual(400);
  });
});

describe('diagram zoom and pan', () => {
  it('keeps the point under the pointer still', () => {
    // At zoom 1 the pointer is 100px into a view scrolled 200px: content point 300.
    const next = anchoredScroll(200, 100, 1, 2);
    expect(next + 100).toBe(600);
  });
  it('never scrolls before the start', () => {
    expect(anchoredScroll(0, 10, 2, 1)).toBe(0);
  });
  it('zooms in on wheel up and stays in range', () => {
    expect(wheelZoom(1, -100, 0.25, 4)).toBeGreaterThan(1);
    expect(wheelZoom(1, 100, 0.25, 4)).toBeLessThan(1);
    expect(wheelZoom(4, -100, 0.25, 4)).toBe(4);
  });
});

describe('long numbers in cells', () => {
  it('flags values wider than the column', () => {
    expect(mightNotFit('3,6055512755', 60)).toBe(true);
    expect(mightNotFit('42', 60)).toBe(false);
  });
});

describe('short date in the top bar', () => {
  it('reads like «mar 15 dic»', () => {
    expect(shortDay(new Date(2026, 11, 15))).toMatch(/^mar\.? ?15 dic$/);
  });
});

describe('matrix badge tip', () => {
  const m: MatrixMark = { r0: 0, c0: 0, r1: 1, c1: 1, label: 'T', about: 'Temperatura', spilled: false, color: 0 } as MatrixMark;
  it('names the matrix and what it is', () => {
    const tip = matrixTip(m, 'D11:W24');
    expect(tip).toContain('T · Temperatura');
    expect(tip).toContain('Matriz D11:W24');
    expect(tip).toContain('diccionario de variables');
  });
});
