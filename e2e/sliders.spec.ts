import { expect, test, type Page } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// Sliders with the mouse: make one with a right click, play it from its cell, watch what reads it
// follow, pause it (the value is saved in one step), and drag its handle in the panel.

async function rightClick(page: Page, key: string) {
  const box = (await cell(page, key).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
}

test('a slider played from its cell moves what reads it, and stops where it is', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'B1', '0');
  await type(page, 'C1', '=B1*2');
  await rightClick(page, 'B1');
  await page.getByRole('menu').getByRole('button', { name: 'Convertir en deslizador' }).click();
  await expect(cell(page, 'B1')).toHaveClass(/slider/);

  // Its properties: from 0 to 100, one pass in 2 seconds, once.
  await rail(page, 'Explorar');
  const card = page.locator('.card', { hasText: 'Deslizadores' });
  await card.getByRole('button', { name: 'Propiedades de B1' }).click();
  for (const [label, v] of [['Máximo', '100'], ['Paso (0 = continuo)', '1'], ['Segundos por pasada', '2']]) {
    await card.getByLabel(label).fill(v);
    await card.getByLabel(label).press('Enter');
  }

  // Played once: it climbs, what reads it follows, and it stops at the maximum, saved.
  await page.getByRole('button', { name: 'Reproducir el deslizador B1' }).click();
  await expect(cell(page, 'B1')).toHaveClass(/playing/);
  await expect.poll(async () => Number((await cell(page, 'C1').innerText()).replace(',', '.'))).toBeGreaterThan(20);
  await expect(cell(page, 'B1')).not.toHaveClass(/playing/, { timeout: 5000 });
  await expect(cell(page, 'C1')).toHaveText('200');
  await cell(page, 'B1').click();
  await expect(page.getByLabel('Contenido de B1')).toHaveValue('100');

  // Ctrl+Z takes it back to where it was before playing.
  await cell(page, 'D4').click();
  await page.keyboard.press('Control+z');
  await expect(cell(page, 'C1')).toHaveText('0');

  // Dragging its handle in the panel: the value follows and stays.
  const handle = card.getByLabel('Valor de B1');
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  const half = Number((await cell(page, 'B1').innerText()).replace(',', '.'));
  expect(half).toBeGreaterThan(35);
  expect(half).toBeLessThan(65);
  await expect(cell(page, 'C1')).toHaveText(String(half * 2));
  expect(problems).toEqual([]);
});

test('the heat examples come with sliders, and their plates follow them', async ({ page }) => {
  const problems = await openApp(page);
  await rail(page, 'Guía');
  await page.locator('.guide-example', { hasText: 'avanza' }).getByRole('button', { name: 'Abrir' }).click();
  await expect(cell(page, 'C5')).toHaveClass(/slider/);
  await rail(page, 'Explorar');
  await page.getByRole('button', { name: '▶ Reproducir todos' }).click();
  await expect(page.locator('.cell.slider.playing')).toHaveCount(3);
  const before = await cell(page, 'D12').innerText();
  await expect.poll(async () => cell(page, 'D12').innerText()).not.toBe(before);
  await page.getByRole('button', { name: '❚❚ Pausar todos' }).click();
  await expect(page.locator('.cell.slider.playing')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('=DESLIZADOR makes a slider; moving it rewrites the first argument; the Datos card sets it up', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'B1', '=DESLIZADOR(2; 0; 10; 1)');
  await type(page, 'C1', '=B1*3');
  await expect(cell(page, 'B1')).toHaveClass(/slider/);
  await expect(cell(page, 'C1')).toHaveText('6');

  // The Datos card shows it: dragging its handle to the end writes 10 into the formula.
  await cell(page, 'B1').click();
  await rail(page, 'Datos');
  const card = page.locator('.card', { hasText: 'Deslizador de B1' });
  await expect(card).toBeVisible();
  const handle = card.getByLabel('Valor de B1');
  await handle.scrollIntoViewIfNeeded();
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 20, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(cell(page, 'C1')).toHaveText('30');
  await expect(page.getByLabel('Contenido de B1')).toHaveValue('=DESLIZADOR(10; 0; 10; 1)');

  // A new maximum rewrites the range in the formula.
  await card.getByLabel('Máximo').fill('20');
  await card.getByLabel('Máximo').press('Enter');
  await expect(page.getByLabel('Contenido de B1')).toHaveValue('=DESLIZADOR(10; 0; 20; 1)');

  // A plain number: the card converts it.
  await type(page, 'D1', '4');
  await cell(page, 'D1').click();
  await page.locator('.card', { hasText: 'Deslizador' }).getByRole('button', { name: 'Convertir D1 en deslizador' }).click();
  await expect(cell(page, 'D1')).toHaveClass(/slider/);
  await expect(page.locator('.card', { hasText: 'Deslizador de D1' })).toBeVisible();

  // A formula that isn't a slider can't be converted.
  await cell(page, 'C1').click();
  await expect(page.getByRole('button', { name: 'Convertir C1 en deslizador' })).toBeDisabled();
  expect(problems).toEqual([]);
});
