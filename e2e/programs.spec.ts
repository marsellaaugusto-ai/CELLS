import { expect, test, type Locator, type Page } from '@playwright/test';
import { newBook, openApp, rail, shown, type } from './helpers';

// Programas: a program from an example, used in the sheet as a function; a wire drawn with the
// mouse; a formula changed on a node; the rounds gone through one by one.

const template = (page: Page, title: string) => page.locator('.pg-template', { hasText: title }).first().click();

/** Drags from one port's dot to another's, as a person does. */
async function drawWire(page: Page, from: Locator, to: Locator) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await page.mouse.up();
}

test('un programa con nodos se usa en la hoja como una función', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Collatz');
  const editor = page.locator('.pg-editor');
  await expect(editor.locator('.pg-frame')).toHaveCount(1);
  await expect(page.locator('.pg-list-item', { hasText: 'COLLATZ' })).toBeVisible();

  await type(page, 'A1', '27');
  await type(page, 'B1', '=COLLATZ(A1;"pasos")');
  await type(page, 'C1', '=COLLATZ(A1)');
  await type(page, 'D1', '=PROGRAMA("COLLATZ"; 7; "motivo")');
  await expect.poll(() => shown(page, 'B1')).toBe('111');
  await expect.poll(() => shown(page, 'C2')).toBe('82');
  await expect.poll(() => shown(page, 'D1')).toContain('condición cumplida');

  // Recorrer: the rounds with the sample value (7), one by one.
  await page.getByRole('button', { name: 'Vuelta siguiente' }).click();
  await expect(page.locator('.pg-round')).toHaveText('vuelta 1 de 16');
  await page.getByRole('button', { name: 'Vuelta siguiente' }).click();
  await expect(page.locator('.pg-round')).toHaveText('vuelta 2 de 16');
  // n₂ = 22 is divisible by 2: the first case is the one taken.
  await expect(editor.locator('.pg-case').first()).toHaveClass(/pg-chosen/);
  await page.getByRole('button', { name: 'Ver el final' }).click();

  // Changing a node changes the sheet: with the sumando at −1, 3n−1 falls into a cycle instead of reaching 1.
  const sumando = editor.locator('.pg-node-value').nth(2).getByLabel('Valor', { exact: true });
  await expect(editor.locator('.pg-node-value').nth(2).getByLabel('Nombre del valor')).toHaveValue('sumando');
  await sumando.fill('-1');
  await sumando.press('Enter');
  await type(page, 'E1', '=COLLATZ(5;"motivo")');
  await expect.poll(() => shown(page, 'E1')).toMatch(/^ciclo/);
  expect(problems).toEqual([]);
});

test('se conecta un cable arrastrando de una salida a una entrada', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  const editor = page.locator('.pg-editor');
  await editor.getByRole('button', { name: '+ Salida' }).click();
  const outputs = editor.locator('.pg-node-output');
  await expect(outputs).toHaveCount(2);
  const fresh = outputs.nth(1);
  await expect(fresh.locator('.pg-result')).toHaveText('= #NAME?');
  const formulaOut = editor.locator('.pg-node-formula [data-pg-dir="out"]');
  await drawWire(page, formulaOut, fresh.locator('[data-pg-dir="in"]'));
  await expect(fresh.locator('.pg-result')).toHaveText('= 10');
  await expect(editor.locator('.pg-wire')).toHaveCount(3);
  // In the sheet: the first output by default, the new one by its name.
  await type(page, 'A1', '=MI.PROGRAMA(2)');
  await type(page, 'A2', '=MI.PROGRAMA(2; "resultado2")');
  await expect.poll(() => shown(page, 'A1')).toBe('5');
  await expect.poll(() => shown(page, 'A2')).toBe('5');
  expect(problems).toEqual([]);
});

test('un paso extra en el medio de un cable', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  const editor = page.locator('.pg-editor');
  const output = editor.locator('.pg-node-output');
  await expect(output.locator('.pg-result')).toHaveText('= 10');
  // The wire from the formula to the output, picked with the mouse.
  const wires = editor.locator('.pg-wire-hit');
  await expect(wires).toHaveCount(2);
  // The middle of its box is on the curve.
  await wires.nth(1).click({ force: true });
  await editor.getByRole('button', { name: 'Agregar un paso en el cable' }).click();
  // The quick box opens on the wire: the step's formula is written right there.
  const quick = editor.getByLabel('Nodo nuevo');
  await expect(quick).toBeFocused();
  await quick.fill('x+1');
  await quick.press('Enter');
  await expect(editor.locator('.pg-node-formula')).toHaveCount(2);
  await expect(output.locator('.pg-result')).toHaveText('= 11');
  await type(page, 'A1', '=MI.PROGRAMA(3)');
  await expect.poll(() => shown(page, 'A1')).toBe('11');
  expect(problems).toEqual([]);
});

