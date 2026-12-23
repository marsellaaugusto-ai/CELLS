import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail } from './helpers';

// The levels of the equation diagram, from the particular to the general: Celda · Zona · Hoja ·
// Libro. Touching a card opens the level below; the path above goes back up.

test('los niveles del esquema: de la celda al libro y de vuelta a la celda', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Método de rigidez con las matrices armadas');
  await cell(page, 'K29').click();
  await rail(page, 'Ecuación');
  const eq = page.getByRole('region', { name: 'Ecuación' });
  const levels = eq.getByRole('group', { name: 'Nivel del esquema' });
  const path = eq.getByRole('navigation', { name: 'Ruta del esquema' });

  // It opens on the chosen cell.
  await expect(levels.getByRole('button', { name: 'Celda' })).toHaveAttribute('aria-pressed', 'true');
  await expect(path).toContainText('K29');

  // The book: one card for the one sheet.
  await levels.getByRole('button', { name: 'Libro' }).click();
  await expect(eq.locator('.me-tarjeta')).toHaveCount(1);
  await expect(eq.locator('.me-tarjeta')).toContainText('Viga');

  // Touching it opens the sheet, with a card per zone.
  await eq.locator('.me-tarjeta').click();
  await expect(levels.getByRole('button', { name: 'Hoja' })).toHaveAttribute('aria-pressed', 'true');
  await expect(path).toContainText('Viga');
  const zones = await eq.locator('.me-tarjeta').count();
  expect(zones).toBeGreaterThan(1);

  // The zone of the cell: θ = K_ff⁻¹ F_f among its cards; touching it goes back to the cell.
  await levels.getByRole('button', { name: 'Zona' }).click();
  const theta = eq.locator('.me-tarjeta', { hasText: 'K29' }).first();
  await expect(theta).toBeVisible();
  await theta.click();
  await expect(levels.getByRole('button', { name: 'Celda' })).toHaveAttribute('aria-pressed', 'true');
  await expect(path).toContainText('K29');

  // The path goes up: from the cell to the sheet.
  await path.getByRole('button', { name: 'Viga' }).click();
  await expect(levels.getByRole('button', { name: 'Hoja' })).toHaveAttribute('aria-pressed', 'true');
  expect(problems).toEqual([]);
});

test('las zonas se configuran y se renombran desde el panel Ecuación', async ({ page }) => {
  await openApp(page);
  await openExample(page, 'Método de rigidez con las matrices armadas');
  await cell(page, 'K29').click();
  await rail(page, 'Ecuación');
  const card = page.locator('.card', { hasText: 'Nombre de la zona de K29' });
  await card.getByLabel('Nombre de la zona de K29').fill('Sistema reducido');
  await card.getByRole('button', { name: 'Guardar nombre' }).click();
  const eq = page.getByRole('region', { name: 'Ecuación' });
  await expect(eq.getByRole('navigation', { name: 'Ruta del esquema' })).toContainText('Sistema reducido');
  // Without empty lines nor titles nor chains, the sheet is one zone.
  for (const name of ['Filas y columnas vacías', 'Filas de título (un texto solo a la izquierda)', 'Cadenas de cálculo (en una zona muy grande)'])
    await page.getByRole('button', { name }).click();
  await eq.getByRole('group', { name: 'Nivel del esquema' }).getByRole('button', { name: 'Hoja' }).click();
  await expect(eq.locator('.me-tarjeta')).toHaveCount(1);
});
