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
  await expect(page.locator('.formula input:not(.addr)')).toHaveValue('=B3*2');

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
  const bar = page.locator('.formula input:not(.addr)');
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

test('moving and zooming as in Excel and Google Sheets', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const active = page.locator('.cell.active');
  const grid = page.locator('.grid-scroll');
  await type(page, 'B2', '1');
  await type(page, 'C2', '2');
  await type(page, 'B3', '3');

  // Ctrl+A: the block of data first, then the whole sheet.
  await cell(page, 'B2').click();
  await page.keyboard.press('Control+a');
  await expect(page.locator('.col-head.on')).toHaveText(['B', 'C']);
  await page.keyboard.press('Control+a');
  // The whole sheet: every column drawn (only those in view are) is marked.
  await expect(page.locator('.col-head.on')).toHaveCount(await page.locator('.col-head').count());
  await expect(page.locator('.col-head.on').first()).toHaveText('A');

  // Shift+Space: the row; Ctrl+Space: the column.
  await cell(page, 'C3').click();
  await page.keyboard.press('Shift+Space');
  await expect(page.locator('.col-head.on')).toHaveCount(await page.locator('.col-head').count());
  await expect(page.locator('.row-head.on')).toHaveText(['3']);
  await cell(page, 'C3').click();
  await page.keyboard.press('Control+Space');
  await expect(page.locator('.col-head.on')).toHaveText(['C']);

  // Page Down moves a screen, and the view with it.
  await cell(page, 'A1').click();
  await page.keyboard.press('PageDown');
  const r = Number((await active.getAttribute('data-key'))!.slice(1));
  expect(r).toBeGreaterThan(8);
  expect(await grid.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
  await page.keyboard.press('PageUp');
  await expect(active).toHaveAttribute('data-key', 'A1');

  // AltGr (Ctrl + Alt on Windows) types characters such as @.
  await page.keyboard.down('Control');
  await page.keyboard.down('Alt');
  await page.keyboard.press('@');
  await page.keyboard.up('Alt');
  await page.keyboard.up('Control');
  await expect(page.getByLabel('Editar celda')).toHaveValue('@');
  await page.keyboard.press('Escape');

  // Zoom: Ctrl + Alt + plus, the menu of sizes, and fitting the selection.
  const pct = page.locator('.zoom-pct').first();
  await page.keyboard.press('Control+Alt+NumpadAdd');
  await expect(pct).toHaveText('110 %');
  await pct.click();
  await page.getByRole('menuitemradio', { name: '400 %', exact: true }).click();
  await expect(pct).toHaveText('400 %');
  await pct.click();
  await page.getByRole('menuitemradio', { name: '25 %', exact: true }).click();
  await expect(pct).toHaveText('25 %');
  await cell(page, 'B2').click({ force: true });
  await page.keyboard.press('Shift+ArrowDown');
  await pct.click();
  await page.getByRole('menuitem', { name: 'Ajustar a la selección' }).click();
  expect(parseInt(await pct.innerText())).toBeGreaterThan(150);
  await pct.click();
  await page.getByRole('menuitemradio', { name: '100 %', exact: true }).click();

  // Another sheet: Alt + ↓ goes to it, Alt + ↑ comes back; more columns at the end.
  await page.getByRole('button', { name: '+ 10 columnas' }).click();
  await expect(page.getByRole('grid')).toHaveAttribute('aria-colcount', '210');
  await page.getByRole('button', { name: 'Nueva hoja' }).click();
  await page.locator('.tabs .tab', { hasText: 'Hoja 1' }).first().click();
  await grid.focus();
  await page.keyboard.press('Control+Home');
  await expect(active).toHaveAttribute('data-key', 'A1');
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.locator('.tabs .tab[aria-current="page"]').first()).toHaveText(/Hoja 2/);
  await page.keyboard.press('Alt+ArrowUp');
  await expect(page.locator('.tabs .tab[aria-current="page"]').first()).toHaveText(/Hoja 1/);
  expect(problems).toEqual([]);
});

