import { expect, test, type Page } from '@playwright/test';
import { cell, newBook, openApp } from './helpers';

// Selecting as in Excel and Google Sheets: Shift, Ctrl, the headers, the name box, F8.

const selected = (page: Page) => page.locator('.cell.in-sel').evaluateAll((es) => es.map((e) => (e as HTMLElement).dataset.key).sort());
const nameBox = (page: Page) => page.getByLabel('Cuadro de nombre: celda o rango seleccionado');
const keys = (...ks: string[]) => [...ks].sort();

test('Shift + click selects the rectangle, Ctrl adds and takes out cells, and every block is shown', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await cell(page, 'B2').click();
  await cell(page, 'D4').click({ modifiers: ['Shift'] });
  expect(await selected(page)).toEqual(keys('B2', 'C2', 'D2', 'B3', 'C3', 'D3', 'B4', 'C4', 'D4'));
  await expect(nameBox(page)).toHaveValue('B2:D4');
  await expect(page.locator('.sel-frame.current')).toHaveCount(1);
  // Shift + click again changes the opposite corner, from the same start.
  await cell(page, 'C3').click({ modifiers: ['Shift'] });
  await expect(nameBox(page)).toHaveValue('B2:C3');

  // Ctrl + click: another block; Ctrl + Shift + click grows it.
  await cell(page, 'F1').click({ modifiers: ['Control'] });
  await cell(page, 'G2').click({ modifiers: ['Control', 'Shift'] });
  await expect(nameBox(page)).toHaveValue('B2:C3, F1:G2');
  await expect(page.locator('.sel-frame')).toHaveCount(2);
  await expect(page.locator('.col-head.on')).toHaveText(['B', 'C', 'F', 'G']);

  // Ctrl + click on a selected cell takes it out.
  await cell(page, 'C3').click({ modifiers: ['Control'] });
  expect(await selected(page)).not.toContain('C3');
  expect(await selected(page)).toContain('B3');
  expect(await selected(page)).toContain('F1');

  // Shift + Backspace: only the active cell.
  await cell(page, 'B2').click();
  await cell(page, 'C3').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Shift+Backspace');
  await expect(nameBox(page)).toHaveValue('B2');

  // Without Ctrl (a phone): the menu turns on adding blocks.
  await cell(page, 'B2').click({ button: 'right' });
  await page.getByRole('button', { name: /^Agregar otra selección/ }).click();
  await expect(page.getByText('Agregar a la selección (Mayús+F8)')).toBeVisible();
  await cell(page, 'D5').click();
  await expect(nameBox(page)).toHaveValue('B2, D5');
  await cell(page, 'D5').click({ button: 'right' });
  await page.getByRole('button', { name: /^Dejar de agregar/ }).click();
  await expect(page.getByText('Agregar a la selección (Mayús+F8)')).toBeHidden();
  expect(problems).toEqual([]);
});

test('headers with Shift and Ctrl, the name box and F8 / Shift + F8', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const col = (l: string) => page.getByRole('columnheader', { name: l, exact: true });
  const row = (n: string) => page.getByRole('rowheader', { name: n, exact: true });
  await col('B').click();
  await col('D').click({ modifiers: ['Shift'] });
  await expect(nameBox(page)).toHaveValue('B:D');
  await col('F').click({ modifiers: ['Control'] });
  await expect(nameBox(page)).toHaveValue('B:D, F:F');
  await row('3').click({ modifiers: ['Control'] });
  await expect(nameBox(page)).toHaveValue('B:D, F:F, 3:3');

  // Typing in the name box selects.
  await nameBox(page).click();
  await nameBox(page).fill('b2:c4; E6');
  await nameBox(page).press('Enter');
  await expect(nameBox(page)).toHaveValue('B2:C4, E6');
  expect(await selected(page)).toEqual(keys('B2', 'C2', 'B3', 'C3', 'B4', 'C4', 'E6'));
  await nameBox(page).click();
  await nameBox(page).fill('Z Z');
  await nameBox(page).press('Enter');
  await expect(page.getByText(/No entiendo «Z Z»/)).toBeVisible();

  // F8: the arrows and clicks grow the block without holding Shift.
  await cell(page, 'A1').click();
  await page.keyboard.press('F8');
  await expect(page.getByText('Extender selección (F8)')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(nameBox(page)).toHaveValue('A1:B2');
  await cell(page, 'C4').click();
  await expect(nameBox(page)).toHaveValue('A1:C4');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Extender selección (F8)')).toBeHidden();

  // Shift + F8: clicks add blocks without holding Ctrl.
  await cell(page, 'A1').click();
  await cell(page, 'B2').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Shift+F8');
  await cell(page, 'E5').click();
  await cell(page, 'G7').click();
  await expect(nameBox(page)).toHaveValue('A1:B2, E5, G7');
  await page.keyboard.press('Escape');

  // Ctrl + . : the active cell walks the corners.
  await cell(page, 'B2').click();
  await cell(page, 'D4').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+.');
  await expect(cell(page, 'D2')).toHaveClass(/active/);
  await expect(nameBox(page)).toHaveValue('B2:D4');
  expect(problems).toEqual([]);
});