test('cada punto de conexión queda sobre el borde de su nodo, donde llegan los cables', async ({ page }) => {
  await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  const editor = page.locator('.pg-editor');
  for (const kind of ['input', 'formula', 'output']) {
    const node = (await editor.locator(`.pg-node-${kind}`).boundingBox())!;
    for (const dot of await editor.locator(`.pg-node-${kind} .pg-dot`).all()) {
      const d = (await dot.boundingBox())!;
      const cx = d.x + d.width / 2;
      const edge = (await dot.getAttribute('data-pg-dir')) === 'out' ? node.x + node.width : node.x;
      expect(Math.abs(cx - edge), `${kind}`).toBeLessThan(3);
    }
  }
});

test('un nodo se crea escribiendo: doble clic en el lienzo o un cable soltado en el vacío', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  const editor = page.locator('.pg-editor');
  const output = editor.locator('.pg-node-output');
  await expect(output.locator('.pg-result')).toHaveText('= 10');

  // A wire dragged from the input chip and let go in the empty canvas: a function's name alone
  // is applied to what comes in (x).
  const xOut = editor.locator('.pg-node-input [data-pg-dir="out"]');
  const a = (await xOut.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 120, a.y + 200, { steps: 6 });
  await page.mouse.up();
  const quick = editor.getByLabel('Nodo nuevo');
  await expect(quick).toBeFocused();
  await quick.fill('raiz');
  await quick.press('Enter');
  await expect(editor.locator('.pg-node-formula')).toHaveCount(2);
  await expect(editor.locator('.pg-wire')).toHaveCount(3);

  // Double click on the canvas: a number is a Valor.
  const box = (await editor.locator('.pg-canvas').boundingBox())!;
  await page.mouse.dblclick(box.x + box.width - 150, box.y + box.height - 120);
  await expect(quick).toBeFocused();
  await quick.fill('5');
  await quick.press('Enter');
  await expect(editor.locator('.pg-node-value')).toHaveCount(1);
  await expect(editor.locator('.pg-node-value').getByLabel('Valor', { exact: true })).toHaveValue('5');

  // Esc closes it without making anything.
  await page.mouse.dblclick(box.x + 120, box.y + box.height - 40);
  await quick.press('Escape');
  await expect(quick).toHaveCount(0);
  await expect(editor.locator('.pg-node')).toHaveCount(5);
  expect(problems).toEqual([]);
});

test('el recorrido de valores complejos se dibuja: cada valor un punto y una flecha al siguiente', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Collatz con complejos');
  const editor = page.locator('.pg-editor');
  // With complex values the Gráfico opens by itself.
  const panel = editor.getByRole('complementary', { name: 'Gráfico del recorrido' });
  await expect(panel).toBeVisible();
  const plot = panel.getByRole('img', { name: /Recorrido de n: 8 valores en el plano complejo, de 7\+4i/ });
  await expect(plot).toBeVisible();
  await expect(panel.locator('.pg-plot-step')).toHaveCount(7);
  // Recorrer marks the round looked at; a click on a point goes to its round.
  await page.getByRole('button', { name: 'Vuelta siguiente' }).click();
  await expect(panel.locator('.pg-plot-now')).toHaveCount(1);
  const third = panel.locator('.pg-plot-point').nth(2);
  const b = (await third.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator('.pg-round')).toHaveText('vuelta 3 de 7');
  await expect(panel.locator('.pg-plot-read')).toContainText('6−2i');
  // It closes, and stays closed.
  await panel.getByRole('button', { name: 'Cerrar el gráfico' }).click();
  await expect(panel).toHaveCount(0);
  await editor.getByRole('button', { name: 'Gráfico' }).click();
  await expect(panel).toBeVisible();
  expect(problems).toEqual([]);
});

