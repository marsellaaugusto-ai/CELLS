import { expect, test, type Page } from '@playwright/test';
import { cell, dockTab, openApp, openExample, rail } from './helpers';

// Reference pictures of ten key views, compared pixel by pixel with the saved ones in
// e2e/__vistas__/. They catch what the other tests can't read: arrows over formulas, a panel that
// shifts, a chart that draws wrong. A change made on purpose is approved by saving them again:
//   npm run e2e:vistas              compare
//   npm run e2e:vistas -- -u        save the new pictures (look at them first)
// They don't run in CI: GitHub's machines draw fonts a little differently from the one that saved them.

test.describe.configure({ mode: 'parallel' });

/** Opens the app at a fixed date and time, with the clock stopped, so the header is always the same. */
async function start(page: Page, opts: { welcome?: boolean; theme?: 'dark' | 'light'; scale?: number } = {}) {
  await page.clock.setFixedTime(new Date('2026-12-11T15:00:00-03:00'));
  await page.addInitScript(([theme, scale]) => {
    localStorage.setItem('cells:theme', JSON.stringify(theme));
    localStorage.setItem('cells:uiScale', JSON.stringify(scale));
  }, [opts.theme ?? 'dark', opts.scale ?? 1] as const);
  return openApp(page, { welcome: opts.welcome });
}

/** Compares the whole window, hiding what changes on its own (saving state, the blinking caret). */
async function looks(page: Page, name: string, hide: string[] = []) {
  await page.waitForTimeout(400);
  await expect(page).toHaveScreenshot(`${name}.png`, {
    animations: 'disabled',
    caret: 'hide',
    maxDiffPixels: 150,
    mask: [page.getByText(/^(Guardando…|Guardado en este navegador)$/), ...hide.map((h) => page.locator(h))],
  });
}

test('hoja con datos y formatos', async ({ page }) => {
  await start(page);
  await openExample(page, 'Una lista de precios');
  await looks(page, '01-hoja');
});

test('esquema de ecuaciones', async ({ page }) => {
  await start(page);
  await openExample(page, 'Método de Euler contra la solución exacta');
  await cell(page, 'B12').click();
  await rail(page, 'Ecuación');
  await looks(page, '02-esquema');
});

test('panel derecho con gráficos de finanzas', async ({ page }) => {
  await start(page);
  await openExample(page, 'sistema francés');
  await dockTab(page, '2D');
  await looks(page, '03-panel-2d');
});

test('lienzo de funciones', async ({ page }) => {
  await start(page);
  await openExample(page, 'La secante que se vuelve tangente');
  await dockTab(page, 'Lienzos');
  await expect(page.locator('.dock-panel .cv-plot svg').first()).toBeVisible();
  await looks(page, '04-lienzo');
});

test('vista 3D', async ({ page }) => {
  await start(page);
  await openExample(page, 'Una partícula en espiral');
  await dockTab(page, '3D');
  await expect(page.locator('.dock-panel canvas').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await looks(page, '05-vista-3d');
});

test('gráfico colocado en la hoja', async ({ page }) => {
  await start(page);
  await openExample(page, 'sistema francés');
  await dockTab(page, '2D');
  await cell(page, 'E4').click();
  await page.locator('.dock-panel [data-chart-id]').nth(1).getByRole('button', { name: 'A la hoja' }).click();
  await expect(page.locator('.sheet-image img')).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar' }).last().click().catch(() => {});
  await cell(page, 'A1').click();
  await looks(page, '06-imagen-en-hoja');
});

test('bienvenida', async ({ page }) => {
  await start(page, { welcome: true });
  // The toolbar's dropdowns, blurred behind the welcome, come out a little different each time.
  await looks(page, '07-bienvenida', ['select']);
});

test('tema claro', async ({ page }) => {
  await start(page, { theme: 'light' });
  await openExample(page, 'sistema francés');
  await looks(page, '08-tema-claro');
});

test('app al 125 %', async ({ page }) => {
  await start(page, { scale: 1.25 });
  await openExample(page, 'Una lista de precios');
  await looks(page, '09-escala-125');
});

test('celular', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await start(page);
  await openExample(page, 'sistema francés');
  await looks(page, '10-celular');
});
