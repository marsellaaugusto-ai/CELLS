import { expect, test } from '@playwright/test';
import { cell, newBook, openApp, rail, type } from './helpers';

// Exercise mode: the teacher solves the sheet, marks the answers and switches to student mode;
// the student fills the yellow cells, checks, and can't change anything else.

test('the teacher prepares an exercise and the student solves it', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await type(page, 'A1', 'Base');
  await type(page, 'B1', '3');
  await type(page, 'A2', 'Altura');
  await type(page, 'B2', '4');
  await type(page, 'A3', 'Área');
  await type(page, 'B3', '=B1*B2');

  await cell(page, 'B3').click();
  await rail(page, 'Compartir');
  const card = page.locator('.card', { hasText: 'Ejercicio para alumnos' });
  await card.getByRole('button', { name: 'Marcar B3 como respuesta' }).click();
  await card.getByLabel('Pista para B3').fill('base por altura');
  await card.getByLabel('Pista para B3').press('Tab');
  await card.getByLabel('PIN para salir del modo alumno').fill('1234');
  await card.getByRole('button', { name: 'Pasar a modo alumno' }).click();

  // Student mode: the answer is empty and yellow; the data can't be changed.
  await expect(cell(page, 'B3')).toHaveText('');
  await expect(cell(page, 'B3')).toHaveClass(/ex-answer/);
  await cell(page, 'B1').click();
  await page.keyboard.type('5');
  await expect(page.getByLabel('Editar celda')).toHaveCount(0);
  await expect(cell(page, 'B1')).toHaveText('3');

  // A wrong answer, then the right one.
  await type(page, 'B3', '=B1+B2');
  const banner = page.locator('.ex-banner');
  await banner.getByRole('button', { name: 'Comprobar' }).click();
  await expect(banner).toContainText('0 de 1');
  await expect(cell(page, 'B3')).toHaveClass(/ex-wrong/);
  await expect(page.locator('.card', { hasText: 'Ejercicio' }).first()).toContainText('Pista: base por altura');
  await type(page, 'B3', '12');
  await expect(banner).toContainText('1 de 1');
  await expect(cell(page, 'B3')).toHaveClass(/ex-right/);

  // Back to the teacher only with the PIN; then the solution is back in its cell.
  const student = page.locator('.card', { hasText: 'Completá las celdas amarillas' });
  await student.locator('summary').click();
  await student.getByLabel('PIN del docente').fill('0000');
  await student.getByRole('button', { name: 'Volver a modo docente' }).click();
  await expect(page.locator('.notice').filter({ hasText: 'PIN' })).toBeVisible();
  await student.getByLabel('PIN del docente').fill('1234');
  await student.getByRole('button', { name: 'Volver a modo docente' }).click();
  await cell(page, 'B3').click();
  await expect(page.getByLabel('Contenido de B3')).toHaveValue('=B1*B2');
  expect(problems).toEqual([]);
});
