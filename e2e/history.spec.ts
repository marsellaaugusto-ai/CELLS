import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, shown, type } from './helpers';

// The book's history: an automatic version at the first edit, a named one, comparing with now,
// going back (which Ctrl+Z undoes) and opening one as a copy.

test('versions: saved by themselves and by hand, compared, restored and undone', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '5');
  // newBook leaves the Archivo panel open.
  const card = page.locator('.card', { hasText: 'Historial de versiones' });
  // The book as it was opened (empty), kept a moment after the first edit.
  await expect(card.locator('.version-item')).toHaveCount(1, { timeout: 8000 });
  await expect(card.locator('.version-item').first()).toContainText('Automática · 0 celdas');

  await card.getByLabel('Nombre de la versión').fill('con un 5');
  await card.getByRole('button', { name: 'Guardar versión' }).click();
  await expect(card.locator('.version-item').first()).toContainText('con un 5 · 1 celda');

  await type(page, 'A1', '7');
  await type(page, 'B2', 'nuevo');
  await card.locator('.version-item', { hasText: 'con un 5' }).getByRole('button').first().click();
  await expect(card.locator('.version-detail')).toContainText('2 celdas distintas en Hoja 1 (A1, B2)');
  await card.getByRole('button', { name: 'Volver a esta versión' }).click();
  await expect(cell(page, 'A1')).toHaveText('5');
  expect(await shown(page, 'B2')).toBe('');
  // What there was before going back is in the history too.
  await expect(card.locator('.version-item').first()).toContainText('Antes de volver');

  await cell(page, 'C3').click();
  await page.keyboard.press('Control+z');
  await expect(cell(page, 'A1')).toHaveText('7');
  await expect(cell(page, 'B2')).toHaveText('nuevo');

  // A copy: a new book with the version's content.
  await card.locator('.version-item', { hasText: 'con un 5' }).getByRole('button').first().click();
  await card.getByRole('button', { name: 'Abrir como copia' }).click();
  await expect(page.locator('.app-head-file')).toContainText('(Hoy');
  await expect(cell(page, 'A1')).toHaveText('5');
  expect(problems).toEqual([]);
});
