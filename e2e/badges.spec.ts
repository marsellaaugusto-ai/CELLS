import { expect, test } from '@playwright/test';
import { newBook, openApp } from './helpers';

test('con mouse: la suma cuelga del bloque, el relleno dice qué agrega y mover dice adónde cae', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const cell = (k: string) => page.locator(`.grid [data-key="${k}"]`);
  await cell('B2').click();
  for (const v of ['1200', '1500', '40', '800']) {
    await page.keyboard.type(v);
    await page.keyboard.press('Enter');
  }
  await cell('C4').click();
  await page.keyboard.type('hola');
  await page.keyboard.press('Enter');

  // The quick sum, under a block of numbers; one cell alone shows none.
  await cell('B2').click();
  await expect(page.locator('.sel-badge-sum')).toHaveCount(0);
  await cell('B5').click({ modifiers: ['Shift'] });
  await expect(page.locator('.sel-badge-sum')).toHaveText('Σ 3.540 · x̄ 885');
  await cell('C5').click({ modifiers: ['Shift'] });
  await expect(page.locator('.sel-badge-sum')).toHaveText('Σ 3.540 · x̄ 885 · 4 de 5');
  await page.screenshot({ path: test.info().outputPath('sum.png') });
  // It doesn't get in the way: a click on the cell under it reaches the cell.
  await cell('C6').click();
  await expect(page.locator('.sel-badge-sum')).toHaveCount(0);
  await expect(page.locator('.grid .active-outline')).toHaveCount(1);
  await cell('B5').click();
  await cell('B2').click({ modifiers: ['Shift'] });
  await cell('B6').click();
  await expect(page.locator('[data-key="B6"]')).toHaveAttribute('aria-selected', 'true');

  // Dragging the fill handle: how many rows it adds and the series it writes.
  await cell('B2').click();
  await cell('B3').click({ modifiers: ['Shift'] });
  const h = (await page.locator('.fill-handle').boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  const t = (await cell('B7').boundingBox())!;
  await page.mouse.move(t.x + 20, t.y + 10, { steps: 5 });
  await expect(page.locator('.sel-badge-fill')).toHaveText('+4 filas · serie 1.800, 2.100…');
  const back = (await cell('B3').boundingBox())!;
  await page.mouse.move(back.x + 20, back.y + 10, { steps: 3 });
  await expect(page.locator('.sel-badge-fill')).toHaveCount(0);
  await page.mouse.up();

  // Dragging the border: where it lands, and a warning when it covers data.
  const edge = (await page.locator('.move-top').boundingBox())!;
  await page.mouse.move(edge.x + 20, edge.y + 3);
  await page.mouse.down();
  const free = (await cell('E2').boundingBox())!;
  await page.mouse.move(free.x + 20, free.y + 3, { steps: 6 });
  await expect(page.locator('.sel-badge-move')).toHaveText('→ E2:E3');
  await expect(page.locator('.sel-badge-move')).not.toHaveClass(/warn/);
  const busy = (await cell('C3').boundingBox())!;
  await page.mouse.move(busy.x + 20, busy.y + 3, { steps: 6 });
  await expect(page.locator('.sel-badge-move')).toHaveText('→ C3:C4 · pisa 1 celda');
  await expect(page.locator('.sel-badge-move')).toHaveClass(/warn/);
  await page.screenshot({ path: test.info().outputPath('move.png') });
  await page.mouse.up();
  await expect(page.locator('.sel-badge-move')).toHaveCount(0);
  expect(problems).toEqual([]);
});
