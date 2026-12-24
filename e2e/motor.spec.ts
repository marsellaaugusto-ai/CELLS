import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail } from './helpers';

// The new Esquema (motor-esquemas' main): turned on from the strip, it draws the chosen cell and the
// formulas that feed it as cards, in R3 or R2, and going back shows the older diagram again.

// wide enough for the Esquema's strip to show its buttons (narrow, they go behind "⋯")
test.use({ viewport: { width: 2200, height: 1000 } });

test('el Esquema nuevo dibuja la fórmula y las que la alimentan', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'superficie de Flamm');
  await cell(page, 'B12').click();
  await rail(page, 'Ecuación');
  const eq = page.getByRole('region', { name: 'Ecuación' });
  const toggle = () => eq.getByRole('button', { name: 'Esquema nuevo' }).click();
  await toggle();
  const view = eq.locator('.motor-view');
  // B12, and the two formulas it reads (B7 and B8)
  await expect(view.locator('.tj')).toHaveCount(3);
  await expect(view).toContainText('B12');
  await expect(view.locator('.esc')).toHaveClass(/\br3\b/);
  await eq.getByRole('button', { name: 'R2', exact: true }).click();
  await expect(view.locator('.esc')).toHaveClass(/\br2\b/);
  await view.screenshot({ path: 'test-results/esquema-nuevo.png' });
  await toggle();
  await expect(view).toHaveCount(0);
  expect(problems).toEqual([]);
});
