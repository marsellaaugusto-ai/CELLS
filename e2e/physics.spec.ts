import { expect, test } from '@playwright/test';
import { cell, dockTab, openApp, openExample, type } from './helpers';

// Modern physics in 3D: space curved by a mass (and the black hole it becomes when squeezed),
// the hydrogen atom's orbitals, and two heat plates compared.

test('espacio-tiempo: la superficie de Flamm, y un agujero negro al comprimir el cuerpo', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'agujero negro');
  await dockTab(page, '3D');
  const view = page.getByRole('figure', { name: 'El espacio curvado por M (Flamm)' });
  await expect(view.locator('canvas')).toBeVisible({ timeout: 15_000 });
  await expect(cell(page, 'B9')).toContainText('Estrella');
  await type(page, 'B6', '1');
  await expect(cell(page, 'B9')).toContainText('Agujero negro');
  await expect(view.getByRole('status')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('hidrógeno: el orbital 2p en 3D y otro con los deslizadores de n, l y m', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'orbitales');
  await expect(cell(page, 'B9')).toHaveText('2p');
  await dockTab(page, '3D');
  const view = page.getByRole('figure', { name: /ψ en el plano xz/ });
  await expect(view.locator('canvas')).toBeVisible({ timeout: 15_000 });
  await type(page, 'B5', '3');
  await type(page, 'B6', '2');
  await expect(cell(page, 'B9')).toHaveText('3d');
  await expect(view.getByRole('status')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('placa con calor: las placas A y B comparadas en 3D', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'mapa de temperaturas');
  await dockTab(page, '3D');
  const view = page.getByRole('figure', { name: 'Placa A y placa B (azul)' });
  await expect(view.locator('canvas')).toBeVisible({ timeout: 15_000 });
  await expect(view.getByRole('status')).toHaveCount(0);
  expect(problems).toEqual([]);
});