test('Collatz 3z+1: varios valores iniciales en el mismo plano, para comparar', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Collatz 3z+1');
  const panel = page.locator('.pg-editor').getByRole('complementary', { name: 'Gráfico del recorrido' });
  await expect(panel.getByRole('img', { name: /de 3\+4i a .*y 3 más para comparar/ })).toBeVisible();
  const legend = panel.getByRole('list', { name: 'Recorridos' }).locator('li');
  await expect(legend).toHaveCount(4);
  await expect(legend.first()).toContainText('valor de prueba');
  await expect(legend.nth(1)).toContainText('1+2i');
  await expect(legend.nth(1)).toContainText('condición cumplida');
  // One more, and one less.
  await panel.getByLabel('Otro valor inicial').fill('7');
  await panel.getByRole('button', { name: 'Agregar' }).click();
  await expect(legend).toHaveCount(5);
  await expect(legend.nth(4)).toContainText('16 pasos');
  await panel.getByRole('button', { name: 'Quitar 1+2i' }).click();
  await expect(legend).toHaveCount(4);
  await expect(panel.locator('.pg-plot-series')).toHaveCount(4);
  // Something that isn't a number is not added.
  await panel.getByLabel('Otro valor inicial').fill('hola');
  await panel.getByRole('button', { name: 'Agregar' }).click();
  await expect(panel.getByText(/Escribí números/)).toBeVisible();
  await expect(legend).toHaveCount(4);
  expect(problems).toEqual([]);
});

test('Collatz 3z+1: muchos valores de una vez, Recorrer cualquiera y el valor de prueba se cambia en el gráfico', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Collatz 3z+1');
  const panel = page.locator('.pg-editor').getByRole('complementary', { name: 'Gráfico del recorrido' });
  const legend = panel.getByRole('list', { name: 'Recorridos' }).locator('li');
  await expect(legend).toHaveCount(4);
  // Several at once: a list and a run of whole numbers, more than the old limit of 6.
  await panel.getByLabel('Otro valor inicial').fill('2+2i; 9+1i 1..8');
  await panel.getByRole('button', { name: 'Agregar' }).click();
  await expect(legend).toHaveCount(14);
  // Recorrer goes through a compared value: the canvas and the slider follow it.
  await panel.getByRole('button', { name: 'Recorrer 1+2i' }).click();
  const recorrer = page.getByRole('group', { name: 'Recorrer las vueltas' });
  await expect(recorrer).toContainText('desde 1+2i');
  await page.getByRole('button', { name: 'Vuelta siguiente' }).click();
  await expect(page.locator('.pg-round')).toContainText(/vuelta 1 de \d+/);
  await expect(legend.filter({ hasText: 'en Recorrer' })).toContainText('1+2i');
  // Back to the sample, and the sample changed from the chart.
  await page.getByRole('button', { name: 'Volver al valor de prueba' }).click();
  await expect(recorrer).not.toContainText('desde');
  await panel.getByRole('button', { name: 'Cambiar el valor de prueba' }).click();
  await panel.getByLabel('Valor de prueba').fill('5+6i');
  await panel.getByRole('button', { name: 'Usar' }).click();
  await expect(legend.first()).toContainText('5+6i');
  await expect(legend.first()).toContainText('valor de prueba');
  expect(problems).toEqual([]);
});

