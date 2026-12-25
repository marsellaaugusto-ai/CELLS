import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail } from './helpers';

// The Esquema (motor-esquemas): it draws the chosen cell and the formulas that feed it as cards, in
// R3 or R2; the skin is kept with the book.

// wide enough for the Esquema's strip to show its buttons (narrow, they go behind "⋯")
test.use({ viewport: { width: 2200, height: 1000 } });

test('el Esquema dibuja la fórmula y las que la alimentan, en R3 o R2', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'superficie de Flamm');
  await cell(page, 'B12').click();
  await rail(page, 'Ecuación');
  const eq = page.getByRole('region', { name: 'Ecuación' });
  const view = eq.locator('.equation-dag');
  // B12, and the two formulas it reads (B7 and B8)
  await expect(view.locator('.tj')).toHaveCount(3);
  await expect(view).toContainText('B12');
  await expect(view.locator('.esc')).toHaveClass(/\br3\b/);
  await eq.getByRole('button', { name: 'R2', exact: true }).click();
  await expect(view.locator('.esc')).toHaveClass(/\br2\b/);
  await view.screenshot({ path: 'test-results/esquema-nuevo.png' });
  // kept with the book: drawn again in R2
  await cell(page, 'B7').click();
  await expect(view.locator('.esc')).toHaveClass(/\br2\b/);
  // «Personalizar»: a stroke for each color, kept with the book too
  await view.getByRole('button', { name: 'Personalizar' }).click();
  await page.getByText('Un trazo por color').click();
  await expect(view.locator('.esc')).toHaveClass(/trazos-por-color/);
  await cell(page, 'B8').click();
  await expect(view.locator('.esc')).toHaveClass(/trazos-por-color/);
  expect(problems).toEqual([]);
});
