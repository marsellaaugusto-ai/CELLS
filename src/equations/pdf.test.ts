import { describe, expect, it } from 'vitest';
import { fitOnPage } from './pdf';

describe('fitOnPage', () => {
  it('puts tall pictures on a portrait page and wide ones on a landscape page, inside the margins', () => {
    const tall = fitOnPage(800, 1200);
    expect(tall.page.w).toBeLessThan(tall.page.h);
    const wide = fitOnPage(2000, 700);
    expect(wide.page.w).toBeGreaterThan(wide.page.h);
    for (const f of [tall, wide]) {
      expect(f.x).toBeGreaterThanOrEqual(27.9);
      expect(f.x + f.dw).toBeLessThanOrEqual(f.page.w - 27.9);
      expect(f.y).toBeGreaterThanOrEqual(27.9);
    }
  });
});
