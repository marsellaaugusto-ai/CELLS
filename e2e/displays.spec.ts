import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// The large panels (Programa, Esquema): at the right of the sheet or under it, pinned in other
// modes, folded, and in a window of their own; the zoom of the program and of its Gráfico; and a
// sheet wide enough to the right.

test('el panel Programa va a la derecha, queda fijado, se contrae y se abre en otra ventana', async ({ page, context }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await page.locator('.pg-template', { hasText: 'Collatz 3z+1' }).first().click();
  const program = page.getByRole('region', { name: 'Programa' });
  await expect(program.locator('.pg-editor')).toBeVisible();

  // To the right of the sheet, side by side (where it starts).
  await expect(page.locator('.work-side').getByRole('region', { name: 'Programa' })).toBeVisible();
  const sheetBox = (await page.getByRole('region', { name: 'Hoja' }).boundingBox())!;
  const progBox = (await program.boundingBox())!;
  expect(progBox.x).toBeGreaterThan(sheetBox.x + sheetBox.width - 2);

  // Pinned: it stays beside the sheet in another mode.
  await program.getByRole('button', { name: 'Mantener Programa en todos los modos' }).click();
  await rail(page, 'Datos');
  await expect(program.locator('.pg-editor')).toBeVisible();

  // Folded to a tab at the right, and back.
  await program.getByRole('button', { name: 'Contraer Programa' }).click();
  await expect(page.locator('.pg-editor')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mostrar Programa' }).click();
  await expect(program.locator('.pg-editor')).toBeVisible();

  // In a window of its own: the same live editor there; closing it brings the panel back.
  const [popup] = await Promise.all([context.waitForEvent('page'), program.getByRole('button', { name: 'Abrir Programa en una ventana aparte' }).click()]);
  await expect(popup.locator('.pg-editor')).toBeVisible();
  await expect(popup.locator('.pg-node').first()).toBeVisible();
  await expect(page.getByText('Programa · abierto en otra ventana')).toBeVisible();
  await popup.getByRole('button', { name: 'Volver a la app' }).click();
  await expect(program.locator('.pg-editor')).toBeVisible();

  // Back under the sheet, only in its own mode.
  await rail(page, 'Programas');
  await program.getByRole('button', { name: 'Mantener Programa en todos los modos' }).click();
  await program.getByRole('button', { name: 'Pasar Programa abajo de la hoja' }).click();
  await expect(page.locator('.work-main').getByRole('region', { name: 'Programa' })).toBeVisible();
  // Not pinned: it goes away with the Programas tab of the right rail.
  await page.locator('nav.right-rail button.rail-btn', { hasText: 'Programas' }).click();
  await expect(page.locator('.pg-editor')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('zoom en el programa (Ctrl + rueda, hasta 400 %) y en su gráfico', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await page.locator('.pg-template', { hasText: 'Collatz 3z+1' }).first().click();
  const zoom = page.getByRole('group', { name: 'Zoom del programa' }).locator('.zoom-pct');
  const before = Number((await zoom.textContent())!.replace(/\D/g, ''));
  const canvas = page.locator('.pg-canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Control');
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(async () => Number((await zoom.textContent())!.replace(/\D/g, ''))).toBeGreaterThan(before);
  await zoom.click();
  await page.getByRole('menuitemradio', { name: '400 %' }).click();
  await expect(zoom).toHaveText('400 %');

  // The Gráfico: closer with its + button, all of it again with Ver todo.
  const plot = page.getByRole('complementary', { name: 'Gráfico del recorrido' });
  const all = plot.getByRole('button', { name: 'Ver todo' });
  await expect(all).toBeDisabled();
  await plot.getByRole('button', { name: 'Acercar el gráfico' }).click();
  await expect(all).toBeEnabled();
  await all.click();
  await expect(all).toBeDisabled();
  // And wider, from the keyboard on its edge.
  const w0 = (await plot.boundingBox())!.width;
  await page.getByRole('separator', { name: 'Ancho del gráfico' }).focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await plot.boundingBox())!.width).toBeGreaterThan(w0 + 40);
  expect(problems).toEqual([]);
});

test('la hoja llega mucho más a la derecha (200 columnas, hasta GR)', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const grid = page.getByRole('grid');
  await expect(grid).toHaveAttribute('aria-colcount', '200');
  // Only the columns in view are drawn: going to the far right draws GR.
  await expect(page.getByRole('columnheader', { name: 'GR', exact: true })).toHaveCount(0);
  await grid.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await expect(page.getByRole('columnheader', { name: 'GR', exact: true })).toBeVisible();
  expect(problems).toEqual([]);
});

test('el esquema se fija en una celda, y angosto guarda sus botones en "⋯"', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '2');
  await type(page, 'B1', '=A1*3');
  await cell(page, 'B1').click();
  await rail(page, 'Ecuación');
  const eq = page.getByRole('region', { name: 'Ecuación' });
  const strip = eq.locator('.display-strip > span').first();
  await expect(strip).toContainText('!B1');

  // Fixed on B1: choosing another cell leaves the diagram where it was.
  await eq.getByRole('button', { name: 'Fijar celda' }).click();
  await cell(page, 'A1').click();
  await expect(strip).toContainText('!B1');
  await eq.getByRole('button', { name: 'Fijado en B1' }).click();
  await expect(strip).toContainText('!A1');

  // Beside the sheet it is narrow: the buttons go behind "⋯".
  await eq.getByRole('button', { name: 'Pasar Esquema a la derecha de la hoja' }).click();
  await expect(eq.getByRole('button', { name: 'Gráfico grande' })).toHaveCount(0);
  await eq.getByRole('button', { name: 'Más opciones del esquema' }).click();
  await expect(eq.getByRole('button', { name: 'Gráfico grande' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(eq.getByRole('button', { name: 'Gráfico grande' })).toHaveCount(0);
  // Under the sheet on a wide screen they fit in the row again (with a formula chosen: without
  // one the Esquema under the sheet is a slim bar with no buttons).
  await eq.getByRole('button', { name: 'Pasar Esquema abajo de la hoja' }).click();
  await cell(page, 'B1').click();
  await page.setViewportSize({ width: 1900, height: 900 });
  await expect(eq.getByRole('button', { name: 'Gráfico grande' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('en la ventana aparte andan deshacer, Ctrl+K y los menús', async ({ page, context }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '2');
  await type(page, 'B1', '=A1*3');
  await cell(page, 'B1').click();
  await rail(page, 'Ecuación');
  const eq = page.getByRole('region', { name: 'Ecuación' });
  const [popup] = await Promise.all([context.waitForEvent('page'), eq.getByRole('button', { name: 'Abrir Esquema en una ventana aparte' }).click()]);
  await expect(popup.locator('.equation-dag')).toBeVisible();

  // The right-click menu of a card opens in that window.
  await popup.locator('.equation-dag').click({ position: { x: 5, y: 5 } });
  await popup.keyboard.press('Control+z');
  await expect(cell(page, 'B1')).toHaveText('');
  await popup.keyboard.press('Control+y');
  await expect(cell(page, 'B1')).toHaveText('6');
  await popup.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Buscar' })).toBeVisible();
  await page.keyboard.press('Escape');
  await popup.getByRole('button', { name: 'Volver a la app' }).click();
  expect(problems).toEqual([]);
});
