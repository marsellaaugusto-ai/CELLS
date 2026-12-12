import { expect, test, type Page } from '@playwright/test';
import { cell, newBook, openApp, rail, shown, type } from './helpers';

// Datos → Moneda constante and Gráficos → Minigráficos, on a new book. The INDEC series is
// answered by the test (no network): three months at 2 %, 3 % and 4 %.

async function select(page: Page, range: string) {
  const box = page.locator('.formula .addr');
  await box.click();
  await box.fill(range);
  await box.press('Enter');
}

test('moneda constante y minigráficos', async ({ page }) => {
  let asked = 0;
  await page.route('https://api.argentinadatos.com/v1/finanzas/indices/inflacion', (route) => {
    asked++;
    return route.fulfill({
      json: [{ fecha: '2026-01-31', valor: 2 }, { fecha: '2026-02-28', valor: 3 }, { fecha: '2026-03-31', valor: 4 }],
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', 'Fecha');
  await type(page, 'B1', 'Ventas');
  await type(page, 'A2', '=FECHA(2026;1;15)');
  await type(page, 'B2', '1000');
  await type(page, 'A3', '=FECHA(2026;2;10)');
  await type(page, 'B3', '1000');
  await type(page, 'A4', '=FECHA(2026;3;20)');
  await type(page, 'B4', '1000');

  // Fixed rate: the dates are found beside the amounts, the base is the last month.
  await select(page, 'B2:B4');
  await rail(page, 'Datos');
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Moneda constante' }) });
  await card.getByRole('button', { name: 'B2:B4' }).click();
  await expect(card.getByLabel('Fechas')).toHaveAttribute('placeholder', 'A2:A4');
  await expect(card.getByLabel('Mes de los pesos')).toHaveValue('2026-03');
  await card.getByRole('button', { name: 'Tasa fija' }).click();
  await card.getByLabel('Inflación mensual fija (%)').fill('1');
  await expect(card.locator('.cp-span')).toContainText('2 %');
  await card.getByRole('button', { name: 'Escribir en C2' }).click();
  await expect(card.getByRole('status')).toContainText('mar. 2026');
  await expect.poll(() => shown(page, 'C2')).toBe('1.020,1');

  // The INDEC series: brought into its own sheet, then used.
  await card.getByRole('button', { name: 'INDEC mensual' }).click();
  await card.getByRole('button', { name: 'Escribir en D2' }).click();
  await expect(card.getByRole('status')).toContainText('D2');
  expect(asked).toBe(1);
  await expect(page.locator('.tabs .tab', { hasText: 'Inflación' })).toBeVisible();
  await expect.poll(() => shown(page, 'D2')).toBe('1.071,2');
  await expect.poll(() => shown(page, 'D4')).toBe('1.000');

  // Minigráficos: one per row of a small table, then as columns.
  await type(page, 'A7', '3');
  await type(page, 'B7', '-1');
  await type(page, 'C7', '4');
  await type(page, 'A8', '1');
  await type(page, 'B8', '5');
  await type(page, 'C8', '9');
  await select(page, 'A7:C8');
  await rail(page, 'Gráficos');
  await page.getByRole('button', { name: 'Minigráficos de A7:C8 en D7:D8' }).click();
  await expect(cell(page, 'D7').locator('svg.sparkline')).toBeVisible();
  await expect(cell(page, 'D8').locator('svg.sparkline line.spark-line')).toHaveCount(2);
  await page.getByRole('radiogroup', { name: 'Tipo de minigráfico' }).getByRole('button', { name: 'Columnas' }).click();
  await expect(cell(page, 'D7').locator('svg.sparkline rect')).toHaveCount(3);
  // It follows the data.
  await type(page, 'B8', '0');
  await expect(cell(page, 'D8').locator('svg.sparkline rect')).toHaveCount(2);

  expect(problems).toEqual([]);
});
