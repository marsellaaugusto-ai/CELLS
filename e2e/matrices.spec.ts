import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail } from './helpers';

// Matrices in the equation diagram: an entry (where it is and what it comes from), the whole
// matrix (as one object fed by other matrices) and a stencil (a field's entry and its neighbours).

test('una entrada de K sale de una entrada de k₁ y otra de k₂, y se ve toda la matriz', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Método de rigidez con las matrices armadas');
  await cell(page, 'G22').click();
  await rail(page, 'Ecuación');
  const strip = page.getByLabel('Matriz de la celda');
  await expect(strip).toContainText('entrada (3, 3) de K [6×6] · armada celda por celda');
  await expect(strip.locator('td.cm-g-self')).toHaveCount(1);
  await expect(strip.locator('td.cm-g-a')).toHaveCount(1); // G15 in k₁
  await expect(strip.locator('td.cm-g-b')).toHaveCount(1); // J13 in k₂
  // The equation reads with the matrices' names.
  await expect(page.getByRole('region', { name: 'Ecuación' }).locator('.tj[data-n$="!G22"]')).toBeVisible();

  // The whole matrix: one card fed by k₁ and k₂, with their numbers.
  await strip.getByRole('button', { name: 'Ver toda la matriz' }).click();
  await expect(page.locator('.matrix-whole .dato[data-tipo="matriz"]')).toHaveCount(2);
  await expect(strip.getByRole('button', { name: 'Ver la entrada' })).toHaveAttribute('aria-pressed', 'true');
  expect(problems).toEqual([]);
});

test('elegir el rango entero de la matriz muestra toda la matriz', async ({ page }) => {
  await openApp(page);
  await openExample(page, 'Método de rigidez con las matrices armadas');
  await rail(page, 'Ecuación');
  await cell(page, 'E20').click();
  await cell(page, 'J25').click({ modifiers: ['Shift'] });
  await expect(page.locator('.matrix-whole .dato[data-tipo="matriz"]')).toHaveCount(2);
});

test('una celda de la placa: el estencil con sus cuatro vecinas', async ({ page }) => {
  await openApp(page);
  await openExample(page, 'Ecuación de Laplace con diferencias');
  await cell(page, 'H15').click();
  await rail(page, 'Ecuación');
  const strip = page.getByLabel('Matriz de la celda');
  await expect(strip).toContainText('bloque con una fórmula copiada');
  await expect(strip.locator('td.cm-g-self')).toHaveCount(1);
  await expect(strip.locator('td.cm-g-a')).toHaveCount(4);
});
