import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, openExample, rail, shown, type } from './helpers';

// The canvas: calculus sliders (preview, save on release, ▶, a parameter that is a cell) and a
// map writing its results in the sheet.

test('calculus sliders preview, save on release and write their cell', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'B1', '0.5');
  await rail(page, 'Gráficos');
  await page.getByRole('button', { name: 'Nuevo lienzo' }).click();
  await page.locator('.cv-float').getByRole('button', { name: 'Capas y datos' }).click();
  while (await page.getByLabel('Quitar la capa').count()) await page.getByLabel('Quitar la capa').first().click();
  await page.locator('.cv-add select').selectOption('secant');
  await page.locator('.cv-add').getByRole('button', { name: 'Agregar capa' }).click();
  const first = page.locator('.cv-facts').first();
  await expect(first).toContainText('h = 1)');
  const hField = page.locator('.cv-param .field').nth(1);
  const slider = page.locator('.cv-param input[type=range]').nth(1);
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2, { steps: 6 });
  // While dragging: the drawing and the numbers move; the field still holds the saved value.
  await expect(first).not.toContainText('h = 1)');
  await expect(hField).toHaveValue('1');
  await page.mouse.up();
  await expect(hField).not.toHaveValue('1');

  // ▶ sweeps h down to 0,001.
  await page.getByRole('button', { name: /Achicar h/ }).click();
  await expect(hField).toHaveValue('0.001', { timeout: 8000 });
  await expect(first).toContainText('h = 0,001');

  // A parameter that is a cell: the slider writes the cell.
  await hField.fill('B1');
  await hField.press('Enter');
  await expect(first).toContainText('h = 0,5');
  const b2 = (await slider.boundingBox())!;
  await page.mouse.click(b2.x + b2.width * 0.95, b2.y + b2.height / 2);
  await expect(hField).toHaveValue('B1');
  expect(Number(await shown(page, 'B1'))).toBeGreaterThan(1);
  expect(problems).toEqual([]);
});

test('the calculus example agrees with its sheet', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'La secante que se vuelve');
  for (const tab of ['Sumas de Riemann', 'Taylor', 'Euler', 'Área polar']) {
    await page.locator('.tabs button.canvas-tab', { hasText: tab }).click();
    await expect(page.locator('.cv-tab .cv-facts').first()).toBeVisible();
  }
  await page.locator('.tabs button.canvas-tab', { hasText: 'Euler' }).click();
  await expect(page.locator('.cv-tab .cv-facts').first()).toContainText('y(3) = 2,027');
  expect(problems).toEqual([]);
});

test('a map writes where each point lands', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  for (const [k, v] of [['D1', '2+i'], ['D2', '3+2i'], ['D3', '1-2i']]) await type(page, k, v);
  await cell(page, 'D1').click();
  await cell(page, 'D3').click({ modifiers: ['Shift'] });
  await rail(page, 'Gráficos');
  await page.getByRole('button', { name: 'Nuevo lienzo' }).click();
  await page.locator('.cv-float').getByRole('button', { name: 'Capas y datos' }).click();
  await page.locator('.cv-add select').selectOption('map');
  await page.locator('.cv-add').getByRole('button', { name: 'Agregar capa' }).click();
  await page.getByRole('button', { name: 'Escribir los resultados en la hoja' }).click();
  expect([await shown(page, 'E1'), await shown(page, 'E2'), await shown(page, 'E3')]).toEqual(['3+4i', '5+12i', '-3-4i']);
  expect(problems).toEqual([]);
});
