import { expect, test } from '@playwright/test';
import { cell, dockTab, newBook, openApp, openExample, rail, type } from './helpers';

// Formato → Formato condicional: rules added from the editor paint the sheet, apply in order,
// stop the ones below, and go away; the example's diverging scale is shared with its 3D view.

const select = async (page: import('@playwright/test').Page, ref: string) => {
  await page.getByRole('textbox', { name: /Cuadro de nombre/ }).fill(ref);
  await page.keyboard.press('Enter');
};

test('reglas desde el editor: valor, repetidos, orden, parar y quitar', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  for (const [k, v] of [['A1', '1'], ['A2', '5'], ['A3', '1'], ['A4', '7'], ['A5', '2']]) await type(page, k, v);
  await select(page, 'A1:A5');
  await rail(page, 'Formato');
  const card = page.locator('section.card', { hasText: 'Formato condicional · A1:A5' });
  await expect(card).toContainText('La selección no tiene reglas.');

  // Greater than 3: red.
  await card.getByRole('combobox', { name: 'Tipo de regla' }).selectOption('valor');
  await card.getByRole('textbox', { name: 'Valor', exact: true }).fill('3');
  await card.getByRole('button', { name: 'Agregar' }).click();
  await expect(cell(page, 'A4')).toHaveCSS('background-color', 'rgb(255, 199, 206)');
  await expect(cell(page, 'A1')).not.toHaveCSS('background-color', 'rgb(255, 199, 206)');

  // Repeated values in yellow, below: A1 and A3.
  await card.getByRole('combobox', { name: 'Tipo de regla' }).selectOption('duplicados');
  await card.getByRole('combobox', { name: 'Estilo' }).selectOption({ label: 'Amarillo, texto marrón' });
  await card.getByRole('button', { name: 'Agregar' }).click();
  await expect(cell(page, 'A3')).toHaveCSS('background-color', 'rgb(255, 235, 156)');
  const rules = card.getByRole('list', { name: 'Reglas de la selección' }).getByRole('listitem');
  await expect(rules).toHaveCount(2);
  await expect(rules.nth(0)).toContainText('Valor mayor que 3');
  await expect(rules.nth(1)).toContainText('Valores repetidos');

  // A formula rule written in Spanish, relative to A1: =A1=MAX($A$1:$A$5) in bold green, on top.
  await card.getByRole('combobox', { name: 'Tipo de regla' }).selectOption('formula');
  await card.getByRole('textbox', { name: 'Fórmula de la regla' }).fill('=A1=MAX($A$1:$A$5)');
  await card.getByRole('combobox', { name: 'Estilo' }).selectOption({ label: 'Verde claro, texto verde' });
  await card.getByRole('checkbox', { name: 'Arriba de las demás' }).check();
  await card.getByRole('button', { name: 'Agregar' }).click();
  await expect(rules).toHaveCount(3);
  await expect(rules.nth(0)).toContainText('Fórmula: =A1=MAX($A$1:$A$5)');
  // A4 (7) is the max: green wins over red, the first rule that matches.
  await expect(cell(page, 'A4')).toHaveCSS('background-color', 'rgb(198, 239, 206)');

  // Moving the red rule up puts it first.
  await card.getByRole('button', { name: 'Subir regla 2' }).click();
  await expect(rules.nth(0)).toContainText('Valor mayor que 3');
  await expect(cell(page, 'A4')).toHaveCSS('background-color', 'rgb(255, 199, 206)');

  // Removing it: A2 (5) is plain again.
  await card.getByRole('button', { name: 'Quitar regla 1' }).click();
  await expect(rules).toHaveCount(2);
  await expect(cell(page, 'A2')).not.toHaveCSS('background-color', 'rgb(255, 199, 206)');
  expect(problems).toEqual([]);
});

