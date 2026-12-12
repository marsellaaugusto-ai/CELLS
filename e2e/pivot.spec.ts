import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, shown, type } from './helpers';

const DATA = [
  ['Zona', 'Producto', 'Mes', 'Ventas'],
  ['Norte', 'Tornillo', 'ene', '10'],
  ['Sur', 'Tuerca', 'ene', '4'],
  ['Norte', 'Tuerca', 'feb', '6'],
  ['Norte', 'Tornillo', 'feb', '5'],
  ['Sur', 'Tornillo', 'feb', '7'],
];

test('tabla dinámica: se arma desde Datos, sigue a los datos y se edita', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  for (const [i, row] of DATA.entries()) for (const [j, v] of row.entries()) await type(page, `${'ABCD'[j]}${i + 1}`, v);
  await cell(page, 'B3').click();
  await rail(page, 'Datos');
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Tabla dinámica' }) });
  await expect(card).toContainText('A1:D6');
  // The proposal: Zona down, Ventas summed.
  await expect(card.getByRole('button', { name: 'Zona en Filas' })).toHaveAttribute('aria-pressed', 'true');
  await expect(card.getByRole('button', { name: 'Ventas en Valores' })).toHaveAttribute('aria-pressed', 'true');
  await card.getByRole('button', { name: 'Mes en Columnas' }).click();
  await expect(card.getByLabel('Vista previa')).toContainText('Norte');
  await card.getByRole('button', { name: 'Crear tabla dinámica' }).click();

  // A new sheet with one formula that spills the table.
  await expect(page.locator('.tabs .tab', { hasText: 'Tabla dinámica' })).toBeVisible();
  await expect(cell(page, 'A1')).toBeVisible();
  expect(await shown(page, 'B1')).toBe('ene');
  expect(await shown(page, 'A3')).toBe('Norte');
  expect(await shown(page, 'C3')).toBe('11');
  expect(await shown(page, 'D5')).toBe('32');
  await expect(cell(page, 'A2')).toHaveClass(/pv-head/);
  await expect(cell(page, 'B5')).toHaveClass(/pv-total/);

  // It follows the data.
  await page.locator('.tabs .tab').first().click();
  await type(page, 'D2', '100');
  await page.locator('.tabs .tab', { hasText: 'Tabla dinámica' }).click();
  await expect(cell(page, 'D5')).toHaveText('122');

  // With a cell of it selected, the card edits it.
  await cell(page, 'B3').click();
  if (!(await page.locator('aside.panel[aria-label="Panel Datos"]').isVisible())) await rail(page, 'Datos');
  const edit = page.locator('.card', { has: page.getByRole('heading', { name: 'Tabla dinámica en A1' }) });
  await edit.getByRole('button', { name: 'Mes en Columnas' }).click();
  await edit.getByLabel('Calcular').selectOption('COUNTA');
  await edit.getByRole('button', { name: 'Aplicar cambios' }).click();
  await expect(cell(page, 'B2')).toHaveText('3');
  await expect(cell(page, 'A4')).toHaveText('Total');
  expect(problems).toEqual([]);
});
