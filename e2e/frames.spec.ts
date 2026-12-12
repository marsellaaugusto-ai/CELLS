import { expect, test } from '@playwright/test';
import { cell, openApp, openExample } from './helpers';

// What a tool is doing shows on the sheet while it works: the cells copied, the brush's source,
// the references of the formula being written (pointed with the mouse or the arrows) and the matches of Buscar.

const frames = (page: import('@playwright/test').Page, kind: string) => page.locator(`[data-frame="${kind}"]`);

test('copy, cut and the brush frame their cells until Esc or the paste', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Inventario');
  await cell(page, 'B2').click();
  await cell(page, 'C3').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+c');
  await expect(frames(page, 'copy')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(frames(page, 'copy')).toHaveCount(0);

  await cell(page, 'A8').click();
  await page.keyboard.press('Control+x');
  await expect(frames(page, 'cut')).toHaveCount(1);
  await cell(page, 'A12').click();
  await page.keyboard.press('Control+v');
  await expect(frames(page, 'cut')).toHaveCount(0);
  await expect(cell(page, 'A12')).toHaveText('Pintura 19 L');

  await cell(page, 'B2').click();
  await page.getByRole('button', { name: /Copiar formato \(brocha\)/ }).click();
  await expect(frames(page, 'paint')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(frames(page, 'paint')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('a formula shows its references while it is written, and the mouse and arrows point at cells', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Inventario');
  await cell(page, 'E2').dblclick();
  // The formula =C2*D2: two references, two colors; the formula bar shows what is typed.
  await expect(frames(page, 'ref')).toHaveCount(2);
  await page.keyboard.press('Escape');

  await cell(page, 'H2').click();
  await page.keyboard.type('=SUMA(');
  const a = (await cell(page, 'C2').boundingBox())!;
  const z = (await cell(page, 'C5').boundingBox())!;
  await page.mouse.move(a.x + 10, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(z.x + 10, z.y + 10, { steps: 5 });
  await page.mouse.up();
  const editor = page.getByLabel('Editar celda');
  await expect(editor).toHaveValue('=SUMA(C2:C5)');
  await expect(frames(page, 'point')).toHaveCount(1);
  await expect(page.getByLabel('Contenido de H2')).toHaveValue('=SUMA(C2:C5)');

  await page.keyboard.type(')+');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(editor).toHaveValue('=SUMA(C2:C5)+F2:F3');
  await page.keyboard.type('0');
  await expect(frames(page, 'point')).toHaveCount(0);
  await expect(frames(page, 'ref')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(frames(page, 'ref')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('Buscar lights every match', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Inventario');
  await page.keyboard.press('Control+f');
  await page.getByLabel('Buscar', { exact: true }).fill('Acero');
  await expect(frames(page, 'find')).toHaveCount(2);
  await page.keyboard.press('Enter');
  await expect(frames(page, 'find-current')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(frames(page, 'find')).toHaveCount(0);
  expect(problems).toEqual([]);
});
