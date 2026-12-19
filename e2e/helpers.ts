import { expect, type Locator, type Page } from '@playwright/test';

// What the end-to-end tests share: opening the app, a new book or an example, reaching cells,
// and pressing a button the slow way a person does (press, a moment, release).

/**
 * Opens the app and collects what goes wrong in the page (errors, alert/confirm dialogs). The
 * first-time welcome is taken as seen unless `welcome` is true.
 */
export async function openApp(page: Page, { welcome = false } = {}): Promise<string[]> {
  if (!welcome) await page.addInitScript(() => localStorage.setItem('cells:welcomed', 'true'));
  // The tests measure in pixels at the app's full size (the default, Automático, is 90 %).
  await page.addInitScript(() => localStorage.getItem('cells:uiScale') ?? localStorage.setItem('cells:uiScale', '1'));
  // The tests read the panels with every section open (the default is one at a time).
  await page.addInitScript(() => localStorage.getItem('cells:show') ?? localStorage.setItem('cells:show', JSON.stringify({ accordion: false })));
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text().slice(0, 200)}`));
  // The published page can't show the browser's dialogs: the app must use its own.
  page.on('dialog', (d) => {
    problems.push(`dialog: ${d.message()}`);
    void d.dismiss();
  });
  await page.goto('/');
  await expect(page.locator('button.rail-btn').first()).toBeVisible();
  return problems;
}

export async function rail(page: Page, name: string) {
  // Vista is the gear at the rail's foot: a button named by its label, with no text.
  const named = page.locator(`button.rail-btn[aria-label="${name}"]`);
  // Programas is a tab of the right rail: clicking it again would close it, so an open one stays.
  if (name === 'Programas') {
    const tab = page.locator('nav.right-rail button.rail-btn', { hasText: 'Programas' });
    if ((await tab.getAttribute('aria-current')) !== 'page') await tab.click();
    return;
  }
  await (name === 'Vista' ? named : page.locator('button.rail-btn', { hasText: name })).first().click();
}

/** Starts an empty book (from the Archivo panel), and closes the panel. */
export async function newBook(page: Page) {
  await rail(page, 'Archivo');
  const before = await page.locator('.tabs .tab').first().elementHandle();
  await page.getByRole('button', { name: /Libro nuevo/ }).click();
  await before?.waitForElementState('hidden');
  await expect(page.locator('[data-key="A1"]')).toBeVisible();
}

/** Opens an example of the Guía by a piece of its description, and closes the panel. */
export async function openExample(page: Page, about: string) {
  await rail(page, 'Guía');
  const before = await page.locator('.tabs .tab').first().elementHandle();
  await page.locator('.guide-example', { hasText: about }).getByRole('button', { name: 'Abrir' }).click();
  await before?.waitForElementState('hidden');
  await expect(page.locator('.tabs .tab').first()).toBeVisible();
  await rail(page, 'Guía');
}

export const cell = (page: Page, key: string) => page.locator(`[data-key="${key}"]`);

/** The text a cell shows. */
export const shown = async (page: Page, key: string) => (await cell(page, key).innerText()).trim();

/** Writes in a cell by typing over it, as a person does. */
export async function type(page: Page, key: string, text: string) {
  await cell(page, key).click();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

/** Presses and releases a button at the place it was when the press began. */
export async function press(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.up();
}

/** Opens the right panel on a tab of its rail ('2D', 'Lienzos' or '3D'), if it isn't already. */
export async function dockTab(page: Page, name: '2D' | 'Lienzos' | '3D') {
  const btn = page.locator('.right-rail .rail-btn', { hasText: name });
  if ((await btn.getAttribute('aria-current')) !== 'page') await btn.click();
  await expect(page.locator('.dock-panel')).toBeVisible();
}

/** Shows a canvas of the sheet in the right panel, by its title. */
export async function openCanvas(page: Page, title: string) {
  await dockTab(page, 'Lienzos');
  const pick = page.locator('.dock-picks').getByRole('tab', { name: title });
  if (await pick.count()) await pick.first().click();
  await expect(page.locator('.dock-panel .cv-head .cv-title', { hasText: title })).toBeVisible();
}

/**
 * Picks a choice of the right-click menu that is open, opening the group it is in first
 * («Insertar ▸», «Pegar especial ▸»…) when it isn't in view.
 */
export async function pickMenu(page: Page, name: string | RegExp) {
  const item = page.locator('.ctx-menu').getByRole('button', { name }).first();
  if (!(await item.isVisible())) {
    const groups = page.locator('.ctx-menu .ctx-sub > button[data-sub]');
    for (let i = 0; i < (await groups.count()); i++) {
      await groups.nth(i).click();
      if (await item.isVisible()) break;
    }
  }
  await item.click();
}
