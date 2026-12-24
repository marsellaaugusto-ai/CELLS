import { expect, test } from '@playwright/test';
import { dockTab, openApp, openExample, rail } from './helpers';

// The right panel after its review: what is deleted there can be undone from the notice or with
// Ctrl+Z (the keyboard is back on the sheet), Editar opens its section, and Programas folds the
// left panel only while it is open.

test('a chart deleted from the panel comes back with Deshacer, or with Ctrl+Z', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'sistema francés');
  await dockTab(page, '2D');
  const panel = page.locator('.dock-panel');
  await expect(panel.locator('[data-chart-id]')).toHaveCount(2);
  // The chart's title shows once, in its head.
  await expect(panel.locator('.plot-title')).toHaveCount(0);

  await panel.getByRole('button', { name: /^Borrar / }).first().click();
  await expect(panel.locator('[data-chart-id]')).toHaveCount(1);
  await page.locator('.notice').getByRole('button', { name: 'Deshacer' }).click();
  await expect(panel.locator('[data-chart-id]')).toHaveCount(2);

  // After the button the keyboard is on the sheet: Ctrl+Z undoes the delete.
  await panel.getByRole('button', { name: /^Borrar / }).first().click();
  await expect(panel.locator('[data-chart-id]')).toHaveCount(1);
  await expect(page.locator('.grid-scroll')).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(panel.locator('[data-chart-id]')).toHaveCount(2);

  // Editar opens the chart's section, unfolded.
  await panel.locator('[data-chart-id]').first().getByRole('button', { name: 'Editar' }).click();
  await expect(page.getByRole('button', { name: /^Editar · / })).toHaveAttribute('aria-expanded', 'true');
  expect(problems).toEqual([]);
});

test('Programas folds the left panel while it is open, and a new program shows its card', async ({ page }) => {
  const problems = await openApp(page);
  await rail(page, 'Guía');
  await expect(page.locator('.app')).not.toHaveClass(/panel-hidden/);
  await rail(page, 'Programas');
  await expect(page.locator('.app')).toHaveClass(/panel-hidden/);
  await expect(page.locator('.notice')).toContainText('Vuelve a abrirse al salir de Programas');

  const panel = page.locator('.dock-panel');
  await panel.locator('.pg-template', { hasText: 'Collatz' }).first().click();
  const name = panel.getByLabel('Nombre del programa');
  await expect(name).toBeVisible();
  await name.fill('SUMA');
  await name.press('Enter');
  await expect(panel.getByRole('alert')).toContainText('SUMA ya es una función de la hoja');
  await name.fill('mi programa');
  await name.press('Enter');
  await expect(panel.getByRole('status')).toContainText('Se guardó como MI_PROGRAMA');

  // The ports are named for screen readers.
  await expect(page.locator('.pg-dot[aria-label^="Salida:"], .pg-dot[aria-label^="Salida :"]')).toHaveCount(0);

  await dockTab(page, '2D');
  await expect(page.locator('.app')).not.toHaveClass(/panel-hidden/);
  expect(problems).toEqual([]);
});
