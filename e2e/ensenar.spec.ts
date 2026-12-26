import { expect, test, type Locator, type Page } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// Para enseñar: the detail of the account under the diagram, trying another value or range of a
// number, moving cards by hand (kept for the cell), and the SVG and glossary exports.

async function exportButton(page: Page, eq: Locator, name: string) {
  const button = page.getByRole('button', { name, exact: true });
  if (!(await button.isVisible())) {
    const more = eq.getByRole('button', { name: 'Más opciones del esquema' });
    await (await more.isVisible() ? more : eq.getByRole('button', { name: 'Exportar ▾' })).click();
  }
  const download = page.waitForEvent('download');
  await button.click();
  return (await download).suggestedFilename();
}

test('detalle de la cuenta, probar un valor y un rango, mover tarjetas, SVG y glosario', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '2,5');
  await type(page, 'A2', '-3');
  await type(page, 'B1', '=A1*A2');
  await type(page, 'C1', '=B1+A1');
  await type(page, 'D1', '=C1*2');
  await cell(page, 'C1').click();
  await rail(page, 'Ecuación');
  const eq = page.getByRole('region', { name: 'Ecuación' });

  // The detail: the equation with numbers, what it reads and what reads it.
  const detail = eq.getByRole('group', { name: 'Detalle de la cuenta' });
  await expect(detail).toContainText('Con los números', { ignoreCase: true });
  await expect(detail).toContainText('−7,5');
  await expect(detail.getByRole('button', { name: 'D1' })).toBeVisible();

  // Try another value of A1: only the diagram changes.
  const a1 = eq.locator('.dato').filter({ hasText: 'A1' });
  await a1.click({ button: 'right' });
  await page.getByRole('button', { name: /Probar otro valor de A1/ }).click();
  const form = page.getByRole('dialog', { name: /Escribir un valor para A1/ });
  await form.getByLabel('Valor').fill('10');
  await form.getByRole('button', { name: 'Probar' }).click();
  await expect(eq.locator('.tj[data-n$="!C1"] .res')).toContainText(/[−-]20/);
  await expect(cell(page, 'C1')).toHaveText('-5');

  // Its range, kept for the cell.
  await a1.click({ button: 'right' });
  await page.getByRole('button', { name: /Cambiar el rango de A1/ }).click();
  const range = page.getByRole('dialog', { name: /Rango de A1/ });
  await range.getByLabel('Máximo').fill('1');
  await range.getByLabel('Mínimo').fill('5');
  await range.getByRole('button', { name: 'Guardar rango' }).click();
  await expect(range.getByRole('alert')).toContainText('mayor que el mínimo');
  await range.getByLabel('Mínimo').fill('0');
  await range.getByLabel('Máximo').fill('50');
  await range.getByRole('button', { name: 'Guardar rango' }).click();
  await expect(eq.locator('.dato[aria-valuemax="50"]')).toHaveCount(1);

  // Moving a card by hand: the layout stays, and «Acomodo automático» forgets it.
  await eq.getByRole('button', { name: 'Mover tarjetas' }).click();
  // a card moves by its title
  const card = eq.locator('.tj[data-n$="!C1"]');
  const before = (await card.boundingBox())!;
  const title = (await card.locator('.tit').boundingBox())!;
  await page.mouse.move(title.x + 20, title.y + title.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + 30, before.y + 130, { steps: 8 });
  await page.mouse.up();
  await eq.getByRole('button', { name: 'Listo' }).click();
  await expect.poll(async () => (await card.boundingBox())!.y - before.y).toBeGreaterThan(60);
  await eq.getByRole('button', { name: 'Acomodo automático' }).click();
  await expect(eq.getByRole('button', { name: 'Acomodo automático' })).toHaveCount(0);

  expect(await exportButton(page, eq, 'SVG')).toMatch(/\.svg$/);
  expect(await exportButton(page, eq, 'Glosario')).toMatch(/^Glosario .*\.pdf$/);
  expect(problems).toEqual([]);
});
