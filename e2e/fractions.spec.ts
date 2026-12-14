import { expect, test } from '@playwright/test';
import { newBook, openApp, rail } from './helpers';

// Fractions in Programas: an Iterar that calculates with fractions, the Gráfico's switch between
// fractions and decimals (the same as the top bar's, and Ctrl+Mayús+F).

test('Collatz 3z+1 con fracciones exactas: para en a + b = 1, y el interruptor Fracción / Decimal', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await page.locator('.pg-template', { hasText: 'Collatz 3z+1' }).first().click();
  const editor = page.locator('.pg-editor');
  const read = editor.locator('.pg-plot-read');
  await expect(read).toContainText('final = 0,525391+0,474609i');
  await editor.getByRole('checkbox', { name: 'fracciones exactas' }).check();
  // Decimals still, until fractions are asked for.
  const toggle = read.getByRole('button', { name: '0,5 Decimal' });
  await toggle.click();
  await expect(read).toContainText('final = (269/512)+(243/512)i');
  // The top bar's switch is the same one.
  await expect(page.locator('.app-head .exact-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Control+Shift+F');
  await expect(read.getByRole('button', { name: '0,5 Decimal' })).toBeVisible();
  await expect(page.locator('.app-head .exact-toggle')).toHaveAttribute('aria-pressed', 'false');
  expect(problems).toEqual([]);
});
