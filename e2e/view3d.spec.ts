import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail, type } from './helpers';

// The 3D views: made from the Gráficos panel with the mouse, drawn with WebGL, following the
// sheet (a cell typed, a slider played).

test('a surface that reads a cell follows it, and the view turns with the mouse', async ({ page }) => {
  const problems = await openApp(page);
  await type(page, 'A1', '2');
  await rail(page, 'Gráficos');
  await page.getByRole('button', { name: '+ Superficie z = f(x, y)' }).click();
  const view = page.getByRole('figure', { name: /Superficie z = f\(x, y\) 1/ });
  await expect(view.locator('canvas')).toBeVisible({ timeout: 15_000 });
  const card = page.locator('.card', { hasText: 'Vista 3D' });
  await card.getByLabel(/^z\(x, y\)/).fill('A1*x*y');
  await card.getByLabel(/^z\(x, y\)/).press('Enter');
  await expect(view.locator('.v3-legend')).toContainText('z: -19,7 … 19,7');
  await type(page, 'A1', '1');
  await expect(view.locator('.v3-legend')).toContainText('z: -9,87 … 9,87');
  // Turning it: a drag on the drawing, no errors.
  const box = (await view.getByTestId('v3-scene').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 + 30, { steps: 6 });
  await page.mouse.up();
  // A wrong expression says what is wrong.
  await card.getByLabel(/^z\(x, y\)/).fill('x +* 2');
  await card.getByLabel(/^z\(x, y\)/).press('Enter');
  await expect(view.getByRole('status')).toContainText('z(x, y)');
  // Closed, it stays in the list to open again.
  await view.getByRole('button', { name: 'Cerrar la vista 3D' }).click();
  await expect(view).toBeHidden();
  await card.getByRole('button', { name: 'Abrir' }).click();
  await expect(view).toBeVisible();
  expect(problems).toEqual([]);
});

test('the 3D example: six variables with the time on a slider, and bars from a block', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'seis variables');
  const cloud = page.getByRole('figure', { name: 'La partícula (6 variables)' });
  await expect(cloud.locator('canvas')).toBeVisible({ timeout: 15_000 });
  await expect(cloud.locator('.v3-legend')).not.toContainText('puntos (hasta');
  await type(page, 'B6', '1');
  await expect(cloud.locator('.v3-legend')).toContainText('11 de 61 puntos');
  // The legend says what the color and the size are; the axes carry their names.
  await expect(cloud.locator('.v3-legend')).toContainText('color: Temperatura (°C)');
  await expect(cloud.locator('.v3-legend')).toContainText('tamaño: Masa (kg)');
  await expect(cloud.locator('.v3-label', { hasText: 'x (m)' })).toBeVisible();
  // The three views open with the example; the bars carry the months and the regions.
  const bars = page.getByRole('figure', { name: 'Ventas por región y mes' });
  await expect(bars.locator('.v3-legend')).toContainText('6 columnas × 4 filas');
  await expect(bars.locator('.v3-label', { hasText: 'Ene' })).toHaveCount(1);
  await expect(bars.locator('.v3-label', { hasText: 'Norte' })).toHaveCount(1);
  // The keyboard turns it: the drawing takes the focus and the arrows.
  await bars.getByTestId('v3-scene').focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('+');
  await expect(bars.getByTestId('v3-scene')).toBeFocused();
  await expect(cell(page, 'B6')).toHaveClass(/slider/);
  expect(problems).toEqual([]);
});

test('a relief of a block chosen by dragging over it', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'mapa de temperaturas');
  const a = (await cell(page, 'D11').boundingBox())!, b = (await cell(page, 'H15').boundingBox())!;
  await page.mouse.move(a.x + 5, a.y + 5);
  await page.mouse.down();
  await page.mouse.move(b.x + 5, b.y + 5, { steps: 5 });
  await page.mouse.up();
  await rail(page, 'Gráficos');
  await page.getByRole('button', { name: '+ Barras 3D' }).click();
  const view = page.getByRole('figure', { name: /^Barras 3D \d/ });
  await expect(view.locator('.v3-legend')).toContainText('5 columnas × 5 filas');
  expect(problems).toEqual([]);
});
