import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail, shown } from './helpers';

// Explorar → Solver on the Optimización example: the production mix comes set up; Resolver writes
// the best whole numbers, the report marks the resources used up, and Ctrl+Z puts the zeros back.

test('Solver: mezcla de producción con enteros y la lata no lineal', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'La mezcla de producción');
  await rail(page, 'Explorar');
  const card = page.locator('.card', { hasText: 'Sujeto a las restricciones' });
  await expect(card.getByLabel('Celda objetivo')).toHaveValue('B15');
  await expect(card.getByLabel('Restricción 3: tipo')).toHaveValue('int');

  await card.getByRole('button', { name: 'Resolver' }).click();
  await expect(card.getByText('Encontré la mejor solución')).toBeVisible({ timeout: 20000 });
  expect([await shown(page, 'B5'), await shown(page, 'C5'), await shown(page, 'D5')]).toEqual(['3', '7', '37']);
  await expect(cell(page, 'B15')).toContainText('4.090');
  await expect(card.locator('.slv-tight')).not.toHaveCount(0);

  await card.getByRole('button', { name: 'volver a los valores de antes' }).click();
  await expect(cell(page, 'D5')).toHaveText('0');

  // The can: a setup typed by hand on the other sheet.
  await page.locator('.tabs .tab', { hasText: 'Lata' }).click();
  await card.getByLabel('Celda objetivo').fill('B8');
  await card.getByRole('button', { name: 'Mínimo' }).click();
  await card.getByLabel('Celdas que cambian').fill('B5');
  await card.getByRole('button', { name: 'Resolver' }).click();
  await expect(card.getByText('El modelo no es lineal')).toBeVisible({ timeout: 30000 });
  await expect(cell(page, 'B5')).toHaveText('5,419');
  await expect(cell(page, 'B6')).toHaveText('10,839');

  expect(problems).toEqual([]);
});

test('Solver: dice qué falta antes de resolver', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'La mezcla de producción');
  await rail(page, 'Explorar');
  const card = page.locator('.card', { hasText: 'Sujeto a las restricciones' });
  await card.getByLabel('Celdas que cambian').fill('E9');
  await card.getByRole('button', { name: 'Resolver' }).click();
  await expect(card.getByRole('alert')).toContainText('E9 tiene una fórmula');
  expect(problems).toEqual([]);
});
