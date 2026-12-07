import { expect, test } from '@playwright/test';
import { openApp, rail } from './helpers';

// Every example of the Guía opens, and so does each of its canvases, without errors.

test('every example opens with its canvases', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = await openApp(page);
  await rail(page, 'Guía');
  const examples = page.locator('.guide-example');
  const n = await examples.count();
  expect(n).toBeGreaterThan(8);
  for (let i = 0; i < n; i++) {
    const name = (await examples.nth(i).innerText()).split('\n')[0];
    // The book opens a moment later: wait until the previous book's tabs are gone.
    const before = await page.locator('.tabs .tab').first().elementHandle();
    await examples.nth(i).getByRole('button', { name: 'Abrir' }).click();
    await before?.waitForElementState('hidden');
    await expect(page.locator('.tabs .tab').first()).toBeVisible();
    const tabs = page.locator('.tabs button.canvas-tab');
    for (let t = 0; t < (await tabs.count()); t++) {
      await tabs.nth(t).click();
      await expect(page.locator('.cv-tab svg[aria-label="Lienzo de funciones"]'), name).toBeVisible();
      await expect(page.locator('.cv-tab .cv-error'), `${name}: ${await tabs.nth(t).innerText()}`).toHaveCount(0);
    }
    expect(problems, name).toEqual([]);
  }
});
