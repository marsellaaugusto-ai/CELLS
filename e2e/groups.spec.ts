import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, shown, type } from './helpers';

// Groups: a block of cells protected from accidental changes that keeps calculating; a double
// click offers to open it, and then it can be edited until it is closed.

test('a group keeps calculating, holds back edits, and opens with a double click', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '2');
  await type(page, 'B1', '=A1*10');
  await type(page, 'B2', '=B1+1');

  // Group B1:B2 from the Compartir panel.
  await cell(page, 'B1').click();
  await page.keyboard.press('Shift+ArrowDown');
  await rail(page, 'Compartir');
  const card = page.locator('.card', { hasText: 'Grupos' });
  await card.getByLabel('Nombre del grupo').fill('Cálculo');
  await card.getByRole('button', { name: 'Agrupar B1:B2' }).click();
  await expect(page.locator('.group-tag')).toHaveText(/Cálculo/);

  // Still calculating: a change of its data reaches it.
  await type(page, 'A1', '3');
  await expect(cell(page, 'B2')).toHaveText('31');

  // Typing over it, deleting it or pasting on it does nothing (and says why).
  await cell(page, 'B1').click();
  await page.keyboard.type('99');
  await expect(page.getByLabel('Editar celda')).toHaveCount(0);
  await page.keyboard.press('Delete');
  expect(await shown(page, 'B1')).toBe('30');
  await expect(page.locator('.notice, [role="alert"]').filter({ hasText: 'grupo protegido' }).first()).toBeVisible();

  // Double click → Editar grupo: the cell opens for editing.
  await cell(page, 'B1').dblclick();
  await page.getByRole('menu').getByRole('button', { name: /Editar grupo/ }).click();
  await expect(page.locator('.group-editing')).toContainText('Cálculo');
  const editor = page.getByLabel('Editar celda');
  await expect(editor).toHaveValue('=A1*10');
  await editor.fill('=A1*100');
  await page.keyboard.press('Enter');
  await expect(cell(page, 'B1')).toHaveText('300');
  await expect(cell(page, 'B2')).toHaveText('301');

  // Leaving it closes it: it's protected again.
  await cell(page, 'D4').click();
  await expect(page.locator('.group-editing')).toHaveCount(0);
  await cell(page, 'B2').click();
  await page.keyboard.press('Delete');
  expect(await shown(page, 'B2')).toBe('301');

  // Desagrupar: editable directly again.
  await card.getByRole('button', { name: 'Desagrupar Cálculo' }).click();
  await cell(page, 'B2').click();
  await page.keyboard.press('Delete');
  await expect(cell(page, 'B2')).toHaveText('');
  expect(problems).toEqual([]);
});
