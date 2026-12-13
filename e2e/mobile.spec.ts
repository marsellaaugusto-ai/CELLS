import { expect, test } from '@playwright/test';
import { newBook, openApp, openExample } from './helpers';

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

test('on a phone, the round handles stretch the selection with a finger', async ({ page, context }) => {
  const problems = await openApp(page);
  await page.locator('[data-key="B2"]').tap();
  const knob = page.locator('.knob-end');
  await expect(knob).toBeVisible();
  const k = (await knob.boundingBox())!, d = (await page.locator('[data-key="C4"]').boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const at = (t: number) => ({ x: k.x + k.width / 2 + (d.x + 10 - k.x - k.width / 2) * t, y: k.y + k.height / 2 + (d.y + 10 - k.y - k.height / 2) * t });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i / 8)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const selected = await page.evaluate(() => [...document.querySelectorAll('[aria-selected="true"]')].map((e) => (e as HTMLElement).dataset.key).join(','));
  expect(selected).toBe('B2,C2,B3,C3,B4,C4');
  expect(problems).toEqual([]);
});

test('on a phone, the folded "+" inside the corner fills; the drops outside the corners still select', async ({ page, context }) => {
  const problems = await openApp(page);
  await newBook(page);
  await page.locator('[data-key="A1"]').tap();
  await page.keyboard.type('Año 1');
  await page.keyboard.press('Enter');
  await page.locator('[data-key="C5"]').tap();
  await expect(page.locator('[data-key="A1"]')).toHaveText('Año 1');
  await page.locator('[data-key="A1"]').tap();
  const plus = page.locator('.fill-handle');
  await expect(plus).toBeVisible();
  // Inside the cell's bottom-right corner; the end drop just outside it, the start drop inside A1's top-left corner.
  const p = (await plus.boundingBox())!, a = (await page.locator('[data-key="A1"]').boundingBox())!, k = (await page.locator('.knob-end').boundingBox())!;
  const s = (await page.locator('.knob-start').boundingBox())!;
  expect(p.x + p.width).toBeLessThanOrEqual(a.x + a.width + 0.5);
  expect(p.y + p.height).toBeLessThanOrEqual(a.y + a.height + 0.5);
  expect(p.x + p.width).toBeGreaterThan(a.x + a.width - 6);
  expect(k.x).toBeGreaterThanOrEqual(a.x + a.width - 0.5);
  expect(k.y).toBeGreaterThanOrEqual(a.y + a.height - 0.5);
  expect(k.width).toBeLessThan(12);
  expect(s.x).toBeGreaterThanOrEqual(a.x);
  expect(s.y).toBeGreaterThanOrEqual(a.y);
  const d = (await page.locator('[data-key="A3"]').boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const at = (t: number) => ({ x: p.x + p.width / 2 + (d.x + 10 - p.x - p.width / 2) * t, y: p.y + p.height / 2 + (d.y + d.height / 2 - p.y - p.height / 2) * t });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i / 8)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('[data-key="A3"]')).toHaveText('Año 3');
  expect(problems).toEqual([]);
});
