import { expect, test } from '@playwright/test';
import { cell, openApp, rail } from './helpers';

// The first time: three ways to start, chosen with the mouse, and then never again.

test('the first time offers how to start; an example opens the Guía, and it does not come back', async ({ page }) => {
  const problems = await openApp(page, { welcome: true });
  const dialog = page.getByRole('dialog', { name: 'Bienvenida' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Revisá · Ecuación');
  await dialog.getByRole('button', { name: /Ver un ejemplo/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('complementary', { name: 'Panel Guía' })).toBeVisible();
  await expect(page.locator('.mode-about')).toContainText('Ejemplos');
  await page.reload();
  await expect(page.locator('button.rail-btn').first()).toBeVisible();
  await expect(dialog).toBeHidden();
  expect(problems).toEqual([]);
});

test('the first time: an empty sheet is a click away, and Esc closes it too', async ({ page }) => {
  const problems = await openApp(page, { welcome: true });
  const dialog = page.getByRole('dialog', { name: 'Bienvenida' });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await cell(page, 'A1').click();
  await expect(cell(page, 'A1')).toBeVisible();
  // The panels follow the work: Explorar holds sliders and goal seek, Enseñar the groups.
  await rail(page, 'Explorar');
  await expect(page.locator('.card', { hasText: 'Deslizadores' })).toBeVisible();
  await expect(page.locator('.card', { hasText: 'Buscar objetivo' })).toBeVisible();
  await rail(page, 'Enseñar');
  await expect(page.locator('.card', { hasText: 'Grupos' })).toBeVisible();
  expect(problems).toEqual([]);
});
