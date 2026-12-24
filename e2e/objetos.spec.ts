import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// Objects in the equation diagram: a range read whole is a vector or matrix pill with its
// dimension, a VERDADERO/FALSO formula says if it holds, and a loop gets a return cable.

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
  const diagram = page.getByRole('region', { name: 'Ecuación' }).locator('.me-esquema');
  await expect(diagram.locator('.me-dato .me-vector')).toContainText('A1:A10');
  await expect(diagram.locator('.me-dato .me-vector')).toContainText('n = 10');
  await expect(diagram.locator('.me-dato .me-matriz')).toContainText('[6×2]');
  await expect(diagram.locator('.me-pt.me-pt-matriz').first()).toBeAttached();
  await expect(diagram.locator('.me-cable.me-t-vector')).toHaveCount(1);
  await expect(diagram.locator('.me-tarjeta.me-verifica .me-estado')).toHaveText('verifica');
  await expect(diagram.locator('.me-cable.me-vuelta')).toHaveCount(1);
  await expect(diagram.locator('.me-rotulo.me-vuelta')).toHaveText('↻ iterativo');
  expect(problems).toEqual([]);
});
