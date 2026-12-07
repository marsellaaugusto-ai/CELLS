import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// Units: typed with the value, worked out for formulas, mistakes marked, and set from Formato.

test('units: typed, worked out, checked and set from the panel', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'B1', '12 kN');
  await type(page, 'B2', '4,5 m');
  await type(page, 'B3', '=B1*B2/4');
  await type(page, 'B4', '=B1+B2');
  await type(page, 'C1', '1 m');
  await type(page, 'C2', '20 cm');
  await type(page, 'C3', '=C1+C2');
  await type(page, 'C4', '=C1+CONVERTIR(C2;"cm";"m")');

  // The value keeps its number; the unit shows after it and in the formula bar.
  await expect(cell(page, 'B1')).toHaveText('12kN');
  await cell(page, 'B1').click();
  await expect(page.getByLabel('Contenido de B1')).toHaveValue('12 kN');
  await expect(cell(page, 'B3')).toHaveText('13,5kN·m');
  await expect(cell(page, 'B3')).toHaveAttribute('title', /= 13,5 kJ/);

  // Different quantities, and the same quantity in another scale, are marked; CONVERTIR fixes it.
  await expect(cell(page, 'B4')).toHaveClass(/unit-issue/);
  await expect(cell(page, 'B4')).toHaveAttribute('title', /no son la misma magnitud/);
  await expect(cell(page, 'C3')).toHaveAttribute('title', /distinta escala/);
  await expect(cell(page, 'C4')).not.toHaveClass(/unit-issue/);
  await expect(cell(page, 'C4')).toHaveText('1,2m');

  // Formato → Unidad: the cell says kN, the formula gives kN·m.
  await cell(page, 'B3').click();
  await rail(page, 'Formato');
  const card = page.locator('.card', { hasText: 'Unidad ·' });
  await card.getByRole('button', { name: 'kN', exact: true }).click();
  await expect(cell(page, 'B3')).toHaveAttribute('title', /la celda dice kN/);
  await card.getByRole('button', { name: 'kN·m', exact: true }).click();
  await expect(cell(page, 'B3')).not.toHaveClass(/unit-issue/);
  expect(problems).toEqual([]);
});
