import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// Análisis de contexto (Alt+C): the active cell's row and column on a heat scale, with what stands
// out marked and listed under the sheet; it goes away with Esc or when another panel is chosen.

test('análisis de contexto: calor, atípicos, vacíos, texto y unidades', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', 'Ensayo');
  await type(page, 'B1', 'Carga');
  await type(page, 'C1', 'Largo');
  const loads = ['12 kN', '11 kN', '13 kN', '1200 kN', '', 's/d', '12 kN', '11'];
  const lengths = ['2 m', '2,1 m', '2 m', '1,9 m', '2 m', '2,2 m', '2 m', '2,1 m'];
  for (const [i, v] of loads.entries()) {
    await type(page, `A${i + 2}`, `E${i + 1}`);
    if (v) await type(page, `B${i + 2}`, v);
    await type(page, `C${i + 2}`, lengths[i]);
  }
  await cell(page, 'B3').click();
  await page.keyboard.press('Alt+c');
  const strip = page.getByRole('status', { name: 'Análisis de contexto' });
  await expect(strip).toBeVisible();
  await expect(strip).toContainText('Columna B');
  await expect(strip).toContainText('«Carga»');
  await expect(cell(page, 'B5')).toHaveClass(/ctx-outlier/);
  await expect(cell(page, 'B6')).toHaveClass(/ctx-empty/);
  await expect(cell(page, 'B7')).toHaveClass(/ctx-text/);
  await expect(cell(page, 'B9')).toHaveClass(/ctx-unit-missing/);
  await expect(cell(page, 'B5')).toHaveAttribute('title', /100 veces más grande/);
  // The heat: the lowest blue, the highest red.
  await expect(cell(page, 'B4')).toHaveCSS('background-image', /rgba\(2\d\d, \d+, \d+/);

  // A chip goes to its cell, and the row and column follow the active cell.
  await strip.getByRole('button', { name: 'B5: fuera de rango' }).click();
  await expect(strip).toContainText('Fila 5');
  await cell(page, 'C4').click();
  await expect(strip).toContainText('Columna C');
  await expect(strip).toContainText('nada fuera de lo común');
  await expect(cell(page, 'B5')).not.toHaveClass(/ctx-outlier/);

  // Esc closes it; choosing a panel closes it too.
  await page.keyboard.press('Escape');
  await expect(strip).toBeHidden();
  await page.getByRole('button', { name: /Análisis de contexto/ }).click();
  await expect(strip).toBeVisible();
  await rail(page, 'Formato');
  await expect(strip).toBeHidden();
  expect(problems).toEqual([]);
});
