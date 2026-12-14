import { expect, test, type Page } from '@playwright/test';
import { cell, openApp } from './helpers';

// Right click → Tamaño de las celdas (v4.11): square cells for a simulation, or a size of one's own.
const size = async (page: Page, key: string) => {
  const b = (await cell(page, key).boundingBox())!;
  return { w: Math.round(b.width), h: Math.round(b.height) };
};

async function openSizing(page: Page) {
  await cell(page, 'B2').click();
  await cell(page, 'D4').click({ modifiers: ['Shift'] });
  await cell(page, 'C3').click({ button: 'right' });
  await page.getByRole('button', { name: 'Tamaño de las celdas…' }).click();
  return page.getByRole('dialog', { name: 'Tamaño de las celdas' });
}

test('celdas cuadradas desde el clic derecho, y Ctrl+Z las devuelve', async ({ page }) => {
  const problems = await openApp(page);
  const before = await size(page, 'C3');
  const dialog = await openSizing(page);
  await expect(dialog).toContainText('el ancho de las columnas B a D y el alto de las filas 2 a 4');
  await dialog.getByRole('button', { name: '20', exact: true }).click();
  await expect(dialog).toContainText('20 × 20 px · cuadradas');
  await dialog.getByRole('button', { name: 'Aplicar' }).click();
  await expect(dialog).toBeHidden();
  expect(await size(page, 'C3')).toEqual({ w: 20, h: 20 });
  expect(await size(page, 'D4')).toEqual({ w: 20, h: 20 });
  expect((await size(page, 'E5')).w).toBe(before.w);
  await page.keyboard.press('Control+z');
  expect(await size(page, 'C3')).toEqual(before);
  expect(problems).toEqual([]);
});

test('tamaño personalizado: con Cuadradas el alto sigue al ancho; sin eso, cada uno por su lado', async ({ page }) => {
  const problems = await openApp(page);
  let dialog = await openSizing(page);
  const ancho = dialog.getByRole('spinbutton', { name: 'Ancho' });
  await dialog.getByLabel('Cuadradas: el alto sigue al ancho').check();
  await ancho.fill('34');
  await expect(dialog.getByRole('spinbutton', { name: 'Alto' })).toHaveValue('34');
  await ancho.press('Enter');
  await expect(dialog).toBeHidden();
  expect(await size(page, 'B2')).toEqual({ w: 34, h: 34 });

  dialog = await openSizing(page);
  await dialog.getByLabel('Cuadradas: el alto sigue al ancho').uncheck();
  await dialog.getByRole('spinbutton', { name: 'Ancho' }).fill('90');
  await dialog.getByRole('spinbutton', { name: 'Alto' }).fill('40');
  await dialog.getByRole('button', { name: 'Aplicar' }).click();
  expect(await size(page, 'C3')).toEqual({ w: 90, h: 40 });

  dialog = await openSizing(page);
  await dialog.getByRole('button', { name: 'Volver al tamaño normal' }).click();
  expect(await size(page, 'C3')).toEqual({ w: 112, h: 28 });
  expect(problems).toEqual([]);
});
