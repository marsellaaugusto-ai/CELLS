import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, openExample, rail, shown } from './helpers';

// v4.12: Esc, Ctrl+Enter, F4, Ctrl+I, F9 paso a paso, 3D from the right click, Programas on the right.
const nameBox = (page: import('@playwright/test').Page) => page.getByLabel('Cuadro de nombre: celda o rango seleccionado');

test('Esc vuelve a la celda activa; Ctrl+Enter escribe en todo el bloque; F4 fija la referencia; Ctrl+I cursiva', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await cell(page, 'B2').click();
  await cell(page, 'C3').click({ modifiers: ['Shift'] });
  await expect(nameBox(page)).toHaveValue('B2:C3');
  await page.keyboard.press('Escape');
  await expect(nameBox(page)).toHaveValue('B2');

  await cell(page, 'C3').click({ modifiers: ['Shift'] });
  await page.keyboard.type('7');
  await page.keyboard.press('Control+Enter');
  for (const k of ['B2', 'B3', 'C2', 'C3']) expect(await shown(page, k)).toBe('7');

  await cell(page, 'E2').click();
  await page.keyboard.type('=B2');
  await page.keyboard.press('F4');
  await expect(page.getByLabel('Editar celda')).toHaveValue('=$B$2');
  await page.keyboard.press('F4');
  await expect(page.getByLabel('Editar celda')).toHaveValue('=B$2');
  await page.keyboard.press('Enter');

  await cell(page, 'B2').click();
  await page.keyboard.press('Control+i');
  await expect(cell(page, 'B2')).toHaveCSS('font-style', 'italic');
  expect(problems).toEqual([]);
});

test('F9 paso a paso: cada F9 hace una pasada del cálculo iterativo', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'mapa de temperaturas');
  await rail(page, 'Datos');
  await page.getByRole('button', { name: /Paso a paso/ }).click();
  const status = page.locator('.iter-status');
  await expect(status).toContainText('pasada 1');
  await page.locator('.grid-scroll').focus();
  await page.keyboard.press('F9');
  await expect(status).toContainText('pasada 2');
  await page.keyboard.press('F9');
  await expect(status).toContainText('pasada 3');
  await page.keyboard.press('Control+Alt+F9');
  await expect(status).toContainText('pasada 1');
  await page.getByRole('button', { name: /Paso a paso/ }).click();
  await expect(status).not.toContainText('pasada');
  expect(problems).toEqual([]);
});

test('clic derecho en un bloque: verlo en 3D (relieve o barras)', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'mapa de temperaturas');
  await cell(page, 'D11').click();
  await cell(page, 'H15').click({ modifiers: ['Shift'] });
  await cell(page, 'E12').click({ button: 'right' });
  await page.getByRole('button', { name: 'Ver D11:H15 en 3D: barras' }).click();
  await expect(page.getByRole('figure', { name: /Barras 3D/ }).locator('.v3-legend')).toContainText('5 columnas × 5 filas');
  expect(problems).toEqual([]);
});

test('Programas está en el riel derecho y su editor va a la derecha de la hoja', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await expect(page.getByRole('navigation', { name: 'Modos' }).getByRole('button', { name: 'Programas' })).toHaveCount(0);
  await page.getByRole('navigation', { name: /programas/ }).getByRole('button', { name: /Programas/ }).click();
  await page.locator('.pg-template', { hasText: 'Collatz 3z+1' }).first().click();
  await expect(page.locator('.work-side').getByRole('region', { name: 'Programa' }).locator('.pg-editor')).toBeVisible();
  // Closing the Programas tab hides the editor too (unless pinned).
  await page.getByRole('navigation', { name: /programas/ }).getByRole('button', { name: /Programas/ }).click();
  await expect(page.locator('.pg-editor')).toHaveCount(0);
  expect(problems).toEqual([]);
});
