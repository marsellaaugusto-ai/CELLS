import { expect, test } from '@playwright/test';
import { newBook, openApp, rail } from './helpers';

test('el contorno de la celda activa dice qué tiene, y Vista cambia su estilo', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  for (const [k, v] of [['A1', '12'], ['A2', '=A1*2'], ['A3', 'hola'], ['A4', '=1/0'], ['A5', '15/01/2026']]) {
    await page.locator(`[data-key="${k}"]`).click();
    await page.keyboard.type(v);
    await page.keyboard.press('Enter');
  }
  const outline = page.locator('.grid .active-outline');
  for (const [k, kind] of [['A1', 'num'], ['A2', 'fx'], ['A3', 'txt'], ['A4', 'err'], ['A5', 'date'], ['B1', 'empty']]) {
    await page.locator(`[data-key="${k}"]`).click();
    await expect(outline).toHaveClass(new RegExp(`ao-combinada ao-${kind}\\b`));
  }
  // Combinada labels only errors (and protected cells, matrices, outside data).
  await expect(outline.locator('.ao-badge')).toHaveCount(0);
  await page.locator('[data-key="A4"]').click();
  await expect(outline.locator('.ao-badge')).toHaveText('!');
  await rail(page, 'Vista');
  await page.getByRole('group', { name: 'Contorno de la celda activa' }).getByRole('button', { name: 'Insignia' }).click();
  await page.locator('[data-key="A2"]').click();
  await expect(outline).toHaveClass(/ao-insignia ao-fx/);
  await expect(outline.locator('.ao-badge')).toHaveText('ƒx');
  await page.getByRole('group', { name: 'Contorno de la celda activa' }).getByRole('button', { name: 'Trazo' }).click();
  await expect(outline).toHaveClass(/ao-trazo ao-fx/);
  // While typing, the plain frame comes back.
  await page.locator('[data-key="A2"]').dblclick();
  await expect(outline).toHaveCount(0);
  expect(problems).toEqual([]);
});
