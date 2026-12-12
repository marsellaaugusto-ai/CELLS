import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// ENLACE brings a named cell of another book of the same store, and follows its changes.

async function archivo(page: import('@playwright/test').Page) {
  if (!(await page.locator('#book-name').isVisible())) await rail(page, 'Archivo');
}

async function renameBook(page: import('@playwright/test').Page, name: string) {
  await archivo(page);
  const field = page.locator('#book-name');
  await field.fill(name);
  await field.press('Enter');
  await expect(page.locator('.list-item[aria-current="true"]')).toContainText(name);
  await rail(page, 'Archivo');
  await expect(page.locator('#book-name')).toBeHidden();
}

async function openBook(page: import('@playwright/test').Page, name: string) {
  await archivo(page);
  await page.locator('.list-item .name', { hasText: name }).click();
  await expect(page.locator('.list-item[aria-current="true"]')).toContainText(name);
  await rail(page, 'Archivo');
  await expect(page.locator('#book-name')).toBeHidden();
}

test('ENLACE reads a name of another book and follows it when that book changes', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await renameBook(page, 'Dólar');
  await type(page, 'B2', '1500');
  await cell(page, 'B2').click();
  const box = page.locator('.formula .addr');
  await box.fill('dolar_blue');
  await box.press('Enter');
  await expect(box).toHaveValue('dolar_blue');

  await newBook(page);
  await renameBook(page, 'Resumen');
  await type(page, 'A1', '=ENLACE("Dólar"; "dolar_blue")*2');
  await expect(cell(page, 'A1')).toHaveText(/3[.,]?000/);
  await expect(cell(page, 'A1')).toHaveClass(/outside/);
  await expect(cell(page, 'A1')).toHaveAttribute('title', /Dólar/);

  // A name that isn't there says so.
  await type(page, 'A2', '=ENLACE("Dólar"; "nada")');
  await expect(cell(page, 'A2')).toHaveText('#REF!');

  // The builder of Datos → Libros enlazados writes the formula.
  await cell(page, 'A3').click();
  await rail(page, 'Datos');
  const card = page.locator('.card', { hasText: 'Libros enlazados' });
  await card.getByLabel('Libro para enlazar').selectOption({ label: 'Dólar' });
  await card.getByRole('button', { name: 'Poner en A3' }).click();
  await expect(cell(page, 'A3')).toHaveText(/1[.,]?500/);

  // The source changes; going back, the link reads it again.
  await openBook(page, 'Dólar');
  await type(page, 'B2', '1600');
  await openBook(page, 'Resumen');
  await expect(cell(page, 'A1')).toHaveText(/3[.,]?200/, { timeout: 15000 });
  expect(problems).toEqual([]);
});

test('a second tab sees the source change without reopening', async ({ page, context }) => {
  const problems = await openApp(page);
  await newBook(page);
  await renameBook(page, 'Precios');
  await type(page, 'A1', '10');
  await newBook(page);
  await type(page, 'A1', "=ENLACE(\"Precios\"; \"A1\")+1");
  await expect(cell(page, 'A1')).toHaveText('11');

  const other = await context.newPage();
  await openApp(other);
  await openBook(other, 'Precios');
  await type(other, 'A1', '20');
  await expect(cell(page, 'A1')).toHaveText('21', { timeout: 15000 });
  expect(problems).toEqual([]);
});
