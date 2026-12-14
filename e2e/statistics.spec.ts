import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail } from './helpers';

// Datos → Estadística on the concrete example: the summary, the shape of a column (histogram,
// normality, fitted distributions), ANOVA and correlations; the summary written as formulas.

test('Datos → Estadística: resumen, forma, ANOVA y el resumen a la hoja', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Probetas de hormigón');
  await page.getByRole('textbox', { name: /Cuadro de nombre/ }).fill('B5:D29');
  await page.keyboard.press('Enter');
  await rail(page, 'Datos');
  const card = page.locator('section.card', { hasText: 'Estadística · B5:D29' });
  await expect(card).toBeVisible();
  await expect(card.getByRole('table', { name: 'Resumen' })).toContainText('Planta Sur');
  await expect(card.getByRole('figure', { name: 'Histograma de Planta Norte' })).toBeVisible();
  await expect(card).toContainText('Shapiro–Wilk');
  await expect(card.getByRole('table', { name: 'Distribuciones ajustadas' })).toContainText('mejor');
  await expect(card).toContainText('al menos una columna tiene otra media');
  await card.getByRole('combobox', { name: 'Variable' }).selectOption({ label: 'Planta Sur' });
  await expect(card.getByRole('figure', { name: 'Histograma de Planta Sur' })).toBeVisible();
  await card.getByRole('button', { name: 'Resumen a la hoja' }).click();
  // The first free place to the right of the data: column S.
  await expect(cell(page, 'S5')).toHaveText('Planta Norte');
  await expect(cell(page, 'S6')).toHaveText('24');
  await expect(page.getByText(/Resumen escrito en R5:U18/)).toBeVisible();
  expect(problems).toEqual([]);
});

test('Estadística: la curva del curado y la tabla de fallas', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Probetas de hormigón');
  await page.getByRole('textbox', { name: /Cuadro de nombre/ }).fill('F5:G25');
  await page.keyboard.press('Enter');
  await rail(page, 'Datos');
  const card = page.locator('section.card', { hasText: 'Estadística · F5:G25' });
  await card.getByRole('combobox', { name: 'Curva' }).selectOption('logaritmica');
  await expect(card).toContainText('·ln(x)');
  await page.getByRole('textbox', { name: /Cuadro de nombre/ }).fill('I5:L8');
  await page.keyboard.press('Enter');
  await expect(page.locator('section.card', { hasText: 'Estadística · I5:L8' })).toContainText('hay relación entre filas y columnas');
  expect(problems).toEqual([]);
});
