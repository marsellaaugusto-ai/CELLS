import { expect, test } from '@playwright/test';
import { cell, dockTab, openApp, openExample, rail, shown } from './helpers';

// The finance example: its charts in the right panel, one placed on the sheet as a picture, and
// the sensitivity table filled from Explorar.

test('finance: cash-flow and waterfall charts, a picture on the sheet and a sensitivity table', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'sistema francés');
  await dockTab(page, '2D');
  const panel = page.locator('.dock-panel');
  await expect(panel.locator('[data-chart-id]')).toHaveCount(2);
  await expect(panel.locator('.dock-plot svg').first()).toBeVisible();

  await cell(page, 'F23').click();
  await cell(page, 'K28').click({ modifiers: ['Shift'] });
  await rail(page, 'Explorar');
  await page.getByLabel('Celda de entrada de la fila').fill('C7');
  await page.getByLabel('Celda de entrada de la columna').fill('C6');
  await page.getByRole('button', { name: /^Calcular con F23:K28/ }).click();
  // A lower rate gives a bigger NPV; more growth too.
  const money = async (k: string) => Number((await shown(page, k)).replace(/[^\d,-]/g, '').replace(',', '.'));
  await expect.poll(() => shown(page, 'G24')).not.toBe('');
  expect(await money('G24')).toBeGreaterThan(await money('K24'));
  expect(await money('G28')).toBeGreaterThan(await money('G24'));

  await cell(page, 'E4').click();
  await panel.locator('[data-chart-id]').first().getByRole('button', { name: 'A la hoja' }).click();
  await expect(page.locator('.sheet-image')).toHaveCount(1);
  expect(problems).toEqual([]);
});
