import { expect, test } from '@playwright/test';
import { openApp, openCanvas, openExample, type } from './helpers';

// The vector space canvases read their numbers from the sheet and say what they show.

test('vector spaces: each canvas follows its cells', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Gram–Schmidt paso a paso');
  const tab = (name: string) => openCanvas(page, name);

  await tab('Cambio de base');
  await expect(page.getByText('(2; -1)').first()).toBeVisible();

  await tab('Autovectores');
  await expect(page.getByText('Autovector de λ = 3').first()).toBeVisible();

  await tab('De I a A');
  await expect(page.getByText('En el camino, el plano se aplasta en').first()).toBeVisible();

  // A cell typed changes the drawing: with the 4 in C24 changed to 5, A is invertible and the kernel is {0}.
  await page.locator('.tabs .tab', { hasText: 'Espacios' }).click();
  await type(page, 'C24', '5');
  await tab('Núcleo e imagen');
  await expect(page.getByText('{0}: solo el vector nulo').first()).toBeVisible();
  expect(problems).toEqual([]);
});
