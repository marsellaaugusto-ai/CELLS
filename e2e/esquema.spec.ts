import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail } from './helpers';

// The equation diagram drawn by motor-esquemas: cards and data pills, the calculus functions
// unfolded from their text, dragging a number, a card's own layout and exporting.

test('el esquema despliega la función de INTEGRAR, recalcula al arrastrar un dato y exporta', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'DERIVAR, DERIVADA, INTEGRAR');
  await cell(page, 'B11').click();
  await rail(page, 'Ecuación');
  const eq = page.getByRole('region', { name: 'Ecuación' });

  // INTEGRAR(B4; B5; B6): the function typed in B4 is a card of its own, feeding the integral.
  const fn = eq.locator('.me-tarjeta.cm-funcion');
  await expect(fn).toContainText('La función que integra B11');
  await expect(fn).toContainText('escrita en B4');
  const integral = eq.locator('.me-tarjeta[data-node]', { hasText: 'B11' }).last();
  await expect(integral.locator('.me-ec')).toContainText('∫');
  await expect(eq.locator('.me-cable')).toHaveCount(3);

  // The upper limit (x₀ = 2) is a pill: dragged to the right, the integral changes.
  const value = integral.locator('.cm-val');
  const before = await value.textContent();
  const pill = eq.locator('.me-dato').filter({ has: page.locator('.cm-val', { hasText: /^2$/ }) });
  const box = (await pill.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(value).not.toHaveText(before!);
  await expect(value).toHaveText(/^\d+,\d+$/); // a decimal comma, like the sheet

  // Right click on a formula's card: Cells' menu, with the card's own layout.
  await integral.click({ button: 'right' });
  await page.getByRole('button', { name: /Pasar esta tarjeta a (vertical|horizontal)/ }).click();
  await expect(integral).toHaveAttribute('data-modo', /^[hv]$/);

  // Exportar ▾ → PNG downloads the picture (in a narrow strip, the three are in the ⋯ menu).
  const more = eq.getByRole('button', { name: 'Más opciones del esquema' });
  await (await more.isVisible() ? more : eq.getByRole('button', { name: 'Exportar ▾' })).click();
  const download = page.waitForEvent('download');
  await eq.getByRole('button', { name: 'PNG' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
  expect(problems).toEqual([]);
});

test('con el zoom del esquema achicado, el esquema se ve aunque al abrirlo la celda no tuviera fórmula', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cells:eqZoom', '0.55'));
  await openApp(page);
  await openExample(page, 'La secante que se vuelve tangente');
  await cell(page, 'A36').click(); // a title: no formula, no diagram yet
  await rail(page, 'Ecuación');
  await cell(page, 'B38').click();
  const box = page.locator('.dag-zoom');
  await expect(page.locator('.me-tarjeta').first()).toBeVisible();
  await expect.poll(async () => (await box.boundingBox())?.height ?? 0).toBeGreaterThan(40);
});
