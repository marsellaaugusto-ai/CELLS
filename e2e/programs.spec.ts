import { expect, test, type Locator, type Page } from '@playwright/test';
import { newBook, openApp, rail, shown, type } from './helpers';

// Programas: a program from an example, used in the sheet as a function; a wire drawn with the
// mouse; a formula changed on a node; the rounds gone through one by one.

const template = (page: Page, title: string) => page.locator('.pg-template', { hasText: title }).first().click();

/** Drags from one port's dot to another's, as a person does. */
async function drawWire(page: Page, from: Locator, to: Locator) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await page.mouse.up();
}

test('un programa con nodos se usa en la hoja como una función', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Collatz');
  const editor = page.locator('.pg-editor');
  await expect(editor.locator('.pg-frame')).toHaveCount(1);
  await expect(page.locator('.pg-list-item', { hasText: 'COLLATZ' })).toBeVisible();

  await type(page, 'A1', '27');
  await type(page, 'B1', '=COLLATZ(A1;"pasos")');
  await type(page, 'C1', '=COLLATZ(A1)');
  await type(page, 'D1', '=PROGRAMA("COLLATZ"; 7; "motivo")');
  await expect.poll(() => shown(page, 'B1')).toBe('111');
  await expect.poll(() => shown(page, 'C2')).toBe('82');
  await expect.poll(() => shown(page, 'D1')).toContain('condición cumplida');

  // Recorrer: the rounds with the sample value (7), one by one.
  await page.getByRole('button', { name: 'Vuelta siguiente' }).click();
  await expect(page.locator('.pg-round')).toHaveText('vuelta 1 de 16');
  await page.getByRole('button', { name: 'Vuelta siguiente' }).click();
  await expect(page.locator('.pg-round')).toHaveText('vuelta 2 de 16');
  // n₂ = 22 is divisible by 2: the first case is the one taken.
  await expect(editor.locator('.pg-case').first()).toHaveClass(/pg-chosen/);
  await page.getByRole('button', { name: 'Ver el final' }).click();

  // Changing a node changes the sheet: with the sumando at −1, 3n−1 falls into a cycle instead of reaching 1.
  const sumando = editor.locator('.pg-node-value').nth(2).getByLabel('Valor', { exact: true });
  await expect(editor.locator('.pg-node-value').nth(2).getByLabel('Nombre del valor')).toHaveValue('sumando');
  await sumando.fill('-1');
  await sumando.press('Enter');
  await type(page, 'E1', '=COLLATZ(5;"motivo")');
  await expect.poll(() => shown(page, 'E1')).toMatch(/^ciclo/);
  expect(problems).toEqual([]);
});

test('se conecta un cable arrastrando de una salida a una entrada', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  const editor = page.locator('.pg-editor');
  await editor.getByRole('button', { name: '+ Salida' }).click();
  const outputs = editor.locator('.pg-node-output');
  await expect(outputs).toHaveCount(2);
  const fresh = outputs.nth(1);
  await expect(fresh.locator('.pg-result')).toHaveText('= #NAME?');
  const formulaOut = editor.locator('.pg-node-formula [data-pg-dir="out"]');
  await drawWire(page, formulaOut, fresh.locator('[data-pg-dir="in"]'));
  await expect(fresh.locator('.pg-result')).toHaveText('= 10');
  await expect(editor.locator('.pg-wire')).toHaveCount(3);
  // In the sheet: the first output by default, the new one by its name.
  await type(page, 'A1', '=MI.PROGRAMA(2)');
  await type(page, 'A2', '=MI.PROGRAMA(2; "resultado2")');
  await expect.poll(() => shown(page, 'A1')).toBe('5');
  await expect.poll(() => shown(page, 'A2')).toBe('5');
  expect(problems).toEqual([]);
});

test('un paso extra en el medio de un cable', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  const editor = page.locator('.pg-editor');
  const output = editor.locator('.pg-node-output');
  await expect(output.locator('.pg-result')).toHaveText('= 10');
  // The wire from the formula to the output, picked with the mouse.
  const wires = editor.locator('.pg-wire-hit');
  await expect(wires).toHaveCount(2);
  // The middle of its box is on the curve.
  await wires.nth(1).click({ force: true });
  await editor.getByRole('button', { name: 'Agregar un paso en el cable' }).click();
  await expect(editor.locator('.pg-node-formula')).toHaveCount(2);
  await expect(output.locator('.pg-result')).toHaveText('= 10');
  const node = editor.locator('.pg-node-formula', { hasText: 'paso' });
  // Formulas are shown as math; a click opens the field.
  await node.getByRole('button', { name: 'Editar Fórmula' }).click();
  const step = node.getByLabel('Fórmula', { exact: true });
  await expect(step).toHaveValue('x');
  await step.fill('x+1');
  await step.press('Enter');
  await expect(output.locator('.pg-result')).toHaveText('= 11');
  await type(page, 'A1', '=MI.PROGRAMA(3)');
  await expect.poll(() => shown(page, 'A1')).toBe('11');
  expect(problems).toEqual([]);
});

test('cada punto de conexión queda sobre el borde de su nodo, donde llegan los cables', async ({ page }) => {
  await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  const editor = page.locator('.pg-editor');
  for (const kind of ['input', 'formula', 'output']) {
    const node = (await editor.locator(`.pg-node-${kind}`).boundingBox())!;
    for (const dot of await editor.locator(`.pg-node-${kind} .pg-dot`).all()) {
      const d = (await dot.boundingBox())!;
      const cx = d.x + d.width / 2;
      const edge = (await dot.getAttribute('data-pg-dir')) === 'out' ? node.x + node.width : node.x;
      expect(Math.abs(cx - edge), `${kind}`).toBeLessThan(3);
    }
  }
});
