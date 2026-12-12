import { expect, test } from '@playwright/test';
import { openApp, openExample, rail } from './helpers';

// Explorar → escenarios, tornado y Monte Carlo on the Finanzas example (data C4:C8, VAN and TIR in G11:G12).

const FINANZAS = 'Un proyecto con VAN, TIR';

test('escenarios, tornado y Monte Carlo sobre el proyecto', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, FINANZAS);
  await rail(page, 'Explorar');

  await page.getByLabel('Datos que cambian').fill('C4:C8');
  await page.getByLabel('Resultados que se miran').fill('G11:G12');
  await page.getByLabel('Resultados que se miran').press('Enter');
  await expect(page.locator('.chip.in')).toHaveCount(5);
  await expect(page.locator('.chip.out')).toHaveCount(2);

  // Escenarios: save the current values, then make the second one with a lower flow.
  await page.getByLabel('Nombre del escenario').fill('Base');
  await page.getByRole('button', { name: 'Guardar los valores de ahora' }).click();
  await page.getByRole('button', { name: 'Guardar los valores de ahora' }).click();
  const table = page.getByRole('table', { name: 'Escenarios comparados' });
  await expect(table.locator('thead th')).toHaveText(['', 'Actual', 'Base', 'Escenario 2']);
  const flow = table.getByLabel(/en Escenario 2$/).nth(1);
  await flow.fill('5000');
  await flow.press('Enter');
  const van = table.locator('tr.result').first().locator('td');
  await expect(van.nth(2)).not.toHaveText(await van.nth(1).innerText());
  await expect(van.nth(0)).toHaveClass(/best/);
  await expect(van.nth(2)).not.toHaveClass(/best/);

  // Tornado: one bar per datum, each with both ends.
  const rows = page.locator('.tornado-rows li');
  await expect(rows).toHaveCount(5);
  await expect(rows.first().locator('.t-seg')).toHaveCount(2);

  // Monte Carlo: a short run fills the bar, the stats and the histogram.
  await page.getByLabel('Corridas').selectOption('500');
  await page.getByRole('button', { name: 'Simular' }).click();
  await expect(page.getByRole('status').filter({ hasText: '500 de 500 corridas' })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('progressbar', { name: 'Avance de la simulación' })).toHaveAttribute('aria-valuenow', '500');
  const stats = page.getByLabel('Resumen de la simulación');
  await expect(stats).toContainText('Media');
  await expect(stats).toContainText('%');
  await expect(page.locator('.mc-hist rect.low, .mc-hist rect.high').first()).toBeVisible();
  await expect(page.locator('.mc-note')).toContainText('Simulado: 500 corridas');

  expect(problems).toEqual([]);
});
