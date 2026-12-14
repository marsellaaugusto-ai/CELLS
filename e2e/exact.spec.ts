import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, openExample, type } from './helpers';

// Exact calculation: fractions typed in formulas, chained without rounding, and the example's
// Hilbert matrix inverted exactly.

test('EXACTO y las funciones exactas en la hoja', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '=EXACTO("0,1 + 0,2")');
  await expect(cell(page, 'A1')).toHaveText('3/10');
  await type(page, 'A2', '=EXACTO("x^2 - 2"; "x"; A1)');
  await expect(cell(page, 'A2')).toHaveText('-191/100');
  await type(page, 'A3', '=DECIMAL.EXACTO("1/7")');
  await expect(cell(page, 'A3')).toHaveText('0,(142857)');
  await type(page, 'A4', '=FACT.EXACTO(25)');
  await expect(cell(page, 'A4')).toHaveText('15511210043330985984000000');
  // A power that has no exact answer: #VALUE! with the reason in the amber corner.
  await type(page, 'A5', '=EXACTO("2^(1/2)")');
  await expect(cell(page, 'A5')).toHaveText('#VALUE!');
  await cell(page, 'A5').click();
  await expect(page.locator('.calc-note-bar')).toContainText('exponente entero');
  expect(problems).toEqual([]);
});

test('el ejemplo: la inversa exacta de Hilbert son enteros', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'cuya inversa con decimales sale mal');
  await expect(cell(page, 'C6')).toHaveText('3/10');
  await expect(cell(page, 'C5')).toHaveText(/FALSO/);
  // The exact inverse, on the "Hilbert" sheet: H⁻¹(1,1) = 81 (A37), with decimals something else (A15).
  await page.locator('.tabs .tab', { hasText: 'Hilbert' }).click();
  await page.getByRole('textbox', { name: /Cuadro de nombre/ }).fill('A37');
  await page.keyboard.press('Enter');
  await expect(cell(page, 'A37')).toHaveText('81');
  await expect(cell(page, 'A15')).not.toHaveText('81');
  expect(problems).toEqual([]);
});
