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
  // The formula opens with the range framed (as Excel); Enter writes it.
  await expect(page.getByLabel('Editar celda')).toHaveValue('=SUMA(A1:A3)');
  await expect(page.locator('.grid-frame.frame-point')).toBeVisible();
  // The arrows change the range: up from A3 leaves A1:A2, Shift+Down stretches it back.
  await page.keyboard.press('Shift+ArrowUp');
  await expect(page.getByLabel('Editar celda')).toHaveValue('=SUMA(A1:A2)');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Enter');
  expect(await shown(page, 'A4')).toBe('11');
  await cell(page, 'A4').click();
  await expect(page.locator('.formula input:not(.addr)')).toHaveValue(/^=(SUM|SUMA)\(A1:A3\)$/);

  // Alt+= sums the row to the left.
  await type(page, 'B6', '4');
  await type(page, 'C6', '5');
  await cell(page, 'D6').click();
  await page.keyboard.press('Alt+Equal');
  await page.keyboard.press('Enter');
  expect(await shown(page, 'D6')).toBe('9');

  // ( brings its ), the pointed address goes inside, and ) steps over the one already there.
  await cell(page, 'E8').click();
  await page.keyboard.type('=SUMA(');
  await expect(page.getByLabel('Editar celda')).toHaveValue('=SUMA()');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByLabel('Editar celda')).toHaveValue('=SUMA(E7)');
  await page.keyboard.type(')*2');
  await expect(page.getByLabel('Editar celda')).toHaveValue('=SUMA(E7)*2');
  await page.keyboard.press('Escape');

  // Copy A3 (a formula) and paste only its value in C1.
  await cell(page, 'A3').click();
  await page.keyboard.press('Control+c');
  await menu(page, 'C1', 'Pegar solo valores');
  await cell(page, 'C1').click();
  await expect(page.locator('.formula input:not(.addr)')).toHaveValue('6');
  // Ctrl+Shift+V does the same.
  await cell(page, 'C2').click();
  await page.keyboard.press('Control+Shift+v');
  await cell(page, 'C2').click();
  await expect(page.locator('.formula input:not(.addr)')).toHaveValue('6');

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

test('Quitar duplicados and Texto en columnas from the Datos panel', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  for (const [k, v] of [['A1', 'Nombre'], ['B1', 'Ciudad'], ['A2', 'Ana'], ['B2', 'Salta'], ['A3', 'Luis'], ['B3', 'Jujuy'], ['A4', 'ana'], ['B4', 'salta'], ['A5', 'Eva'], ['B5', 'Salta']])
    await type(page, k, v);
  await select(page, 'A1', 'B5');
  await menu(page, 'B5', 'Quitar duplicados…');
  const card = page.locator('.card', { hasText: 'Limpiar datos de A1:B5' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Quitar duplicados' }).click();
  await expect(page.getByText('Se quitó 1 fila repetida; quedan 3.')).toBeVisible();
  expect([await shown(page, 'A4'), await shown(page, 'A5')]).toEqual(['Eva', '']);
  // Compared only by the city: Luis (Jujuy) and the first Salta stay.
  await select(page, 'A1', 'B4');
  const card4 = page.locator('.card', { hasText: 'Limpiar datos de A1:B4' });
  await card4.getByRole('checkbox', { name: 'A · Nombre' }).uncheck();
  await card4.getByRole('button', { name: 'Quitar duplicados' }).click();
  expect([await shown(page, 'A2'), await shown(page, 'A3'), await shown(page, 'A4')]).toEqual(['Ana', 'Luis', '']);

  // Texto en columnas: "x;y;z" in D1:D2 → D:F.
  await type(page, 'D1', 'rojo;3;alto');
  await type(page, 'D2', 'azul;5;bajo');
  await select(page, 'D1', 'D2');
  await menu(page, 'D1', 'Texto en columnas…');
  const split = page.locator('.card', { hasText: 'Limpiar datos de D1:D2' });
  await split.getByLabel('Separador', { exact: true }).selectOption(';');
  await split.getByRole('button', { name: 'Separar en columnas' }).click();
  expect([await shown(page, 'D1'), await shown(page, 'E1'), await shown(page, 'F2')]).toEqual(['rojo', '3', 'bajo']);
  await page.getByRole('button', { name: 'Deshacer (Ctrl+Z)' }).click();
  expect(await shown(page, 'D1')).toBe('rojo;3;alto');
  expect(problems).toEqual([]);
});

test('Insertar función: search, fill the arguments, see the result and insert', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '4');
  await type(page, 'A2', '6');
  await select(page, 'A1', 'A2');
  await cell(page, 'B1').click({ modifiers: ['Control'] }); // a separate block: the active cell is B1
  await select(page, 'A1', 'A2');
  await page.getByRole('button', { name: /^Insertar función/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Insertar función' });
  await dialog.getByLabel('Buscar una función').fill('promedio');
  await dialog.getByRole('option', { name: /^PROMEDIO\b/ }).first().click();
  // The selection goes in the first box.
  await expect(dialog.getByRole('textbox').first()).toHaveValue('A1:A2');
  await expect(dialog.locator('.insert-fn-formula')).toContainText('→ 5');
  await dialog.getByRole('button', { name: 'Otra función' }).click();
  await dialog.getByLabel('Buscar una función').fill('cuota');
  await expect(dialog.getByRole('listbox').getByRole('option').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // Shift+F3 on C1: SUMA with a typed range.
  await cell(page, 'C1').click();
  await page.keyboard.press('Shift+F3');
  await dialog.getByLabel('Buscar una función').fill('suma');
  await dialog.getByRole('option', { name: /^SUMA\b/ }).first().click();
  await dialog.getByRole('textbox').first().fill('A1:A2');
  await dialog.getByRole('button', { name: 'Insertar' }).click();
  expect(await shown(page, 'C1')).toBe('10');
  expect(problems).toEqual([]);
});

test('row height: drag the edge under a row number, double click fits it, the menu resets it', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const h = async (k: string) => (await cell(page, k).boundingBox())!.height;
  const before = await h('A2');
  const edge = page.getByRole('rowheader', { name: '2', exact: true }).locator('.row-resize');
  const box = (await edge.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 40, { steps: 6 });
  // While dragging, a tip tells the size in points and pixels.
  await expect(page.getByRole('status').filter({ hasText: /^Alto: [\d,]+ \(\d+ píxeles\)$/ })).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.size-tip')).toHaveCount(0);
  expect(await h('A2')).toBeGreaterThan(before + 25);
  // Double click: back to what its content needs (empty → the default).
  await edge.dblclick();
  expect(Math.abs((await h('A2')) - before)).toBeLessThan(2);

  // Big letters in A3: double click makes room for them.
  await type(page, 'A3', 'Título');
  await cell(page, 'A3').click();
  await page.getByLabel('Tamaño de letra').selectOption('28');
  await page.getByRole('rowheader', { name: '3', exact: true }).locator('.row-resize').dblclick();
  expect(await h('A3')).toBeGreaterThan(before + 15);
  await page.getByRole('rowheader', { name: '3', exact: true }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Volver al alto normal' }).click();
  expect(Math.abs((await h('A3')) - before)).toBeLessThan(2);
  expect(problems).toEqual([]);
});
