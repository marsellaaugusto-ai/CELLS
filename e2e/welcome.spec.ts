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

test('the first time: «Hoja vacía» opens an empty book', async ({ page }) => {
  const problems = await openApp(page, { welcome: true });
  await expect(cell(page, 'A1')).toHaveText('Producto');
  await page.getByRole('dialog', { name: 'Bienvenida' }).getByRole('button', { name: /Hoja vacía/ }).click();
  await expect(page.getByRole('dialog', { name: 'Bienvenida' })).toBeHidden();
  await expect(cell(page, 'A1')).toHaveText('');
  await expect(cell(page, 'B2')).toHaveText('');
  expect(problems).toEqual([]);
});

test('the first time: Esc closes the welcome and the panels are there', async ({ page }) => {
  const problems = await openApp(page, { welcome: true });
  const dialog = page.getByRole('dialog', { name: 'Bienvenida' });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await cell(page, 'A1').click();
  await expect(cell(page, 'A1')).toBeVisible();
  // The panels follow the work: Explorar holds sliders and goal seek, Compartir the groups.
  await rail(page, 'Explorar');
  await expect(page.locator('.card', { hasText: 'Deslizadores' })).toBeVisible();
  await expect(page.locator('.card', { hasText: 'Buscar objetivo' })).toBeVisible();
  await rail(page, 'Compartir');
  await expect(page.locator('.card', { hasText: 'Grupos' })).toBeVisible();
  // Compartir holds working with others and teaching; Conectar and Enseñar are no longer on the rail.
  await expect(page.locator('.card h2', { hasText: 'Edición en vivo' })).toBeVisible();
  await expect(page.locator('.card h2', { hasText: 'Ejercicio para alumnos' })).toBeVisible();
  await expect(page.locator('button.rail-btn', { hasText: /Conectar|Enseñar|Vista/ })).toHaveCount(0);
  // Vista is the gear at the rail's foot; a second click hides its panel.
  const gear = page.getByRole('button', { name: 'Vista', exact: true });
  await gear.click();
  await expect(page.locator('.mode-head h1')).toHaveText('Vista');
  await expect(gear).toHaveAttribute('aria-current', 'page');
  await gear.click();
  await expect(gear).not.toHaveAttribute('aria-current', 'page');
  expect(problems).toEqual([]);
});
