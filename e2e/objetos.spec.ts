import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// Objects in the equation diagram: a range read whole is a vector or matrix pill with its
// dimension, a VERDADERO/FALSO formula says if it holds, and formulas in a loop get a wire back.

test('un rango entero es un vector o una matriz, un control verifica y un bucle da la vuelta', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  for (let i = 1; i <= 10; i++) await type(page, `A${i}`, String(i));
  for (let i = 1; i <= 6; i++) {
    await type(page, `C${i}`, String(i));
    await type(page, `D${i}`, String(7 - i));
  }
  await type(page, 'F1', '=SUMA(A1:A10)');
  await type(page, 'F2', '=F1<=100');
  await type(page, 'F3', '=SUMA(C1:D6)+F1');
  await type(page, 'F4', '=F5/2+1');
  await type(page, 'F5', '=F4/2+1');
  await type(page, 'F6', '=F4+F3+SI(F2;1;0)');
  await cell(page, 'F6').click();
  await rail(page, 'Ecuación');
  const diagram = page.getByRole('region', { name: 'Ecuación' }).locator('.esc');
  const vector = diagram.locator('.dato[data-tipo="vector"]');
  await expect(vector).toContainText('A1:A10');
  await expect(vector).toContainText('n = 10');
  const matrix = diagram.locator('.dato[data-tipo="matriz"]');
  await expect(matrix).toContainText('C1:D6');
  await expect(matrix).toContainText('6×2');
  await expect(diagram.locator('.tj[data-n$="!F2"]')).toContainText('verifica');
  // F4 and F5 read each other: both are drawn, and the loop closes with a dotted wire back.
  await expect(diagram.locator('.tj[data-n$="!F4"]')).toBeVisible();
  await expect(diagram.locator('.tj[data-n$="!F5"]')).toBeVisible();
  await expect(diagram).toHaveAttribute('data-ciclo', 'si');
  await expect(diagram.getByText('↻ iterativo').first()).toBeVisible();
  expect(problems).toEqual([]);
});
