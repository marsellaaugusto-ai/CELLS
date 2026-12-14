import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// The layout of 4.23: the bar on top across the whole window, the panels' sections that fold (one
// at a time, or pinned), the panel's head that stays while it scrolls, the Celda panel, the
// density, the right-click menu at the app's size, and the Gráfico of a program moved by dragging.

test('sections fold one at a time, a pinned one stays open, and the head stays in view', async ({ page }) => {
  // As a person sees it the first time: one section open at a time.
  await page.addInitScript(() => localStorage.setItem('cells:show', JSON.stringify({ accordion: true })));
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Datos');
  const panel = page.getByRole('complementary', { name: 'Panel Datos' });
  const toggle = (name: string) => panel.getByRole('button', { name, exact: true });
  // The first section is the open one; the others are titles.
  await expect(toggle('Calcular')).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle('Fuentes')).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.getByRole('button', { name: /Recalcular hoja/ })).toBeVisible();

  // Opening Fuentes folds Calcular.
  await toggle('Fuentes').click();
  await expect(toggle('Fuentes')).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle('Calcular')).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.getByRole('button', { name: /Recalcular hoja/ })).toHaveCount(0);

  // Pinned, Fuentes stays open when another opens.
  await panel.getByRole('button', { name: 'Fijar Fuentes abierta' }).click();
  await toggle('Cálculo iterativo').click();
  await expect(toggle('Fuentes')).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle('Cálculo iterativo')).toHaveAttribute('aria-expanded', 'true');

  // A section named by the cell keeps its state when another cell is chosen.
  await toggle('Validación de A1').click();
  await cell(page, 'C3').click();
  await expect(toggle('Validación de C3')).toHaveAttribute('aria-expanded', 'true');

  // Remembered on reload.
  await page.reload();
  await expect(page.locator('button.rail-btn').first()).toBeVisible();
  if (!(await page.getByRole('complementary', { name: 'Panel Datos' }).isVisible())) await rail(page, 'Datos');
  await expect(page.getByRole('complementary', { name: 'Panel Datos' }).getByRole('button', { name: 'Fuentes', exact: true })).toHaveAttribute('aria-expanded', 'true');

  // The panel's head stays at the top while it scrolls.
  const p2 = page.getByRole('complementary', { name: 'Panel Datos' });
  await p2.evaluate((el) => (el.scrollTop = el.scrollHeight));
  const head = (await p2.locator('.mode-head').boundingBox())!;
  const box = (await p2.boundingBox())!;
  expect(Math.abs(head.y - box.y)).toBeLessThan(3);
  expect(problems).toEqual([]);
});

test('the bar on top spans the window; the Celda panel; the density; the menu at the app size', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const bar = (await page.locator('.app-head').boundingBox())!;
  const rail0 = (await page.locator('nav.rail').first().boundingBox())!;
  expect(bar.x).toBeLessThanOrEqual(rail0.x + 1);
  expect(bar.y + bar.height).toBeLessThanOrEqual(rail0.y + 1);
  // Exacto is on the bar.
  await expect(page.locator('.app-head').getByRole('button', { name: /Decimal|Exacto/ })).toBeVisible();

  // Celda: what the chosen cell holds.
  await type(page, 'A1', '=1/3');
  await cell(page, 'A1').click();
  await rail(page, 'Celda');
  const facts = page.locator('.cell-facts');
  await expect(facts).toContainText('Fórmula');
  await expect(facts).toContainText('=1/3');
  await expect(facts).toContainText('1/3');
  await expect(page.getByRole('button', { name: 'Convertir A1 en deslizador' })).toBeDisabled();

  // Density: Cómoda makes the buttons taller than Compacta (the default).
  const pill = page.getByRole('button', { name: 'Convertir A1 en deslizador' });
  const compact = (await pill.boundingBox())!.height;
  await rail(page, 'Vista');
  await page.getByRole('group', { name: 'Densidad' }).getByRole('button', { name: 'Cómoda' }).click();
  await rail(page, 'Celda');
  expect((await pill.boundingBox())!.height).toBeGreaterThan(compact + 3);

  // The right-click menu opens where the pointer is, and is smaller at 75 %.
  const at = async () => {
    const b = (await cell(page, 'C4').boundingBox())!;
    await page.mouse.click(b.x + 10, b.y + 10, { button: 'right' });
    const m = (await page.locator('.ctx-menu').boundingBox())!;
    await page.keyboard.press('Escape');
    return { m, b };
  };
  const big = await at();
  expect(Math.abs(big.m.x - (big.b.x + 10))).toBeLessThan(4);
  await page.locator('.app-scale-btn').click();
  await page.getByRole('menuitemradio', { name: /75/ }).click();
  const small = await at();
  expect(small.m.width).toBeLessThan(big.m.width * 0.85);
  expect(Math.abs(small.m.x - (small.b.x + 10))).toBeLessThan(4);
  expect(Math.abs(small.m.y - (small.b.y + 10))).toBeLessThan(4);
  expect(problems).toEqual([]);
});

test('the Gráfico of a program follows a drag exactly, and a double click shows all of it', async ({ page }) => {
  const problems = await openApp(page);
  await rail(page, 'Programas');
  await page.locator('.pg-template', { hasText: 'Collatz 3z+1' }).first().click();
  const plot = page.getByRole('complementary', { name: 'Gráfico del recorrido' });
  const svg = plot.locator('svg.pg-plot-svg');
  const all = plot.getByRole('button', { name: 'Ver todo' });
  await expect(all).toBeDisabled();
  // The axis's 0 moves by what the pointer moved, in many small steps.
  const zero = () => svg.locator('.pg-plot-ticks text', { hasText: /^0$/ }).first().boundingBox();
  const before = (await zero())!;
  const b = (await svg.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 80, b.y + b.height / 2, { steps: 20 });
  await page.mouse.up();
  await expect(all).toBeEnabled();
  const after = (await zero())!;
  expect(Math.abs(after.x - before.x - 80)).toBeLessThan(6);
  // A double click: all of it again.
  await svg.dblclick({ position: { x: 20, y: 20 } });
  await expect(all).toBeDisabled();
  expect(problems).toEqual([]);
});

test('a wide Gráfico fills its panel (no bands at the sides) and names the point under the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 860 });
  await page.addInitScript(() => localStorage.setItem('cells:pgPlotW', '1400'));
  const problems = await openApp(page);
  await rail(page, 'Programas');
  await page.locator('.pg-template', { hasText: 'Collatz 3z+1' }).first().click();
  const plot = page.getByRole('complementary', { name: 'Gráfico del recorrido' });
  const svg = plot.locator('svg.pg-plot-svg');
  await expect(svg).toBeVisible();
  // The drawing is shown at its own proportions, as wide as the panel and no taller than it.
  const [box, panel, viewBox] = [(await svg.boundingBox())!, (await plot.boundingBox())!, (await svg.getAttribute('viewBox'))!.split(' ').map(Number)];
  expect(Math.abs(box.width / box.height - viewBox[2] / viewBox[3])).toBeLessThan(0.02);
  expect(box.width).toBeGreaterThan(panel.width - 40);
  expect(box.y + box.height).toBeLessThan(panel.y + panel.height);
  const pt = (await plot.locator('.pg-plot-start').first().boundingBox())!;
  await page.mouse.move(pt.x + pt.width / 2, pt.y + pt.height / 2);
  await expect(plot.getByRole('tooltip')).toContainText('vuelta 0');
  expect(problems).toEqual([]);
});
