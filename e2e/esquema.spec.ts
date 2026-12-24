import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail } from './helpers';

// The equation diagram drawn by motor-esquemas: cards and data pills, dragging a number (written
// in its cell when let go), Cells' menu on a card and exporting.

test('el esquema dibuja INTEGRAR, recalcula al arrastrar un dato, lo escribe en la celda y exporta', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'DERIVAR, DERIVADA, INTEGRAR');
  await cell(page, 'B11').click();
  await rail(page, 'Ecuación');
  const eq = page.getByRole('region', { name: 'Ecuación' });

  // INTEGRAR(B4; B5; B6): a card fed by its limits, with its wires.
  const integral = eq.locator('.tj[data-n$="!B11"]');
  await expect(integral).toBeVisible();
  await expect(eq.locator('.esc-cables path').first()).toBeAttached();

  // The upper limit (x₀ = 2) is a pill that drags: the integral changes while it moves, and the
  // number is written in its cell when it is let go.
  const value = integral.locator('.res');
  const before = await value.textContent();
  const id = await eq.locator('.dato[role="slider"][aria-valuenow="2"]').getAttribute('data-out');
  const pill = eq.locator(`.dato[data-out="${id}"]`);
  const box = (await pill.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(value).not.toHaveText(before!);
  await expect(value).toContainText(/\d+,\d+/); // a decimal comma, like the sheet
  const written = Number((await pill.getAttribute('aria-valuenow'))!);
  expect(written).toBeGreaterThan(2);
  await expect(cell(page, 'B6')).toHaveText(String(written).replace('.', ','));

  // Right click on a formula's card: Cells' menu.
  await integral.locator('.tit').click({ button: 'right' });
  await expect(page.getByRole('button', { name: /^Ir a la celda B11/ })).toBeVisible();
  await page.keyboard.press('Escape');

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
  await expect(page.locator('.equation-dag .tj').first()).toBeVisible();
  await expect.poll(async () => (await box.boundingBox())?.height ?? 0).toBeGreaterThan(40);
});
