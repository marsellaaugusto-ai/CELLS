import { expect, test } from '@playwright/test';
import { openApp, openExample } from './helpers';

// On a phone: nothing wider than the screen, the sheet visible next to its canvas, and the
// menu's buttons reachable.

test('a phone shows the sheet and its canvas card', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'La secante que se vuelve');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(page.locator('[data-key="A4"]')).toBeVisible();
  const grid = (await page.locator('.sheet-grid').boundingBox())!;
  expect(grid.height).toBeGreaterThan(200);
  await expect(page.locator('.dock-panel .cv-frame')).toBeVisible();
  for (const name of ['Datos', 'Formato', 'Gráficos']) {
    await page.locator('button.rail-btn', { hasText: name }).first().click();
    await expect(page.locator('aside.panel:not(.dock-panel) .mode-head')).toContainText(name);
  }
  expect(problems).toEqual([]);
});
