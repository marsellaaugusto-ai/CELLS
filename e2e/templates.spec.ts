import { expect, test } from '@playwright/test';
import { cell, openApp, rail, shown, type } from './helpers';

// Archivo → Plantillas: open a ready-made book, type a date in it, save it as a template of my
// own without its numbers, and start another book from that.

test('plantillas', async ({ page }) => {
  const problems = await openApp(page);
  await rail(page, 'Archivo');
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Plantillas' }) });
  await card.getByRole('radiogroup', { name: 'Tipo de plantilla' }).getByRole('button', { name: 'Hogar' }).click();
  await expect(card.getByRole('button', { name: /^Usar la plantilla/ })).toHaveCount(3);
  await card.getByRole('button', { name: 'Usar la plantilla Control de gastos' }).click();
  await expect(page.locator('#book-name')).toHaveValue('Control de gastos');
  await expect(page.getByRole('button', { name: 'Filtro de Categoría' })).toBeVisible();
  expect(await shown(page, 'H13')).toBe('$ 206.900,00');

  // A new expense: the date typed as people write it becomes a date.
  await type(page, 'A13', '20/1/26');
  await type(page, 'C13', 'Supermercado');
  await type(page, 'E13', '1000');
  expect(await shown(page, 'A13')).toBe('20/01/2026');
  expect(await shown(page, 'H5')).toBe('$ 98.100,00');

  // Mine, without the typed numbers (the Archivo panel stays open).
  await card.getByRole('button', { name: 'Guardar este libro como plantilla' }).click();
  await card.getByLabel('Nombre de la plantilla').fill('Gastos de enero');
  await card.getByRole('button', { name: /Sin los números escritos/ }).click();
  await card.getByRole('button', { name: 'Guardar plantilla' }).click();
  await card.getByRole('button', { name: 'Usar mi plantilla Gastos de enero' }).click();
  await expect(page.locator('#book-name')).toHaveValue('Gastos de enero');
  await expect(cell(page, 'B5')).toHaveText('Compra del mes');
  expect(await shown(page, 'E5')).toBe('');
  expect(await shown(page, 'H13')).toBe('$ 0,00');

  await card.getByRole('button', { name: 'Borrar la plantilla Gastos de enero' }).click();
  await expect(card.getByText('Guardá un libro como plantilla')).toBeVisible();
  expect(problems).toEqual([]);
});