test('el ejemplo: escala divergente con centro, bandas y la misma paleta en 3D', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'escala divergente centrada en 0');
  // A negative anomaly is blue-ish, a positive one red-ish (Azul ↔ rojo centered at 0).
  const color = async (k: string) => (await cell(page, k).evaluate((el) => getComputedStyle(el).backgroundColor)).match(/\d+/g)!.map(Number);
  const [r1, , b1] = await color('B6');
  const [r2, , b2] = await color('M21');
  expect(b1).toBeGreaterThan(r1);
  expect(r2).toBeGreaterThan(b2);
  await select(page, 'B6:M21');
  await rail(page, 'Formato');
  const card = page.locator('section.card', { hasText: 'Formato condicional · B6:M21' });
  await expect(card).toContainText('Escala Azul ↔ rojo');
  await expect(card.getByRole('figure', { name: 'Leyenda de la escala' })).toContainText('0');
  // The 3D bars take the sheet's colors and its legend.
  await dockTab(page, '3D');
  await expect(page.locator('.v3-own')).toBeVisible();
  expect(problems).toEqual([]);
});

test('las reglas siguen a sus celdas al insertar una fila, y deshacer las vuelve', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  for (const [k, v] of [['A1', '1'], ['A2', '5'], ['A3', '7']]) await type(page, k, v);
  await select(page, 'A1:A3');
  await rail(page, 'Formato');
  const card = page.locator('section.card', { hasText: 'Formato condicional · A1:A3' });
  await card.getByRole('combobox', { name: 'Tipo de regla' }).selectOption('formula');
  await card.getByRole('textbox', { name: 'Fórmula de la regla' }).fill('=A1>A$1');
  await card.getByRole('button', { name: 'Agregar' }).click();
  const red = 'rgb(255, 199, 206)';
  await expect(cell(page, 'A2')).toHaveCSS('background-color', red);
  // A row above everything: the values and their colors move down together.
  await cell(page, 'A1').click();
  const box = (await cell(page, 'A1').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  await page.getByRole('menu').getByRole('button', { name: 'Insertar 1 fila arriba' }).click();
  await expect(cell(page, 'A3')).toHaveCSS('background-color', red);
  await expect(cell(page, 'A4')).toHaveCSS('background-color', red);
  await expect(cell(page, 'A2')).not.toHaveCSS('background-color', red);
  await expect(cell(page, 'A1')).not.toHaveCSS('background-color', red);
  await page.keyboard.press('Control+z');
  await expect(cell(page, 'A2')).toHaveCSS('background-color', red);
  await expect(cell(page, 'A4')).not.toHaveCSS('background-color', red);
  expect(problems).toEqual([]);
});

test('vista previa de bandas y la regla de atípicos', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const xs = ['10', '11', '9', '10', '12', '10', '40', '11'];
  for (let i = 0; i < xs.length; i++) await type(page, `A${i + 1}`, xs[i]);
  await select(page, 'A1:A8');
  await rail(page, 'Formato');
  const card = page.locator('section.card', { hasText: 'Formato condicional · A1:A8' });
  // The scale shows its histogram before it is added; bands add their cuts on top.
  await expect(card.getByRole('img', { name: /Vista previa: histograma de 8 números/ })).toBeVisible();
  await card.getByRole('combobox', { name: 'Tipo de regla' }).selectOption('bandas');
  await card.getByRole('textbox', { name: 'Cortes' }).fill('10; 20');
  await expect(card.locator('.cf-preview-cut')).toHaveCount(2);
  // Outliers: only the 40.
  await card.getByRole('combobox', { name: 'Tipo de regla' }).selectOption('atipicos');
  await expect(card.locator('.cf-preview')).toHaveCount(0);
  await card.getByRole('button', { name: 'Agregar' }).click();
  await expect(card.getByRole('list', { name: 'Reglas de la selección' })).toContainText('Atípicos: a más de 2 desvíos del promedio');
  await expect(cell(page, 'A7')).toHaveCSS('background-color', 'rgb(255, 199, 206)');
  await expect(cell(page, 'A5')).not.toHaveCSS('background-color', 'rgb(255, 199, 206)');
  expect(problems).toEqual([]);
});
