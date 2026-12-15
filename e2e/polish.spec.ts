import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, openExample } from './helpers';

// v4.25: the polish round — submenus on right-click, «⋯» on a narrow toolbar, the slim empty
// Esquema bar, the right dock that stays closed on a blank book, and the badge tip after 2 s.

test('el menú del clic derecho agrupa en submenús', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const box = (await cell(page, 'B2').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  const insert = page.locator('.ctx-menu button[data-sub]', { hasText: 'Insertar' });
  await expect(insert).toBeVisible();
  await expect(page.getByRole('button', { name: 'Insertar 1 fila arriba' })).toBeHidden();
  await insert.hover();
  await expect(page.getByRole('button', { name: 'Insertar 1 fila arriba' })).toBeVisible();
  await expect(insert).toHaveAttribute('aria-expanded', 'true');
  // The keyboard: ← closes it, → opens it again on its first item.
  await page.locator('.ctx-sub-panel button').first().focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('button', { name: 'Insertar 1 fila arriba' })).toBeHidden();
  await insert.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.ctx-sub-panel button').first()).toBeFocused();
  expect(problems).toEqual([]);
});

test('la barra de herramientas manda lo que no entra a «⋯»', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  const problems = await openApp(page);
  await newBook(page);
  const more = page.getByRole('button', { name: 'Más herramientas' }).or(page.locator('.tool-more > summary'));
  await expect(more.first()).toBeVisible();
  await more.first().click();
  await expect(page.locator('.tool-more-pop [data-tool-group], .tool-more-pop > *').first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('sin celda con fórmula el esquema es una barra fina', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const empty = page.locator('.eq-empty');
  if (await empty.count()) {
    const h = (await page.locator('.display.equation').first().boundingBox())!.height;
    expect(h).toBeLessThan(120);
  }
  expect(problems).toEqual([]);
});

test('el panel derecho no se abre solo en un libro en blanco', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await expect(page.locator('aside.dock-panel')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('la insignia de una matriz explica qué es a los 2 segundos', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Placa con calor');
  const tag = page.locator('.matrix-tag').first();
  await expect(tag).toBeVisible();
  await tag.hover();
  const tip = page.locator('.hover-tip');
  await page.waitForTimeout(1000);
  await expect(tip).toBeHidden();
  await expect(tip).toContainText('Matriz', { timeout: 3000 });
  expect(problems).toEqual([]);
});
