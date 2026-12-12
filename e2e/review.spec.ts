import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// The checks added on top of the audit: a declared range per column (validation), the
// semáforo of the whole sheet, and the comparison of a saved version with the book now.

test('validación, semáforo y comparación de versiones', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  const raw: [string, string][] = [['A1', 'Carga [kN]'], ['A2', '10'], ['A3', '12'], ['A4', '300'], ['A5', '11'], ['A6', '=SUMA(A2:A4)']];
  for (const [k, v] of raw) await type(page, k, v);

  // A rule for A2:A5: between 0 and 50. A4 breaks it.
  await cell(page, 'A2').click();
  await cell(page, 'A5').click({ modifiers: ['Shift'] });
  await rail(page, 'Datos');
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Validación de A2:A5' }) });
  await card.getByLabel('Mínimo').fill('0');
  await card.getByLabel('Máximo').fill('50');
  await card.getByRole('button', { name: 'Aplicar a A2:A5' }).click();
  await expect(cell(page, 'A4')).toHaveClass(/rule-bad/);
  await expect(cell(page, 'A3')).not.toHaveClass(/rule-bad/);
  await expect(cell(page, 'A4')).toHaveAttribute('title', /Vale 300 y tiene que ser un número entre 0 y 50/);

  // The audit lists it, and the SUMA that stops before A5.
  await rail(page, 'Ecuación');
  const audit = page.locator('.card', { has: page.getByRole('heading', { name: 'Revisar la planilla' }) });
  await audit.getByRole('button', { name: 'Buscar defectos' }).click();
  await expect(audit).toContainText('1 celda no cumple su validación');
  await expect(audit).toContainText('no llega al final de su lista');

  // The semáforo paints the sheet and follows the edits.
  await audit.getByLabel('Semáforo en la hoja').check();
  await expect(cell(page, 'A4')).toHaveClass(/sem-warn/);
  await expect(cell(page, 'A6')).toHaveClass(/sem-warn/);
  await type(page, 'A6', '=SUMA(A2:A5)');
  await expect(cell(page, 'A6')).toHaveClass(/sem-ok/);
  await expect(audit.locator('.sem-legend')).toContainText('1 fórmula sin observaciones');
  await audit.getByLabel('Semáforo en la hoja').uncheck();
  await expect(cell(page, 'A6')).not.toHaveClass(/sem-/);

  // A saved version compared with now: the typed change and the result that moved with it.
  await rail(page, 'Archivo');
  const hist = page.locator('.card', { hasText: 'Historial de versiones' });
  await hist.getByLabel('Nombre de la versión').fill('antes');
  await hist.getByRole('button', { name: 'Guardar versión' }).click();
  await type(page, 'A3', '20');
  await hist.locator('.version-item', { hasText: 'antes' }).getByRole('button').first().click();
  await hist.getByRole('button', { name: 'Comparar' }).click();
  const rows = hist.locator('.vc-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('A3');
  await expect(rows.nth(0)).toContainText('12 → 20');
  await expect(rows.nth(1)).toContainText('resultado distinto');
  await expect(rows.nth(1)).toContainText('333 → 341');
  await hist.getByRole('button', { name: 'Marcar en la hoja' }).click();
  await expect(cell(page, 'A6')).toHaveClass(/nt-mark/);
  expect(problems).toEqual([]);
});
