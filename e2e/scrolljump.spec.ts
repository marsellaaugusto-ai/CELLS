import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

// The sheet must not jump while cells are being chosen (v4.11).
const scrollTop = (page: import('@playwright/test').Page) => page.evaluate(() => Math.round((document.querySelector('.grid-scroll') as HTMLElement).scrollTop));

test('elegir un bloque no estira la barra de abajo, aunque la ventana sea angosta', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  const problems = await openApp(page);
  const grid = page.locator('.grid-scroll');
  await page.locator('.grid [data-key="C2"]').click();
  const before = (await grid.boundingBox())!;
  const barBefore = (await page.locator('.tabs').boundingBox())!;
  await page.locator('.grid [data-key="C8"]').click({ modifiers: ['Shift'] });
  await expect(page.locator('.sel-stats')).toContainText('Suma');
  expect((await grid.boundingBox())!.height).toBe(before.height);
  expect((await page.locator('.tabs').boundingBox())!.height).toBe(barBefore.height);
  expect(problems).toEqual([]);
});

test('arrastrar sobre una fila a medio ver no hace saltar la hoja; el borde sí la desplaza', async ({ page }) => {
  const problems = await openApp(page);
  const sc = page.locator('.grid-scroll');
  await sc.evaluate((e) => (e.scrollTop = 14));
  const box = (await sc.boundingBox())!;
  const edge = box.y + box.height;
  const half = await page.evaluate((edge) => {
    const e = [...document.querySelectorAll('.grid [data-key]')].find((x) => /^B\d+$/.test(x.getAttribute('data-key')!) && x.getBoundingClientRect().top < edge - 9 && x.getBoundingClientRect().bottom > edge);
    return e!.getBoundingClientRect().top;
  }, edge);
  const a = (await page.locator('.grid [data-key="B6"]').boundingBox())!;
  await page.mouse.move(a.x + 10, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(a.x + 10, half + 3, { steps: 8 });
  await page.waitForTimeout(400);
  expect(await scrollTop(page)).toBe(14);
  // Past the bottom edge it scrolls, and the block keeps growing.
  await page.mouse.move(a.x + 10, edge + 20, { steps: 3 });
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(80);
  await page.mouse.up();
  const end = Number((await page.locator('.formula input.addr').inputValue()).match(/B6:B(\d+)/)?.[1]);
  expect(end).toBeGreaterThan(22);
  expect(problems).toEqual([]);
});

test('un arrastre que se soltó fuera de la página no sigue eligiendo celdas', async ({ page }) => {
  const problems = await openApp(page);
  const c5 = page.locator('.grid [data-key="C5"]');
  const box = (await c5.boundingBox())!;
  // The press reaches the page; its release happens outside it (no mouseup).
  await c5.dispatchEvent('mousedown', { button: 0, buttons: 1, clientX: box.x + 10, clientY: box.y + 10, bubbles: true });
  const c9 = (await page.locator('.grid [data-key="C9"]').boundingBox())!;
  await page.mouse.move(c9.x + 10, c9.y + 10, { steps: 5 });
  await page.mouse.move(c9.x + 60, c9.y + 40, { steps: 5 });
  await expect(page.locator('.formula input.addr')).toHaveValue('C5');
  expect(problems).toEqual([]);
});
