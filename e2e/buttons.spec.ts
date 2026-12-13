import { expect, test } from '@playwright/test';
import { openApp, openCanvas, openExample, press } from './helpers';

// "I pressed it and nothing happened": a field that saves when it loses focus used to redraw the
// page between the press and the release of the next button, which moved away and lost its click.
// These press buttons right after typing, the way a person does.

test('a button pressed right after typing in a canvas field gets its click', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Suma, producto, módulo');
  await openCanvas(page, 'z ↦ z²');
  const layers = page.locator('.cv-layer');
  const add = page.locator('.cv-add').getByRole('button', { name: 'Agregar capa' });
  await expect(layers).toHaveCount(1);
  for (const [text, count] of [['1/z', 2], ['z^2', 3]] as const) {
    const field = page.getByLabel('w = f(z)').first();
    await field.click();
    await field.fill(text);
    await press(page, add);
    await expect(layers).toHaveCount(count);
    await expect(field).toHaveValue(text);
  }
  expect(problems).toEqual([]);
});

test('renaming a sheet, then pressing another tab', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Suma, producto, módulo');
  await page.locator('.tabs button.tab').first().dblclick();
  await page.locator('.tab-input').fill('Un nombre de hoja bastante más largo');
  await press(page, page.locator('.right-rail .rail-btn', { hasText: '2D' }));
  await expect(page.locator('.tabs button.tab').first()).toHaveText('Un nombre de hoja bastante más largo');
  await expect(page.locator('.dock-panel[aria-label="Panel Gráficos de la hoja"]')).toBeVisible();
  // Escape drops a rename.
  await page.locator('.tabs button.tab').first().dblclick();
  await page.locator('.tab-input').fill('NO');
  await page.keyboard.press('Escape');
  await expect(page.locator('.tabs button.tab').first()).toHaveText('Un nombre de hoja bastante más largo');
  expect(problems).toEqual([]);
});

test('questions are asked by the app, not by the browser', async ({ page }) => {
  const problems = await openApp(page);
  await openExample(page, 'Suma, producto, módulo');
  await openCanvas(page, 'z ↦ z²');
  const write = page.getByRole('button', { name: 'Escribir los resultados en la hoja' });
  await write.click();
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('Se van a reemplazar 4 celdas');
  await question.getByRole('button', { name: 'Cancelar' }).click();
  await expect(question).toHaveCount(0);
  await write.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reemplazar' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(problems).toEqual([]); // no alert() or confirm()
});

test('every button in the side panels can be pressed', async ({ page }) => {
  // Over a hundred buttons, each pressed and checked.
  test.setTimeout(360_000);
  const problems = await openApp(page);
  await openExample(page, 'La secante que se vuelve');
  // Buttons that open files, leave the book or remove things are left alone.
  const skip = /borrar|eliminar|nuevo|libro|salir|sesión|descargar|exportar|xlsx|csv|json|png|pdf|abrir|imprimir|invitar|quitar|conectar|enviar|entrar|cerrar|deshacer|rehacer|cancelar|ocultar|»|«|×/i;
  for (const panel of ['Datos', 'Explorar', 'Formato', 'Fórmulas', 'Gráficos', 'Ecuación', 'Enseñar', 'Vista']) {
    await page.locator('button.rail-btn', { hasText: panel }).first().click();
    const buttons = page.locator('aside.panel:not(.dock-panel) button:visible');
    const n = await buttons.count();
    for (let i = 0; i < n; i++) {
      const b = buttons.nth(i);
      if (!(await b.isVisible().catch(() => false)) || (await b.isDisabled())) continue;
      const label = ((await b.innerText()) || (await b.getAttribute('aria-label')) || '').trim();
      if (!label || skip.test(label)) continue;
      // Fails when something covers the button: then it could never be pressed.
      await b.click({ timeout: 3000 });
      const q = page.getByRole('alertdialog');
      if (await q.count()) await q.getByRole('button', { name: 'Cancelar' }).click();
      if (!(await page.locator('aside.panel:not(.dock-panel)').count())) await page.locator('button.rail-btn', { hasText: panel }).first().click();
    }
  }
  expect(problems).toEqual([]);
});

test('every button of the toolbar, the Esquema and the Programa can be pressed', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = await openApp(page);
  await openExample(page, 'La secante que se vuelve');
  // Those that open files or windows, print or leave are left alone.
  const skip = /png|pdf|imprimir|ventana|descargar|exportar|borrar|eliminar|deshacer|rehacer|«|»|×/i;
  const pressAll = async (scope: string) => {
    const buttons = page.locator(`${scope} button:visible`);
    const n = await buttons.count();
    for (let i = 0; i < n; i++) {
      const b = buttons.nth(i);
      if (!(await b.isVisible().catch(() => false)) || (await b.isDisabled())) continue;
      const label = ((await b.getAttribute('aria-label')) || (await b.innerText()) || (await b.getAttribute('title')) || '').trim();
      if (!label || skip.test(label)) continue;
      await b.click({ timeout: 3000 });
      // Whatever it opened (a menu, a list, a question) closes with Escape.
      await page.keyboard.press('Escape');
      const q = page.getByRole('alertdialog');
      if (await q.count()) await q.getByRole('button', { name: 'Cancelar' }).click();
    }
  };
  await page.locator('[data-key="B6"]').click();
  await pressAll('[role="toolbar"][aria-label="Formato"]');
  await page.locator('button.rail-btn', { hasText: 'Ecuación' }).first().click();
  await pressAll('section.display.equation > .display-strip');
  await page.locator('button.rail-btn', { hasText: 'Programas' }).first().click();
  await page.locator('.pg-template', { hasText: 'Collatz 3z+1' }).first().click();
  await pressAll('section.pg-display');
  expect(problems).toEqual([]);
});
