import { expect, test } from '@playwright/test';
import { dockTab, openApp, rail, shown } from './helpers';

// Every example of the Guía opens, and so does each of its canvases, without errors.

test('every example opens with its canvases', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = await openApp(page);
  await rail(page, 'Guía');
  const examples = page.locator('.guide-example:not(.guide-blank)');
  const n = await examples.count();
  expect(n).toBeGreaterThan(8);
  for (let i = 0; i < n; i++) {
    const name = (await examples.nth(i).innerText()).split('\n')[0];
    // The book opens a moment later: wait until the previous book's tabs are gone.
    const before = await page.locator('.tabs .tab').first().elementHandle();
    await examples.nth(i).getByRole('button', { name: 'Abrir' }).click();
    await before?.waitForElementState('hidden');
    await expect(page.locator('.tabs .tab').first()).toBeVisible();
    // Each sheet's canvases, one by one in the right panel.
    const sheets = page.locator('.tabs button.tab:not([aria-label])');
    for (let s = 0; s < (await sheets.count()); s++) {
      await sheets.nth(s).click();
      const count = page.locator('.right-rail .rail-btn', { hasText: 'Lienzos' }).locator('.rail-count');
      if (!(await count.count())) continue;
      await dockTab(page, 'Lienzos');
      const picks = page.locator('.dock-picks [role=tab]');
      const n = Math.max(1, await picks.count());
      for (let t = 0; t < n; t++) {
        if (await picks.count()) await picks.nth(t).click();
        await expect(page.locator('.dock-panel svg[aria-label="Lienzo de funciones"]'), name).toBeVisible();
        await expect(page.locator('.dock-panel .cv-error'), `${name}: lienzo ${t + 1}`).toHaveCount(0);
      }
    }
    expect(problems, name).toEqual([]);
  }
});

test('la Guía crea una página en blanco', async ({ page }) => {
  const problems = await openApp(page);
  await rail(page, 'Guía');
  await page.locator('.guide-example:not(.guide-blank)').first().getByRole('button', { name: 'Abrir' }).click();
  await expect.poll(() => shown(page, 'A1')).not.toBe('');
  await page.locator('.guide-blank').getByRole('button', { name: 'Crear' }).click();
  await expect.poll(() => shown(page, 'A1')).toBe('');
  await expect(page.locator('.tabs button.tab:not([aria-label])')).toHaveCount(1);
  expect(problems).toEqual([]);
});
