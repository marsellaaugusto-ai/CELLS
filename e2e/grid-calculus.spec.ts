import { expect, test } from '@playwright/test';
import { cell, dockTab, newBook, openApp, openExample, shown, type } from './helpers';

// Derivatives over blocks of cells: DERIVADA.DATOS spills down a column, the heat-stability
// check flags r > ½, and the cooling-bar example shows T(x, t) in 3D.

test('DERIVADA.DATOS desborda, y ESTABILIDAD.CALOR avisa si r pasa de ½', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  for (const [i, v] of [0, 1, 4, 9, 16].entries()) await type(page, `A${i + 1}`, String(v));
  await type(page, 'B1', '=DERIVADA.DATOS(A1:A5)');
  await expect.poll(() => shown(page, 'B3')).toBe('4');
  expect(await shown(page, 'B5')).toBe('8');
  await type(page, 'C1', '=INTEGRAR.DATOS(A1:A5)');
  await expect.poll(() => shown(page, 'C1')).toBe('22');
  await type(page, 'D1', '=ESTABILIDAD.CALOR(1;0,006;0,1)');
  await expect.poll(() => shown(page, 'D1')).toBe('0,6');
  await expect(cell(page, 'D1')).toHaveClass(/calc-note/);
  await cell(page, 'D1').click();
  await expect(page.getByRole('note')).toContainText('Inestable');
  expect(problems).toEqual([]);
});

test('el ejemplo Barra que se enfría: T(x, t) en 3D y el aviso de ruido del sensor', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Barra que se enfría');
  await expect(cell(page, 'C9')).toHaveText('0,400');
  await expect(cell(page, 'AB12')).toHaveClass(/calc-note/);
  await dockTab(page, '3D');
  const view = page.getByRole('figure', { name: 'T(x, t): la barra que se enfría' });
  await expect(view.locator('canvas')).toBeVisible({ timeout: 15_000 });
  await expect(view.getByRole('status')).toHaveCount(0);
  expect(problems).toEqual([]);
});
