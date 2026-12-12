import { expect, test } from '@playwright/test';
import { openApp, rail } from './helpers';

// Archivo → Imprimir (Ctrl+P): the preview shows the pages, the settings change them and are saved
// in the sheet, and printing puts the pages (only them) on paper.

test('imprimir: vista previa, ajustes y papel', async ({ page }) => {
  const problems = await openApp(page);
  await rail(page, 'Archivo');
  await page.getByRole('button', { name: 'Usar la plantilla Registro de horas' }).click();
  await expect(page.locator('#book-name')).toHaveValue('Registro de horas');

  await page.keyboard.press('Control+p');
  const dialog = page.getByRole('dialog', { name: 'Imprimir' });
  await expect(dialog).toBeVisible();
  const count = dialog.locator('.pp-count');
  await expect(count).toContainText('página');
  const thumbs = dialog.locator('.pp-thumb');
  const before = await thumbs.count();
  expect(before).toBeGreaterThan(0);
  await expect(thumbs.first()).toContainText('Registro de horas');

  // Fit to one page; landscape; a footer with the page number.
  await dialog.getByLabel('Escala').selectOption('page');
  await expect(count).toHaveText(/^1 página/);
  await dialog.getByRole('button', { name: 'Horizontal' }).click();
  await dialog.getByLabel('Pie de página').selectOption({ label: 'Página 1 de ?' });
  await expect(thumbs.first()).toContainText('Página 1 de 1');
  await dialog.getByRole('button', { name: 'Líneas de la cuadrícula' }).click();
  await expect(thumbs.first().locator('.pp-page.pp-grid')).toHaveCount(1);

  // Printing: the browser's print is called with only the pages in the document.
  await page.evaluate(() => {
    (window as unknown as { printed: string[] }).printed = [];
    window.print = () => {
      const root = document.querySelector('.pp-print-root');
      (window as unknown as { printed: string[] }).printed.push(`${document.body.classList.contains('printing-sheet')}|${root?.querySelectorAll('.pp-page').length}|${document.getElementById('pp-print-style')?.textContent?.includes('landscape')}`);
    };
  });
  await dialog.getByRole('button', { name: 'Imprimir o guardar PDF' }).click();
  expect(await page.evaluate(() => (window as unknown as { printed: string[] }).printed)).toEqual(['true|1|true']);
  await expect(page.locator('.pp-print-root')).toHaveCount(0, { timeout: 3000 });

  // The settings stay with the sheet.
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(dialog).toBeHidden();
  await page.keyboard.press('Control+p');
  await expect(dialog.getByLabel('Escala')).toHaveValue('page');
  await expect(dialog.getByRole('button', { name: 'Horizontal' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(problems).toEqual([]);
});
