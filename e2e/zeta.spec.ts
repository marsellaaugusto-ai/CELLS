import { expect, test } from '@playwright/test';
import { cell, dockTab, openApp, openExample, rail, shown, type } from './helpers';

// Riemann's ζ: the sheet's functions, the complex relief in 3D and a relief made from Gráficos.

test('the zeta example: zeros on the sheet, the relief of ζ in 3D, Euler against the series', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'producto de Euler');
  await expect(cell(page, 'B14')).toContainText('E-10');
  await dockTab(page, '3D');
  const view = page.getByRole('figure', { name: 'ζ(s): altura ln|ζ|, color arg ζ' });
  await expect(view.locator('canvas')).toBeVisible({ timeout: 15_000 });
  await expect(view.locator('.v3-legend')).toContainText('Re z: -1 … 2');
  await expect(view.locator('.v3-legend')).toContainText('arg');
  // More terms: the series gets closer to ζ(2).
  const before = Math.abs(Number((await shown(page, 'B27')).replace(',', '.')));
  await type(page, 'B23', '200');
  await expect.poll(async () => Math.abs(Number((await shown(page, 'B27')).replace(',', '.')))).toBeLessThan(before);
  expect(problems).toEqual([]);
});

test('a complex relief from Gráficos reads f(z) and a cell', async ({ page }) => {
  const problems = await openApp(page);
  await type(page, 'A1', '3');
  await rail(page, 'Gráficos');
  await page.getByRole('button', { name: '+ Relieve de f(z) compleja' }).click();
  const view = page.getByRole('figure', { name: /Relieve de f\(z\) compleja 1/ });
  await expect(view.locator('canvas')).toBeVisible({ timeout: 15_000 });
  const card = page.locator('.card', { hasText: 'Vista 3D' });
  await card.getByLabel(/^f\(z\)/).fill('z^A1 - 1');
  await card.getByLabel(/^f\(z\)/).press('Enter');
  await expect(view.locator('.v3-legend')).toContainText('ln|f(z)|');
  await card.getByLabel(/^f\(z\)/).fill('foo(z)');
  await card.getByLabel(/^f\(z\)/).press('Enter');
  await expect(view.getByRole('status')).toContainText('f(z)');
  expect(problems).toEqual([]);
});
