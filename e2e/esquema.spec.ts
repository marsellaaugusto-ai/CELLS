import { expect, test } from '@playwright/test';
import { cell, openApp, openExample, rail, type } from './helpers';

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
  const id = await eq.locator('.dato[role="slider"][aria-valuenow="2"]').getAttribute('data-n');
  const pill = eq.locator(`.dato[data-n="${id}"]`);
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

test('una integral se lee como en el libro, con su función en una tarjeta; un programa se abre por dentro', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'DERIVAR, DERIVADA, INTEGRAR y EVALUAR');
  await cell(page, 'B11').click();
  await rail(page, 'Ecuación');
  const diagram = page.getByRole('region', { name: 'Ecuación' }).locator('.esc');
  // ∫ f(x) dx, not a function's name; and f(x) = … in a card of its own
  await expect(diagram.locator('.tj[data-n$="!B11"]')).not.toContainText(/integrate|integrar/i);
  await expect(diagram.locator('.tj[data-n^="funcion:"]')).toBeVisible();

  // the program of a cell that calls it, run with that cell's number
  await rail(page, 'Programas');
  await page.locator('.pg-template', { hasText: 'Collatz' }).first().click();
  await page.locator('nav.right-rail button.rail-btn', { hasText: 'Programas' }).click();
  await type(page, 'E30', '27');
  await type(page, 'E31', '=COLLATZ(E30;"pasos")');
  await cell(page, 'E31').click();
  const card = diagram.locator('.tj[data-n$="!E31"]');
  await expect(card).toContainText('111');
  // opened and closed in the same scene: it isn't drawn anew
  await diagram.first().evaluate((e) => e.setAttribute('data-same', 'si'));
  await card.locator('.tit').click({ button: 'right' });
  await page.getByRole('button', { name: 'Ver COLLATZ por dentro' }).click();
  await expect(diagram.locator('.mrc').first()).toContainText('111');
  await card.locator('.tit').click({ button: 'right' });
  await page.getByRole('button', { name: 'Cerrar COLLATZ' }).click();
  await expect(diagram.locator('.mrc')).toHaveCount(0);
  await expect(page.locator('.esc[data-same="si"]')).toHaveCount(1);
  // another number in its cell: opened, it shows the run of that one
  await type(page, 'E30', '7');
  await cell(page, 'E31').click();
  await card.locator('.tit').click({ button: 'right' });
  await page.getByRole('button', { name: 'Ver COLLATZ por dentro' }).click();
  await expect(diagram.locator('.mrc').first()).toContainText('16');
  expect(problems).toEqual([]);
});
