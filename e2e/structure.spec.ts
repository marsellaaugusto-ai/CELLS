import { expect, test, type Page } from '@playwright/test';
import { cell, newBook, openApp, shown, type } from './helpers';

// Rows and columns with the mouse, as a person does: select them by their number or letter,
// right click, insert or delete; the formulas of the book follow, as in Excel.

/** A right click in the middle of an element, with a real pointer. */
async function rightClick(page: Page, target: ReturnType<Page['locator']>) {
  const box = (await target.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
}
const menuItem = (page: Page, name: string | RegExp) => page.getByRole('menu').getByRole('button', { name });

test('insert and delete rows and columns from the right-click menu; formulas follow', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '1');
  await type(page, 'A2', '2');
  await type(page, 'A3', '3');
  await type(page, 'B1', '=SUMA(A1:A3)');
  await type(page, 'C1', '=A3*10');

  // Right click on A2 → insert a row above: the data moves down and the formulas follow.
  await rightClick(page, cell(page, 'A2'));
  await menuItem(page, 'Insertar 1 fila arriba').click();
  expect([await shown(page, 'A2'), await shown(page, 'A3'), await shown(page, 'A4')]).toEqual(['', '2', '3']);
  await cell(page, 'B1').click();
  await expect(page.getByLabel('Contenido de B1')).toHaveValue('=SUMA(A1:A4)');
  await expect(cell(page, 'C1')).toHaveText('30');

  // A click on a row's number selects it; its menu deletes it.
  await page.getByRole('rowheader', { name: '2', exact: true }).click();
  await expect(page.locator('.formula .addr')).toHaveText('A2:Z2');
  await rightClick(page, page.getByRole('rowheader', { name: '2', exact: true }));
  await menuItem(page, 'Eliminar la fila 2').click();
  expect([await shown(page, 'A2'), await shown(page, 'A3')]).toEqual(['2', '3']);
  await cell(page, 'B1').click();
  await expect(page.getByLabel('Contenido de B1')).toHaveValue('=SUMA(A1:A3)');

  // Columns: insert one to the left of A; formulas move right.
  await rightClick(page, page.getByRole('columnheader', { name: 'A', exact: true }));
  await menuItem(page, 'Insertar 1 columna a la izquierda').click();
  await expect(cell(page, 'D1')).toHaveText('30');
  await cell(page, 'D1').click();
  await expect(page.getByLabel('Contenido de D1')).toHaveValue('=B3*10');

  // Deleting the row a formula reads leaves #REF!, and Ctrl+Z brings it back.
  await rightClick(page, page.getByRole('rowheader', { name: '3', exact: true }));
  await menuItem(page, 'Eliminar la fila 3').click();
  await expect(cell(page, 'D1')).toHaveText('#REF!');
  await cell(page, 'F6').click();
  await page.keyboard.press('Control+z');
  await expect(cell(page, 'D1')).toHaveText('30');
  expect(problems).toEqual([]);
});

test('a protected group can be moved by inserting before it, not split', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A2', '5');
  await type(page, 'A3', '6');
  // Group A2:A3 from the menu.
  await cell(page, 'A2').click();
  await page.keyboard.press('Shift+ArrowDown');
  await rightClick(page, cell(page, 'A3'));
  await menuItem(page, /Agrupar A2:A3/).click();
  await expect(page.locator('.group-tag')).toBeVisible();
  // Inside the group: refused, with a notice.
  await cell(page, 'A3').click();
  await rightClick(page, cell(page, 'A3'));
  await menuItem(page, 'Insertar 1 fila arriba').click();
  await expect(page.locator('.notice').filter({ hasText: 'grupo protegido' }).first()).toBeVisible();
  expect(await shown(page, 'A3')).toBe('6');
  // Above it: the group moves down.
  await rightClick(page, cell(page, 'A1'));
  await menuItem(page, 'Insertar 1 fila arriba').click();
  expect([await shown(page, 'A3'), await shown(page, 'A4')]).toEqual(['5', '6']);
  expect(problems).toEqual([]);
});