test('Gráfico del programa: elegir y ocultar recorridos, nombres al pasar y los datos en vivo en la hoja', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Collatz 3z+1');
  const panel = page.locator('.pg-editor').getByRole('complementary', { name: 'Gráfico del recorrido' });
  const series = panel.locator('.pg-plot-series');
  await expect(series).toHaveCount(4);
  // Choosing one in the legend fades the others and numbers its rounds; again, all of them.
  await panel.getByRole('button', { name: 'Resaltar 1+2i' }).click();
  await expect(panel.locator('.pg-plot-faded')).toHaveCount(3);
  await expect(panel.locator('.pg-plot-k').first()).toBeVisible();
  await panel.getByRole('button', { name: 'Resaltar 1+2i' }).click();
  await expect(panel.locator('.pg-plot-faded')).toHaveCount(0);
  // Hidden with its box.
  await panel.getByLabel('Mostrar 6+4i').uncheck();
  await expect(series).toHaveCount(3);
  await panel.getByLabel('Mostrar 6+4i').check();
  await expect(series).toHaveCount(4);
  // The mouse over a point names it.
  const box = (await panel.locator('.pg-plot-start').first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(panel.getByRole('tooltip')).toContainText('vuelta 0');

  // The data to the sheet, at the active cell: the starting values and a formula under each.
  await panel.getByRole('button', { name: 'Datos a la hoja' }).click();
  await expect.poll(() => shown(page, 'A1')).toBe('3+4i');
  await expect.poll(() => shown(page, 'B1')).toBe('1+2i');
  await expect.poll(() => shown(page, 'A2')).toBe('3+4i');
  await expect(panel.getByText(/en vivo en A1/)).toBeVisible();
  // One more starting value in the chart: one more column in the sheet.
  await panel.getByLabel('Otro valor inicial').fill('7');
  await panel.getByRole('button', { name: 'Agregar' }).click();
  await expect.poll(() => shown(page, 'E1')).toBe('7');
  await expect.poll(() => shown(page, 'E2')).toBe('7');
  await expect.poll(() => shown(page, 'E3')).toBe('22');
  // And the picture of the chart.
  await panel.getByRole('button', { name: 'Imagen a la hoja' }).click();
  await expect(page.locator('[data-image-id]')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('Ver en R4 dibuja el programa con el motor de esquemas; tocar un nodo vuelve a editarlo', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Collatz');
  const editor = page.locator('.pg-editor');
  await editor.getByRole('button', { name: 'Ver en R4' }).click();
  const scene = editor.locator('.pg-scene .esc.r4');
  await expect(scene).toBeVisible();
  // the Iterar frame, with its condition (the Alto) and the cards inside it
  await expect(scene.locator('.mrc')).toHaveCount(1);
  await expect(scene.locator('.mrc')).toContainText('condición cumplida');
  await expect(scene.locator('.tj[data-titulo="paso"]')).toBeVisible();
  await scene.locator('.tj[data-titulo="paso"] .tit').click();
  await expect(editor.locator('.pg-scene')).toHaveCount(0);
  await expect(editor.locator('.pg-node.pg-selected')).toContainText('paso');
  expect(problems).toEqual([]);
});

test('Editar en R4: el editor del motor cambia el programa del libro, con las fórmulas de la hoja', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  await type(page, 'A1', '=MI.PROGRAMA(3)');
  await expect.poll(() => shown(page, 'A1')).toBe('10');
  const editor = page.locator('.pg-editor');
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  const engine = editor.getByRole('group', { name: 'Editor en R4' });
  await expect(engine.locator('.tj')).toHaveCount(1);

  // a node written with a function of the sheet, joined by name
  await engine.getByRole('button', { name: /Agregar un nodo/ }).click();
  await page.keyboard.type('par = SI(ES.PAR(x); 1; 0)');
  await page.keyboard.press('Enter');
  await expect(engine.locator('.tj')).toHaveCount(2);
  await expect(engine.locator('.edt-problemas')).toBeEmpty();
  // its trial value, in the engine's own menu
  const input = engine.locator('.dato[data-out="entrada:x"]');
  await input.click({ button: 'right' });
  const trial = page.locator('.mnu').getByLabel('Valor de prueba');
  await expect(trial).toHaveValue('3');
  await trial.fill('4');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(engine.locator('.tj').first()).toContainText('17');
  // Ctrl+Z undoes one change, and only here
  await engine.locator('.edt').focus();
  await page.keyboard.press('Control+z');
  await expect(engine.locator('.tj').first()).toContainText('10');
  await expect(engine.locator('.tj')).toHaveCount(2);

  // a template: the function of the sheet is now that one, with its history, rounds and reason
  await engine.getByRole('button', { name: /Plantillas/ }).click();
  await page.getByRole('button', { name: 'Collatz', exact: true }).last().click();
  await expect(engine.locator('.mrc')).toContainText('condición cumplida');
  await expect(editor.locator('.pg-engine-note')).toHaveCount(0);
  await expect(engine.locator('.esc')).toContainText('𝑝𝑎𝑠𝑜𝑠'); // (the engine writes names in math letters)
  await type(page, 'A1', '=MI.PROGRAMA(27;"pasos")');
  await expect.poll(() => shown(page, 'A1')).toBe('111');

  // back to the canvas, with the same program
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  await expect(editor.locator('.pg-frame')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('Editar en R4: un marco adentro de otro, con el menú del motor', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Pasos de Collatz de una lista');
  await type(page, 'A1', '=COLLATZ.PASOS({3;7})');
  await expect.poll(() => shown(page, 'A2')).toBe('16');
  const editor = page.locator('.pg-editor');
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  const engine = editor.getByRole('group', { name: 'Editor en R4' });
  await expect(engine.locator('.mrc')).toHaveCount(2);
  await expect(engine.locator('.edt-problemas')).toBeEmpty();

  // the inner frame's condition, in its menu: with the round, and without a relation
  await engine.locator('.mrc').last().locator('.mrc-tit').click({ button: 'right' });
  const until = page.locator('.mnu').getByLabel('Hasta que');
  await expect(until).toHaveValue('n=1');
  await until.fill('O(n=1; k>=10)');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect.poll(() => shown(page, 'A2')).toBe('10');
  expect(problems).toEqual([]);
});

test('Editar en R4 dice por qué un programa no se puede abrir ahí', async ({ page }) => {
  await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  const editor = page.locator('.pg-editor');
  // two formulas, each reading the other: a loop of wires outside a frame
  await editor.getByRole('button', { name: '+ Fórmula' }).click();
  const [one, two] = [editor.locator('.pg-node-formula').first(), editor.locator('.pg-node-formula').nth(1)];
  await expect(two).toBeVisible();
  await drawWire(page, one.locator('[data-pg-dir="out"]'), two.locator('[data-pg-dir="in"]').first());
  await drawWire(page, two.locator('[data-pg-dir="out"]'), one.locator('[data-pg-dir="in"]').first());
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  await expect(page.locator('.pg-engine-no')).toContainText('una vuelta de cables fuera de un marco');
});

test('Editar en R4: un marco recién agregado se abre con lo que le falta marcado', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'En blanco');
  const editor = page.locator('.pg-editor');
  await editor.getByRole('button', { name: /Iterar/ }).first().click();
  await expect(editor.locator('.pg-frame')).toHaveCount(1);
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  const engine = editor.getByRole('group', { name: 'Editor en R4' });
  await expect(engine.locator('.mrc')).toHaveCount(1);
  await expect(engine.locator('.mrc')).toContainText('?');
  // (its state x starts in the input x: what it lacks is the next value)
  await expect(engine.locator('.edt-problemas')).toContainText('al estado «x» le falta el valor de la vuelta siguiente');
  // still half made, it is changed there and goes back to the canvas
  await engine.locator('.mrc-tit').click({ button: 'right' });
  await page.locator('.mnu').getByLabel('Título').fill('A medio hacer');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(engine.locator('.mrc')).toContainText('A medio hacer');
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  await expect(editor.locator('.pg-frame').getByText('A medio hacer').or(editor.locator('.pg-frame input[value="A medio hacer"]'))).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('Editar en R4: «Fracciones exactas» en el menú del marco', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Raíz cuadrada de Herón');
  const editor = page.locator('.pg-editor');
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  const engine = editor.getByRole('group', { name: 'Editor en R4' });
  const exact = async () => {
    await engine.locator('.mrc-tit').click({ button: 'right' });
    return page.locator('.mnu').getByLabel('Fracciones exactas');
  };
  await (await exact()).check();
  await page.keyboard.press('Escape');
  await expect(engine.locator('.mrc')).toContainText('/');
  await expect(await exact()).toBeChecked();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await expect(await exact()).not.toBeChecked();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+y');
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  await expect(editor.getByLabel('Fracciones exactas')).toBeChecked();
  expect(problems).toEqual([]);
});

test('elegir una vuelta en el gráfico del recorrido mueve «Recorrer», en las dos vistas', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Collatz');
  const editor = page.locator('.pg-editor'), at = editor.locator('.pg-round').last();
  for (const view of ['Ver en R4', 'Editar en R4']) {
    await editor.getByRole('button', { name: view }).click();
    const where = editor.locator('.pg-canvas-r4');
    if (!(await where.locator('.grf-marco').count())) {
      await (await roundsMenu(page, where)).check();
      await page.keyboard.press('Escape');
    }
    const sensor = where.locator('.grf-marco .grf-sensor');
    await sensor.scrollIntoViewIfNeeded();
    const b = (await sensor.boundingBox())!;
    await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);
    await expect(at).toHaveText(/^vuelta \d+ de 16$/);
    // the frame says the same round as Recorrer
    const k = Number((await at.innerText()).split(' ')[1]) - 1;
    await expect(where.locator('.mrc')).toContainText(new RegExp(`vuelta ${k + 1} de 1[67]`));
    // (with the frame focused, the arrows go from one round to another)
    await where.locator('.mrc').focus();
    await page.keyboard.press('ArrowRight');
    await expect(at).toHaveText(`vuelta ${k + 2} de 16`);
    await editor.getByRole('button', { name: 'Ver el final' }).click();
  }
  expect(problems).toEqual([]);
});

