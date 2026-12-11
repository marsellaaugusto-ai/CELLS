import { expect, test, type Page } from '@playwright/test';
import { cell, newBook, openApp, shown, type } from './helpers';

// The editing tools of the toolbar and the right-click menu, used as a person would.

const select = async (page: Page, from: string, to: string) => {
  await cell(page, from).click();
  await cell(page, to).click({ modifiers: ['Shift'] });
};
const menu = async (page: Page, key: string, item: string | RegExp) => {
  await cell(page, key).click({ button: 'right' });
  await page.getByRole('button', { name: item }).click();
};

test('borders, format painter and clearing formats', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', 'Total');
  await select(page, 'A1', 'B2');
  await page.locator('.tool-borders summary').click();
  await page.getByLabel('Tipo de línea').selectOption('thick');
  await page.getByRole('button', { name: 'Bordes exteriores' }).click();
  await expect(cell(page, 'A1')).toHaveCSS('border-top-style', 'solid');
  expect(parseFloat(await cell(page, 'A1').evaluate((e) => getComputedStyle(e).borderTopWidth))).toBeGreaterThan(1.5);
  expect(await cell(page, 'B1').evaluate((e) => getComputedStyle(e).borderLeftWidth)).not.toBe(await cell(page, 'A1').evaluate((e) => getComputedStyle(e).borderLeftWidth));

  // Bold on A1, then the painter copies it onto D4.
  await cell(page, 'A1').click();
  await page.getByRole('button', { name: /^Negrita/ }).click();
  await page.getByRole('button', { name: 'Copiar formato (brocha)' }).click();
  await expect(page.locator('body')).toHaveClass(/painting/);
  await cell(page, 'D4').click();
  await expect(cell(page, 'D4')).toHaveCSS('font-weight', '700');
  await expect(page.locator('body')).not.toHaveClass(/painting/);

  // Borrar solo el formato keeps the text.
  await menu(page, 'A1', 'Borrar solo el formato');
  await expect(cell(page, 'A1')).not.toHaveCSS('font-weight', '700');
  expect(await shown(page, 'A1')).toBe('Total');
  expect(problems).toEqual([]);
});

test('Autosuma, paste values and transpose', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '2');
  await type(page, 'A2', '3');
  await type(page, 'A3', '=A1*A2');
  await cell(page, 'A4').click();
  await page.getByRole('button', { name: /^Autosuma/ }).click();
  expect(await shown(page, 'A4')).toBe('11');
  await cell(page, 'A4').click();
  await expect(page.locator('.formula input')).toHaveValue(/^=(SUM|SUMA)\(A1:A3\)$/);

  // Alt+= sums the row to the left.
  await type(page, 'B6', '4');
  await type(page, 'C6', '5');
  await cell(page, 'D6').click();
  await page.keyboard.press('Alt+Equal');
  expect(await shown(page, 'D6')).toBe('9');

  // Copy A3 (a formula) and paste only its value in C1.
  await cell(page, 'A3').click();
  await page.keyboard.press('Control+c');
  await menu(page, 'C1', 'Pegar solo valores');
  await cell(page, 'C1').click();
  await expect(page.locator('.formula input')).toHaveValue('6');
  // Ctrl+Shift+V does the same.
  await cell(page, 'C2').click();
  await page.keyboard.press('Control+Shift+v');
  await cell(page, 'C2').click();
  await expect(page.locator('.formula input')).toHaveValue('6');

  // A1:A2 transposed onto E1 → E1:F1.
  await select(page, 'A1', 'A2');
  await page.keyboard.press('Control+c');
  await menu(page, 'E1', 'Pegar transpuesto');
  expect([await shown(page, 'E1'), await shown(page, 'F1')]).toEqual(['2', '3']);
  expect(problems).toEqual([]);
});

test('hiding and showing rows and columns, and autofit by double click', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'B2', 'Un texto bastante largo para la columna');
  await page.getByRole('rowheader', { name: '2', exact: true }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Ocultar la fila 2' }).click();
  await expect(cell(page, 'B2')).toHaveCount(0);
  await page.getByRole('rowheader', { name: '1', exact: true }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Mostrar las filas ocultas' }).click();
  await expect(cell(page, 'B2')).toBeVisible();

  await page.getByRole('columnheader', { name: 'C', exact: true }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Ocultar la columna C' }).click();
  await expect(cell(page, 'C1')).toHaveCount(0);
  await page.getByRole('columnheader', { name: 'B', exact: true }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Mostrar las columnas ocultas' }).click();
  await expect(cell(page, 'C1')).toBeVisible();

  const before = (await cell(page, 'B1').boundingBox())!.width;
  await page.getByRole('columnheader', { name: 'B', exact: true }).locator('.col-resize').dblclick();
  const after = (await cell(page, 'B1').boundingBox())!.width;
  expect(after).toBeGreaterThan(before + 60);
  expect(problems).toEqual([]);
});

test('find and replace with Ctrl+F and Ctrl+H', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', 'costo fijo');
  await type(page, 'B3', 'Costo variable');
  await type(page, 'C5', 'margen');
  await cell(page, 'A1').click();
  await page.keyboard.press('Control+f');
  const find = page.getByLabel('Buscar', { exact: true });
  await expect(find).toBeFocused();
  await find.fill('costo');
  await expect(page.locator('.find-count')).toHaveText('1 de 2');
  await find.press('Enter');
  await expect(page.locator('.cell.active')).toHaveAttribute('data-key', 'A1');
  await find.press('Enter');
  await expect(page.locator('.cell.active')).toHaveAttribute('data-key', 'B3');
  await page.getByLabel('Mayúsculas y minúsculas').check();
  await expect(page.locator('.find-count')).toHaveText('1 de 1');

  await page.keyboard.press('Control+h');
  await page.getByLabel('Reemplazar con').fill('gasto');
  await page.getByRole('button', { name: 'Reemplazar todo' }).click();
  expect(await shown(page, 'A1')).toBe('gasto fijo');
  expect(await shown(page, 'B3')).toBe('Costo variable');
  await page.getByRole('button', { name: 'Deshacer (Ctrl+Z)' }).click();
  expect(await shown(page, 'A1')).toBe('costo fijo');
  await page.getByLabel('Buscar', { exact: true }).press('Escape');
  await expect(page.locator('.find-bar')).toHaveCount(0);
  expect(problems).toEqual([]);
});
