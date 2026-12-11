import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, shown, type } from './helpers';

// COTIZACION brings the dollar from outside: the sources are answered here, not from internet.

test('COTIZACION brings the dollar, and Datos → Fuentes shows, refreshes and freezes it', async ({ page }) => {
  let venta = 1670;
  let calls = 0;
  await page.route('https://dolarapi.com/v1/dolares', (route) => {
    calls++;
    return route.fulfill({
      json: [
        { moneda: 'USD', casa: 'oficial', compra: 1000, venta: 1050, fechaActualizacion: '2026-12-10T15:00:00.000Z' },
        { moneda: 'USD', casa: 'blue', compra: 1650, venta, fechaActualizacion: '2026-12-10T21:02:00.000Z' },
      ],
    });
  });
  await page.route('https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa', (route) =>
    route.fulfill({ json: [{ casa: 'bolsa', compra: 1190, venta: 1210, fecha: '2026-01-02' }, { casa: 'bolsa', compra: 1195, venta: 1215, fecha: '2026-01-05' }] }),
  );
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '=COTIZACION("dolar"; "blue")');
  await type(page, 'A2', '=A1*10');
  await type(page, 'A3', '=COTIZACION("dolar"; "mep"; "compra"; FECHA(2026;1;4))');
  await expect(cell(page, 'A2')).toHaveText(/16[.,]?700/);
  await expect(cell(page, 'A3')).toHaveText(/1[.,]?190/);
  await expect(cell(page, 'A1')).toHaveClass(/outside/);
  await expect(cell(page, 'A1')).toHaveAttribute('title', /Dólar blue \(venta\) · DolarApi/);

  await rail(page, 'Datos');
  const card = page.locator('.card', { hasText: 'Fuentes' });
  await expect(card.locator('.source-row', { hasText: 'Dólar blue (venta)' })).toContainText('1.670');
  await expect(card.locator('.source-row', { hasText: 'Dólar MEP (compra) del 04/01/2026' })).toContainText('ArgentinaDatos · 02/01/2026');

  // Freezing keeps the value when it is brought again.
  await card.locator('.source-row', { hasText: 'Dólar MEP' }).getByRole('button', { name: 'Congelar' }).click();
  venta = 1700;
  const before = calls;
  await card.getByRole('button', { name: 'Actualizar ahora' }).click();
  await expect(cell(page, 'A1')).toHaveText(/1[.,]?700/);
  expect(calls).toBeGreaterThan(before);
  await expect(card.locator('.source-row', { hasText: 'Dólar MEP' })).toContainText('Congelado');

  // Deshacer doesn't take back a value brought from outside, only the person's own edits.
  await page.getByRole('button', { name: 'Deshacer (Ctrl+Z)' }).click();
  await expect(cell(page, 'A1')).toHaveText(/1[.,]?700/);

  // The presets write the formula into the active cell.
  await cell(page, 'C1').click();
  await card.getByLabel('Valor para insertar').selectOption({ label: 'Dólar oficial' });
  await card.getByRole('button', { name: 'Poner en C1' }).click();
  await expect(cell(page, 'C1')).toHaveText(/1[.,]?050/);
  expect(await shown(page, 'A2')).toMatch(/17[.,]?000/);
  expect(problems).toEqual([]);
});

test('a source that fails shows #N/A and says why', async ({ page }) => {
  await page.route('https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais/ultimo', (route) => route.fulfill({ status: 503, body: 'no' }));
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '=COTIZACION("riesgo pais")');
  await expect(cell(page, 'A1')).toHaveText('#N/A');
  await expect(cell(page, 'A1')).toHaveAttribute('title', /Riesgo país · ArgentinaDatos: La fuente respondió 503/);
  // The failed request is the only console complaint.
  expect(problems.filter((p) => !/503/.test(p))).toEqual([]);
});