test('typing into a selected block: Enter and Tab walk through it', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const active = page.locator('.cell.active');
  // B2:C3 selected from B2: the active cell is B2, and stays there while the block grows.
  await cell(page, 'B2').click();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(active).toHaveAttribute('data-key', 'B2');
  await expect(page.locator('.formula .addr')).toHaveValue('B2:C3');

  // Enter goes down the column, then to the next one; the block stays selected.
  for (const v of ['1', '2', '3', '4']) {
    await page.keyboard.type(v);
    await page.keyboard.press('Enter');
  }
  expect([await shown(page, 'B2'), await shown(page, 'B3'), await shown(page, 'C2'), await shown(page, 'C3')]).toEqual(['1', '2', '3', '4']);
  await expect(active).toHaveAttribute('data-key', 'B2');
  await expect(page.locator('.formula .addr')).toHaveValue('B2:C3');

  // Tab goes along the row; Shift+Tab back.
  await page.keyboard.press('Tab');
  await expect(active).toHaveAttribute('data-key', 'C2');
  await page.keyboard.press('Tab');
  await expect(active).toHaveAttribute('data-key', 'B3');
  await page.keyboard.press('Shift+Tab');
  await expect(active).toHaveAttribute('data-key', 'C2');

  // An arrow leaves the block from the active cell.
  await page.keyboard.press('ArrowDown');
  await expect(active).toHaveAttribute('data-key', 'C3');
  await expect(page.locator('.formula .addr')).toHaveValue('C3');
  expect(problems).toEqual([]);
});

test('goal seek: the value of a cell that makes a formula reach a target, undoable', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '10');
  await type(page, 'A2', '=A1^2+1');
  await cell(page, 'A2').click();
  await page.locator('button.rail-btn', { hasText: 'Explorar' }).first().click();
  const card = page.locator('.card', { hasText: 'Buscar objetivo' });
  await card.getByLabel('Valor buscado').fill('50');
  await card.getByLabel('Celda que cambia').fill('A1');
  await card.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(card.getByRole('status')).toContainText('Listo');
  await expect(cell(page, 'A2')).toHaveText('50');
  await expect(cell(page, 'A1')).toHaveText('7');
  await cell(page, 'C3').click();
  await page.keyboard.press('Control+z');
  await expect(cell(page, 'A1')).toHaveText('10');
  expect(problems).toEqual([]);
});

test('selecting many cells: dragging, Shift + click and Ctrl + click for separate blocks', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const selected = () => page.evaluate(() => [...document.querySelectorAll('[aria-selected="true"]')].map((e) => (e as HTMLElement).dataset.key).join(','));
  // Drag from A1 to B2.
  const a = (await cell(page, 'A1').boundingBox())!, b = (await cell(page, 'B2').boundingBox())!;
  await page.mouse.move(a.x + 10, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 10, b.y + 10, { steps: 6 });
  await page.mouse.up();
  expect(await selected()).toBe('A1,B1,A2,B2');
  // Ctrl + click adds D4, Ctrl + drag adds F1:F2.
  await cell(page, 'D4').click({ modifiers: ['Control'] });
  expect(await selected()).toBe('A1,B1,A2,B2,D4');
  const f1 = (await cell(page, 'F1').boundingBox())!, f2 = (await cell(page, 'F2').boundingBox())!;
  await page.keyboard.down('Control');
  await page.mouse.move(f1.x + 10, f1.y + 10);
  await page.mouse.down();
  await page.mouse.move(f2.x + 10, f2.y + 10, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up('Control');
  expect(await selected()).toBe('A1,B1,F1,A2,B2,F2,D4');
  // Bold reaches every block.
  await page.getByRole('button', { name: /^N$|Negrita/ }).first().click();
  for (const k of ['A1', 'B2', 'D4', 'F2']) await expect(cell(page, k)).toHaveCSS('font-weight', '700');
  await expect(cell(page, 'C3')).not.toHaveCSS('font-weight', '700');
  // A plain click leaves one cell.
  await cell(page, 'C3').click();
  expect(await selected()).toBe('C3');
  expect(problems).toEqual([]);
});
