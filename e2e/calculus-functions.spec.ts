import { expect, test } from '@playwright/test';
import { cell, dockTab, newBook, openApp, openExample, shown, type } from './helpers';

// DERIVAR, DERIVADA, INTEGRAR: values, the derivative written out, and the note on a cell where
// the derivative doesn't exist (amber corner, its text below the sheet).

test('DERIVAR, DERIVADA e INTEGRAR en la hoja, con el aviso de un pico', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '=DERIVAR("x^3"; 2)');
  await type(page, 'A2', '=DERIVADA("x^2 sen(x)")');
  await type(page, 'A3', '=INTEGRAR("sen(x)"; 0; PI())');
  await type(page, 'A4', '=DERIVAR("abs(x)"; 0)');
  await expect.poll(() => shown(page, 'A1')).toBe('12');
  expect(await shown(page, 'A2')).toBe('2x·sen(x) + x²·cos(x)');
  expect(await shown(page, 'A3')).toBe('2');
  expect(await shown(page, 'A4')).toBe('#NUM!');
  await expect(cell(page, 'A4')).toHaveClass(/calc-note/);
  await expect(cell(page, 'A4')).toHaveAttribute('title', /pico/);
  await cell(page, 'A4').click();
  await expect(page.getByRole('note')).toContainText('pico en x = 0');
  expect(problems).toEqual([]);
});

test('el ejemplo Derivadas e integrales abre su lienzo f, f′ y ∫f', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Derivadas e integrales');
  await expect(cell(page, 'B7')).toHaveText('sen(x) + x·cos(x)');
  await dockTab(page, 'Lienzos');
  await expect(page.getByText(/f′\(x\) = sen\(x\) \+ x·cos\(x\)/).first()).toBeVisible();
  await expect(cell(page, 'B26')).toHaveText('#NUM!');
  expect(problems).toEqual([]);
});
