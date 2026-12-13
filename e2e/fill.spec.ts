import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, type } from './helpers';

// The fill handle: dragged, it copies a cell's formula to the cells beside it (each adjusted to
// its place); a double click fills down as far as the data next to it goes.

test('arrastrar el cuadro de relleno copia la fórmula y el doble clic rellena hasta el final', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  for (const [k, v] of [['A1', '1'], ['A2', '2'], ['A3', '3'], ['A4', '4']]) await type(page, k, v);
  await type(page, 'B1', '=A1*2');
  await cell(page, 'B1').click();

  const handle = page.locator('.fill-handle');
  const from = (await handle.boundingBox())!;
  const to = (await cell(page, 'B3').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(cell(page, 'B2')).toHaveText('4');
  await expect(cell(page, 'B3')).toHaveText('6');
  await expect(cell(page, 'B4')).toHaveText('');

  // Double click: down as far as the column beside it goes (B ends at row 3), as in Excel.
  await type(page, 'C1', '=A1+10');
  await cell(page, 'C1').click();
  await page.locator('.fill-handle').dblclick();
  await expect(cell(page, 'C3')).toHaveText('13');
  await expect(cell(page, 'C4')).toHaveText('');
  expect(problems).toEqual([]);
});

test('meses y fechas siguen solos, y las opciones de relleno cambian lo que se escribió', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', 'Enero');
  await type(page, 'B1', '5');
  await cell(page, 'A1').click();
  await page.keyboard.press('Shift+ArrowRight');
  const handle = page.locator('.fill-handle');
  const from = (await handle.boundingBox())!;
  const to = (await cell(page, 'B3').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height - 3);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(cell(page, 'A3')).toHaveText('Marzo');
  await expect(cell(page, 'B3')).toHaveText('5');

  // Rellenar serie: the lone number goes on too.
  await page.getByRole('button', { name: 'Opciones de relleno' }).click();
  await page.getByRole('menuitemradio', { name: 'Rellenar serie' }).click();
  await expect(cell(page, 'B3')).toHaveText('7');
  // Copiar celdas: no series at all.
  await page.getByRole('button', { name: 'Opciones de relleno' }).click();
  await page.getByRole('menuitemradio', { name: 'Copiar celdas' }).click();
  await expect(cell(page, 'A3')).toHaveText('Enero');
  // Another selection: the options go away.
  await cell(page, 'D5').click();
  await expect(page.getByRole('button', { name: 'Opciones de relleno' })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('con el mouse quieto sobre una herramienta, un cartel dice qué hace', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const bold = page.getByRole('toolbar', { name: 'Formato' }).getByRole('button').nth(4);
  const said = await bold.getAttribute('title');
  await bold.hover();
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await expect(page.getByRole('tooltip')).toHaveText(said!, { timeout: 5000 });
  // While it shows, the browser's own tip is held back; it comes back when the mouse leaves.
  await page.mouse.move(5, 5);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await expect(bold).toHaveAttribute('title', said!);
  expect(problems).toEqual([]);
});
