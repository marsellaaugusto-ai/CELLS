import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, shown, type } from './helpers';

// Exacto: formula results as fractions, π and roots; typed numbers stay as typed; the Fracción
// format per cell.

test('Exacto: los resultados de fórmulas como fracciones, π y raíces, también en un cálculo iterativo', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '=1/3');
  await type(page, 'A2', '=PI()*3/4');
  await type(page, 'A3', '=RAIZ(2)/2');
  await type(page, 'A4', '=(1+RAIZ(5))/2');
  await type(page, 'A5', '0,25');
  // Herón for √2: x ← (x + 2/x)/2.
  await type(page, 'B1', '1');
  for (let r = 2; r <= 7; r++) await type(page, `B${r}`, `=(B${r - 1}+2/B${r - 1})/2`);
  // An inverse matrix spills: every cell of it, not only the formula's.
  for (const [k, v] of [['D1', '2'], ['E1', '1'], ['D2', '1'], ['E2', '3']]) await type(page, k, v);
  await type(page, 'F1', '=MINVERSA(D1:E2)');
  await expect.poll(() => shown(page, 'A1')).toMatch(/^0,333/);
  const toggle = page.getByRole('button', { name: /Decimal|Exacto/ });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => shown(page, 'A1')).toBe('1/3');
  expect(await shown(page, 'A2')).toBe('3π/4');
  expect(await shown(page, 'A3')).toBe('√2/2');
  expect(await shown(page, 'A4')).toBe('(1+√5)/2');
  // Typed numbers stay as typed.
  expect(await shown(page, 'A5')).toBe('0,25');
  expect(await shown(page, 'B2')).toBe('3/2');
  expect(await shown(page, 'B3')).toBe('17/12');
  expect(await shown(page, 'B4')).toBe('577/408');
  expect(await shown(page, 'B7')).toBe('√2');
  expect([await shown(page, 'F1'), await shown(page, 'G1'), await shown(page, 'F2'), await shown(page, 'G2')]).toEqual(['3/5', '-1/5', '-1/5', '2/5']);
  // The formula bar keeps the formula; off again, decimals.
  await toggle.click();
  await expect.poll(() => shown(page, 'A1')).toMatch(/^0,333/);
  expect(problems).toEqual([]);
});

test('formato Fracción en una celda, desde la barra de herramientas', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', '0,375');
  await cell(page, 'A1').click();
  await page.getByLabel('Formato de número').selectOption('fraction');
  await expect.poll(() => shown(page, 'A1')).toBe('3/8');
  expect(problems).toEqual([]);
});
