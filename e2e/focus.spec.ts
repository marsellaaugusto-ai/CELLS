import { expect, test } from '@playwright/test';
import { cell, newBook, openApp } from './helpers';

// After a toolbar button, the Ctrl+K palette or a right-click menu the keyboard stays on the
// sheet, as in Excel: the arrows move, Ctrl+Z undoes.

test('el teclado sigue en la hoja después de la barra, la paleta y el menú', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const nameBox = page.getByRole('textbox', { name: /Cuadro de nombre/ });
  const arrowMoves = async (act: () => Promise<void>) => {
    await cell(page, 'B2').click();
    await act();
    await page.keyboard.press('ArrowDown');
    await expect(nameBox).toHaveValue('B3');
  };
  await arrowMoves(() => page.getByRole('button', { name: /Negrita/ }).first().click());
  await arrowMoves(async () => {
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Buscar' })).toBeVisible();
    await page.keyboard.press('Escape');
  });
  await arrowMoves(async () => {
    const box = (await cell(page, 'B2').boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
    await page.getByRole('menu').getByRole('button', { name: 'Insertar 1 fila arriba' }).click();
  });
  expect(problems).toEqual([]);
});
