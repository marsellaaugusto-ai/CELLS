import { describe, expect, it } from 'vitest';
import { edgeSpeed } from './edgeScroll';

describe('edge scrolling', () => {
  it('scrolls only near or past an edge, faster further out', () => {
    expect(edgeSpeed(300, 100, 600)).toBe(0);
    expect(edgeSpeed(590, 100, 600)).toBe(0);
    expect(edgeSpeed(596, 100, 600)).toBeGreaterThan(0);
    expect(edgeSpeed(104, 100, 600)).toBeLessThan(0);
    expect(edgeSpeed(700, 100, 600)).toBeGreaterThan(edgeSpeed(596, 100, 600));
    expect(edgeSpeed(5000, 100, 600)).toBe(30);
  });
});