/** The frame's menu, with the chart of its rounds. */
const roundsMenu = async (page: Page, where: Locator) => {
  await where.locator('.mrc-tit').first().click({ button: 'right' });
  return page.locator('.mnu').getByLabel('Gráfico del recorrido', { exact: true });
};

test('el gráfico del recorrido se guarda con el programa, en Ver en R4 y en Editar en R4', async ({ page }) => {
  const problems = await openApp(page);
  await newBook(page);
  await rail(page, 'Programas');
  await template(page, 'Collatz');
  const editor = page.locator('.pg-editor');
  await editor.getByRole('button', { name: 'Ver en R4' }).click();
  const scene = editor.locator('.pg-scene'), chart = scene.locator('.grf-marco');
  await expect(scene.locator('.mrc')).toHaveCount(1);
  await expect(chart).toHaveCount(0);
  await scene.locator('.esc').evaluate((e) => ((e as HTMLElement).dataset.mark = 'same'));

  await (await roundsMenu(page, scene)).check();
  await page.keyboard.press('Escape');
  await expect(chart).toHaveCount(1);
  // Taken away, and back with Ctrl+Z: always the same scene, not drawn again.
  await (await roundsMenu(page, scene)).uncheck();
  await page.keyboard.press('Escape');
  await expect(chart).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(chart).toHaveCount(1);
  await page.keyboard.press('Control+y');
  await expect(chart).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(chart).toHaveCount(1);
  await expect(scene.locator('.esc[data-mark="same"]')).toHaveCount(1);

  // Moved by hand it stays there, from its frame; undone, it goes back beside it.
  const gap = () => scene.evaluate((s) => {
    const left = (q: string) => s.querySelector(q)!.getBoundingClientRect().left;
    return Math.round(left('.grf-marco') - left('.mrc'));
  });
  const before = await gap();
  await chart.scrollIntoViewIfNeeded();
  const head = (await chart.locator('.grf-cab, .grf-tit').first().boundingBox())!;
  await page.mouse.move(head.x + 30, head.y + head.height / 2);
  await page.mouse.down();
  await page.mouse.move(head.x + 60, head.y + head.height / 2 + 60, { steps: 5 });
  await page.mouse.up();
  await expect.poll(gap).toBeGreaterThan(before + 15);
  // (it goes with the pointer: 30 px)
  expect(await gap()).toBeLessThan(before + 45);
  const moved = await gap();
  /** (the engine rounds a little differently when it draws again) */
  const off = async () => Math.abs((await gap()) - moved);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => Math.abs((await gap()) - before)).toBeLessThan(6);
  await page.keyboard.press('Control+y');
  await expect.poll(off).toBeLessThan(6);
  await expect(scene.locator('.esc[data-mark="same"]')).toHaveCount(1);

  // The page opened again: it is there, in the same place, in both views.
  await page.waitForTimeout(800);
  await page.reload();
  // (a book with programs opens their tab by itself: pressed at that moment, it would close)
  await expect(async () => {
    if (!(await editor.isVisible())) await rail(page, 'Programas');
    await expect(editor).toBeVisible({ timeout: 1000 });
  }).toPass();
  if (!(await scene.count())) await editor.getByRole('button', { name: 'Ver en R4' }).click();
  await expect(chart).toHaveCount(1);
  await expect.poll(off).toBeLessThan(6);
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  const engine = editor.getByRole('group', { name: 'Editor en R4' });
  await expect(engine.locator('.grf-marco')).toHaveCount(1);

  // A node changed there doesn't lose it; taken away there, it goes from both.
  await engine.getByRole('button', { name: /Agregar un nodo/ }).click();
  await page.keyboard.type('doble = 2*n0');
  await page.keyboard.press('Enter');
  await expect(engine.locator('.grf-marco')).toHaveCount(1);
  await editor.getByRole('button', { name: 'Ver en R4' }).click();
  await expect(chart).toHaveCount(1);
  await expect.poll(off).toBeLessThan(6);
  await editor.getByRole('button', { name: 'Editar en R4' }).click();
  await (await roundsMenu(page, engine)).uncheck();
  await page.keyboard.press('Escape');
  await expect(engine.locator('.grf-marco')).toHaveCount(0);
  // (with the editor's own undo)
  await page.keyboard.press('Control+z');
  await expect(engine.locator('.grf-marco')).toHaveCount(1);
  await page.keyboard.press('Control+y');
  await expect(engine.locator('.grf-marco')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Ver en R4' }).click();
  await expect(scene.locator('.mrc')).toHaveCount(1);
  await expect(chart).toHaveCount(0);
  expect(problems).toEqual([]);
});
