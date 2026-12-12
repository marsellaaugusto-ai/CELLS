import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, shown, type } from './helpers';

// Filtros en encabezados: Ctrl+Mayús+L on a block, sort from a header's ▾, leave out some values,
// and the Datos card that counts the rows seen, shows them all again and takes the filters away.

test('filtros en encabezados', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const data = [['Zona', 'Ventas'], ['Norte', '1200'], ['Sur', '800'], ['Norte', '950'], ['', '300'], ['Este', '700']];
  for (const [i, [a, b]] of data.entries()) {
    if (a) await type(page, `A${i + 1}`, a);
    await type(page, `B${i + 1}`, b);
  }

  await cell(page, 'A3').click();
  await page.keyboard.press('Control+Shift+L');
  await expect(page.getByRole('button', { name: 'Filtro de Zona' })).toBeVisible();

  // Sort by Ventas, largest first: the header stays on top.
  await page.getByRole('button', { name: 'Filtro de Ventas' }).click();
  const ventas = page.getByRole('dialog', { name: 'Filtro de Ventas' });
  await expect(ventas.getByRole('checkbox')).toHaveCount(6); // Seleccionar todo + 5 values
  await ventas.getByRole('button', { name: 'Ordenar de Z a A' }).click();
  await expect(ventas).toHaveCount(0);
  expect(await shown(page, 'A1')).toBe('Zona');
  expect(await shown(page, 'B2')).toBe('1.200');
  expect(await shown(page, 'B6')).toBe('300');

  // Leave out Norte: its two rows are hidden, the button shows the column filters.
  await page.getByRole('button', { name: 'Filtro de Zona' }).click();
  const zona = page.getByRole('dialog', { name: 'Filtro de Zona' });
  await expect(zona.getByRole('checkbox', { name: /^\(Vacías\)/ })).toBeChecked();
  await zona.getByRole('checkbox', { name: /^Norte/ }).uncheck();
  await zona.getByRole('button', { name: 'Aceptar' }).click();
  await expect(cell(page, 'A2')).toHaveCount(0);
  await expect(cell(page, 'A3')).toHaveCount(0);
  await expect(cell(page, 'A4')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtro de Zona (filtrando)' })).toBeVisible();

  // The other column lists only what is still seen; a search narrows the list.
  await page.getByRole('button', { name: 'Filtro de Ventas' }).click();
  await expect(ventas.getByRole('checkbox')).toHaveCount(4);
  await ventas.getByLabel('Buscar valores').fill('3');
  await expect(ventas.getByRole('checkbox')).toHaveCount(2);
  await ventas.getByRole('checkbox', { name: 'Seleccionar los encontrados' }).uncheck();
  await ventas.getByLabel('Buscar valores').press('Enter');
  await expect(cell(page, 'A6')).toHaveCount(0);
  await expect(cell(page, 'A4')).toBeVisible();

  // Escape closes the menu without changes.
  await page.getByRole('button', { name: 'Filtro de Ventas (filtrando)' }).click();
  await page.keyboard.press('Escape');
  await expect(ventas).toHaveCount(0);

  await rail(page, 'Datos');
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Filtros en A1:B6' }) });
  await expect(card.getByRole('status')).toHaveText('Se ven 2 de 5 filas (filtran 2 columnas).');
  await card.getByRole('button', { name: 'Mostrar todo' }).click();
  await expect(cell(page, 'A2')).toBeVisible();
  await expect(card.getByRole('status')).toHaveText('Se ven las 5 filas.');
  await card.getByRole('button', { name: 'Quitar filtros' }).click();
  await expect(page.locator('.af-btn')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Poner filtros en A1:B6' })).toBeVisible();

  expect(problems).toEqual([]);
});
