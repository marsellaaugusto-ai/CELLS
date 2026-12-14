import { expect, test, type Locator, type Page } from '@playwright/test';
import { cell, openApp, shown } from './helpers';

// "As a person": the whole path of a task with the pointer — click, drag, right click — and the
// keyboard only to type values. Things are found by what the screen says; if a test can't find a
// button by its words, a person won't either. Then a long run of random clicks (with a seed, to
// repeat a failure) that must leave no error. Run in both themes and at two sizes of the app.

/** Press and release like a hand: move there, press, a moment, release. */
async function tap(page: Page, target: Locator, button: 'left' | 'right' = 'left') {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.mouse.down({ button });
  await page.waitForTimeout(40);
  await page.mouse.up({ button });
}
const panel = (page: Page, name: string) => tap(page, page.locator('button.rail-btn', { hasText: name }).first());
/** Types in a cell picked with the pointer, and confirms with Enter. */
async function write(page: Page, key: string, text: string) {
  await tap(page, cell(page, key));
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

const VARIANTS = [
  { name: 'oscuro, 100 %', theme: 'dark', scale: 1 },
  { name: 'claro, 80 %', theme: 'light', scale: 0.8 },
  { name: 'claro, 125 %', theme: 'light', scale: 1.25 },
];

for (const v of VARIANTS) {
  test.describe(`como una persona (${v.name})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(([theme, scale]) => {
        localStorage.setItem('cells:theme', JSON.stringify(theme));
        localStorage.setItem('cells:uiScale', JSON.stringify(scale));
      }, [v.theme, v.scale] as const);
    });

    test('the path of a task: data, formulas, review, explore, chart, download', async ({ page }) => {
      const problems = await openApp(page);
      // A new book.
      await panel(page, 'Archivo');
      await tap(page, page.getByRole('button', { name: /Libro nuevo/ }));
      await expect(cell(page, 'A1')).toBeVisible();

      // Data, and a formula written by pointing at cells.
      await write(page, 'A1', 'Base');
      await write(page, 'B1', '3');
      await write(page, 'A2', 'Altura');
      await write(page, 'B2', '4');
      await write(page, 'A3', 'Área');
      await tap(page, cell(page, 'B3'));
      await page.keyboard.type('=');
      await tap(page, cell(page, 'B1'));
      await page.keyboard.type('*');
      await tap(page, cell(page, 'B2'));
      await page.keyboard.press('Enter');
      expect(await shown(page, 'B3')).toBe('12');

      // Review: the formula as mathematics, and its diagram.
      await tap(page, cell(page, 'B3'));
      await tap(page, page.getByRole('button', { name: '∑ Notación' }));
      await expect(page.locator('.notation')).toBeVisible();
      await panel(page, 'Ecuación');
      await expect(page.locator('.equation-dag, .formula-dag').first()).toBeVisible({ timeout: 10_000 });

      // Explore: which height gives an area of 18.
      await panel(page, 'Explorar');
      const seek = page.locator('.card', { hasText: 'Buscar objetivo' });
      await tap(page, seek.getByLabel('Valor buscado'));
      await page.keyboard.type('18');
      await tap(page, seek.getByLabel('Celda que cambia'));
      await page.keyboard.type('B2');
      await tap(page, seek.getByRole('button', { name: 'Buscar', exact: true }));
      await expect(cell(page, 'B2')).toHaveText('6');

      // A chart of the data, chosen by dragging over it.
      const a = (await cell(page, 'A1').boundingBox())!, b = (await cell(page, 'B2').boundingBox())!;
      await page.mouse.move(a.x + 10, a.y + 10);
      await page.mouse.down();
      await page.mouse.move(b.x + 10, b.y + 10, { steps: 6 });
      await page.mouse.up();
      await expect(page.locator('.formula .addr')).toHaveValue('A1:B2');
      await panel(page, 'Gráficos');
      await tap(page, page.getByRole('button', { name: /Insertar gráfico con A1:B2/ }));
      await expect(page.locator('[data-chart-id]').first()).toBeVisible();

      // Name the book from the header, and download it as Excel. (A name without accents: the test
      // browser drops accented download names, which a normal Chrome keeps.)
      await tap(page, page.locator('.app-head-file'));
      await page.keyboard.press('Control+a');
      await page.keyboard.type('Area del rectangulo');
      await page.keyboard.press('Enter');
      await expect(page.locator('.app-head-file')).toHaveText('Area del rectangulo');
      await panel(page, 'Archivo');
      const download = page.waitForEvent('download');
      await tap(page, page.getByRole('button', { name: 'Descargar .xlsx' }));
      expect((await download).suggestedFilename()).toBe('Area del rectangulo.xlsx');
      expect(problems).toEqual([]);
    });
  });
}

// The seed 7 runs on every push; CELLS_SEEDS="1,2,3" runs others, to look for new bugs.
const SEEDS = (process.env.CELLS_SEEDS ?? '7').split(',').map(Number);
for (const start of SEEDS) {
  test(`a long run of random clicks, drags and keys leaves no error (seed ${start})`, async ({ page }) => {
    test.setTimeout(150_000);
    const problems = await openApp(page);
    // A small generator with a seed, so a failure can be repeated exactly.
    let seed = start;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const size = page.viewportSize()!;
    page.on('download', (d) => void d.cancel());
    page.on('filechooser', () => {});
    const keys = ['Escape', 'Enter', 'Tab', 'ArrowDown', 'Delete', 'Control+z', 'Control+y', '1', '='];
    for (let i = 0; i < 250; i++) {
      const x = Math.floor(rnd() * size.width), y = Math.floor(rnd() * size.height);
      const r = rnd();
      if (r < 0.1) await page.mouse.click(x, y, { button: 'right' });
      else if (r < 0.2) await page.mouse.dblclick(x, y);
      else if (r < 0.3) await page.keyboard.press(keys[Math.floor(rnd() * keys.length)]);
      else if (r < 0.35) {
        // A drag, a little to the right and down.
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 60 * rnd(), y + 60 * rnd(), { steps: 4 });
        await page.mouse.up();
      } else await page.mouse.click(x, y);
      // Let the page answer before the next click.
      if (i % 25 === 0) await page.waitForTimeout(50);
    }
    expect(problems).toEqual([]);
  });
}
