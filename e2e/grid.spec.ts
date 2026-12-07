import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, shown, type } from './helpers';

// The grid as in Excel or Sheets: typing, moving, pointing at cells while writing a formula,
// copying with relative references, filling and undoing.

test('typing, formulas and pointing at cells', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '5');
  await page.keyboard.type('7');
  await page.keyboard.press('ArrowRight'); // typed over the cell: the arrow saves and moves
  await page.keyboard.type('=A2*2');
  await page.keyboard.press('Enter');
  expect([await shown(page, 'A1'), await shown(page, 'A2'), await shown(page, 'B2')]).toEqual(['5', '7', '14']);

  // = then a click on a cell writes its address; + then another.
  await cell(page, 'B1').click();
  await page.keyboard.type('=');
  await cell(page, 'A1').click();
  await page.keyboard.type('+');
  await cell(page, 'A2').click();
  await expect(page.getByLabel('Editar celda')).toHaveValue('=A1+A2');
  await page.keyboard.press('Enter');
  expect(await shown(page, 'B1')).toBe('12');

  // A click elsewhere while editing saves and selects that cell.
  await cell(page, 'C1').click();
  await page.keyboard.type('hola');
  await cell(page, 'D5').click();
  expect(await shown(page, 'C1')).toBe('hola');
  await expect(page.locator('.cell.active')).toHaveAttribute('data-key', 'D5');
  expect(problems).toEqual([]);
});

test('copy, fill, Ctrl+D and undo', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '5');
  await type(page, 'A2', '7');
  await type(page, 'B2', '=A2*2');
  // Copied one row down and one to the right, =A2*2 becomes =B3*2.
  await cell(page, 'B2').click();
  await page.keyboard.press('Control+c');
  await cell(page, 'C3').click();
  await page.keyboard.press('Control+v');
  await cell(page, 'C3').click();
  await expect(page.locator('.formula input')).toHaveValue('=B3*2');

  // The fill handle continues the series 5, 7 → 9, 11, 13.
  await cell(page, 'A1').click();
  await cell(page, 'A2').click({ modifiers: ['Shift'] });
  const handle = (await page.locator('.fill-handle').boundingBox())!;
  const to = (await cell(page, 'A5').boundingBox())!;
  await page.mouse.move(handle.x + 4, handle.y + 4);
  await page.mouse.down();
  await page.mouse.move(to.x + 20, to.y + 10, { steps: 8 });
  await page.mouse.up();
  expect([await shown(page, 'A3'), await shown(page, 'A4'), await shown(page, 'A5')]).toEqual(['9', '11', '13']);

  // Ctrl+D copies B2 down: B3 = A3*2, B4 = A4*2.
  await cell(page, 'B2').click();
  await cell(page, 'B4').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+d');
  expect([await shown(page, 'B3'), await shown(page, 'B4')]).toEqual(['18', '22']);
  await page.keyboard.press('Control+z');
  expect(await shown(page, 'B3')).toBe('');

  await cell(page, 'A1').click();
  await page.keyboard.press('Control+ArrowDown');
  await expect(page.locator('.cell.active')).toHaveAttribute('data-key', 'A5');
  expect(problems).toEqual([]);
});

test('the formula bar: Enter saves, Escape drops the draft', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const bar = page.locator('.formula input');
  await cell(page, 'A1').click();
  await bar.click();
  await bar.fill('42');
  await page.keyboard.press('Escape');
  expect(await shown(page, 'A1')).toBe('');
  await bar.click();
  await bar.fill('43');
  await page.keyboard.press('Enter');
  expect(await shown(page, 'A1')).toBe('43');
  // A click on another cell saves what was typed in the bar.
  await cell(page, 'B1').click();
  await bar.click();
  await bar.fill('=A1*2');
  await cell(page, 'C5').click();
  expect(await shown(page, 'B1')).toBe('86');
  expect(problems).toEqual([]);
});

test('formula autocomplete: suggests, writes the name and shows the arguments', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await cell(page, 'A1').click();
  await page.keyboard.type('4');
  await page.keyboard.press('Enter');
  await cell(page, 'B1').click();
  await page.keyboard.type('=rai');
  const list = page.getByRole('listbox', { name: 'Funciones' });
  await expect(list).toContainText('RAIZ(número)');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Editar celda')).toHaveValue('=RAIZ(');
  await expect(page.getByRole('tooltip')).toContainText('RAIZ(número)');
  // Esc closes the help first, and the edit stays open.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await page.keyboard.type('A1)');
  await page.keyboard.press('Enter');
  await expect(cell(page, 'B1')).toHaveText('2');
  // A click on a suggestion writes it too.
  await cell(page, 'C1').click();
  await page.keyboard.type('=1+ab');
  await list.getByRole('option', { name: /ABS/ }).click();
  await page.keyboard.type('-3)');
  await page.keyboard.press('Enter');
  await expect(cell(page, 'C1')).toHaveText('4');
  expect(problems).toEqual([]);
});

test('Ctrl+K finds a cell, a function and an example', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const box = page.getByLabel('Buscar acciones, funciones, ejemplos o una celda');

  await page.keyboard.press('Control+k');
  await box.fill('c7');
  await expect(page.locator('.cmdk-item.on .cmdk-title')).toHaveText('Ir a C7');
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  await expect(page.locator('.cell.active')).toHaveAttribute('data-key', 'C7');

  // A function opens the cell editor with its name written.
  await page.keyboard.press('Control+k');
  await box.fill('promedio');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Editar celda')).toHaveValue('=PROMEDIO(');
  await page.keyboard.press('Escape');

  // Esc closes without doing anything; the button opens it too.
  await page.getByRole('button', { name: '⌕ Buscar' }).click();
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);

  await page.keyboard.press('Control+k');
  await box.fill('gauss paso');
  await expect(page.locator('.cmdk-item.on .cmdk-group')).toHaveText('Ejemplo');
  await page.keyboard.press('Enter');
  await expect(page.locator('.tabs .tab', { hasText: 'Descomposiciones' }).first()).toBeVisible();
  expect(problems).toEqual([]);
});
