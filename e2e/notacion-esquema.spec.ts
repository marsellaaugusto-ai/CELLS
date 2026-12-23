import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail } from './helpers';

// «Como en el libro / Como en la planilla»: the functions of the diagram as a textbook writes
// them or as the cell does, kept in this browser.

test('el esquema escribe las funciones como en el libro o como en la planilla', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Método de rigidez con las matrices armadas');
  await cell(page, 'K29').click();
  await rail(page, 'Ecuación');
  const eq = page.getByRole('region', { name: 'Ecuación' });
  const sw = eq.getByRole('group', { name: 'Notación del esquema' });
  const card = eq.locator('.me-tarjeta', { hasText: 'K29' }).first();

  // The textbook: K_ff⁻¹ (an exponent −1), no MINVERSA.
  await expect(sw.getByRole('button', { name: 'Como en el libro' })).toHaveAttribute('aria-pressed', 'true');
  await expect(card).not.toContainText('MINVERSA');

  // As in the sheet: the Spanish names of the functions.
  await sw.getByRole('button', { name: 'Como en la planilla' }).click();
  await expect(card).toContainText('MINVERSA');
  await expect(card).toContainText('MMULT');

  // Kept in this browser.
  await page.reload();
  await cell(page, 'K29').click();
  await rail(page, 'Ecuación');
  await expect(page.getByRole('region', { name: 'Ecuación' }).getByRole('group', { name: 'Notación del esquema' }).getByRole('button', { name: 'Como en la planilla' })).toHaveAttribute('aria-pressed', 'true');
  expect(problems).toEqual([]);
});
