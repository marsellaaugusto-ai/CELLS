# CLAUDE.md — reglas para trabajar en Cells

Cells es una hoja de cálculo en el navegador hecha con React 18, TypeScript y Vite. La explicación completa de la arquitectura está en **[docs/arquitectura.md](docs/arquitectura.md)**: leela antes de un cambio grande.

## Comandos

```bash
npm run dev               # servidor de desarrollo
npm run typecheck         # tsc -b (tiene que quedar limpio)
npm test                  # vitest (*.test.ts junto al código)
npm run e2e -- --trace off                 # Playwright, puerto 5199
npx playwright test e2e/x.spec.ts --project escritorio --trace off
npm run build:artifact    # un solo HTML: dist-artifact/cells.html (para claude.ai)
```

## Reglas que no se ven en el código y rompen cosas

1. **El libro no se modifica nunca.** Todo cambio es un `Edit` (`src/state/workbook.ts`) aplicado con `applyEdit`, que es puro, a través de `book.edit()`.
2. **Un campo nuevo en `Workbook` va en `BOOK_SETTINGS`; uno nuevo en `Sheet` va en `SHEET_SETTINGS`.** Las dos listas están en `src/collab/book.ts`. Si falta, el campo se pierde sin dar error.
3. **Una función nueva de la hoja necesita cuatro lugares:**
   - su implementación, en `src/engine/*`;
   - su registro con el nombre en inglés, en `EXTRA_FUNCTIONS`;
   - su nombre en español, en `SPANISH_FUNCTIONS` (`translate.ts`);
   - su ayuda, en `FUNCTION_GROUPS` (`functionCatalog.ts`).

   Si recibe una expresión como texto que nombra celdas, también hay que sumarla a `depsOf` (`evaluate.ts`).
4. **La app usa CSS `zoom`.** Una medida de pantalla se convierte con `css(px)` (`src/uiScale.ts`) antes de usarla como tamaño o posición.
5. **Nada de `alert` ni `confirm`:** no andan en la página publicada. Usá `notify()` y `ask()` (`components/Notices.tsx`).
6. **Un campo que se guarda al perder el foco usa `afterRelease()`.** Así no se pierde el clic del botón que se apretó.
7. **Después de un menú o un botón, el teclado vuelve a la hoja.** Para eso están `useRestoreFocus` y el `preventDefault` en el `mousedown` de la barra de herramientas.
8. **Nunca pedir ni guardar la clave `service_role` de Supabase.** Tampoco se suben archivos privados de la persona usuaria (`*.local.test.ts` está en `.gitignore`).

## Convenciones

- **Textos visibles:** en español rioplatense con voseo («Elegí una celda…»), claros para un estudiante.
- **Comentarios del código:** en inglés, diciendo qué hace y por qué.
- **Módulos chicos y puros:** en `model/`, `engine/` o el dominio que corresponda, con su prueba al lado. Los componentes solo dibujan y conectan. `App.tsx` solo une piezas; la lógica nueva va afuera.
- **Estilo:** respetar el de cada archivo. No correr Prettier sobre todo el repo.
- **Pruebas e2e:**
  - buscar por rol y nombre accesible o por `data-key`;
  - si cambia un texto visible, actualizar las pruebas que lo buscan;
  - no saltear ni desactivar pruebas;
  - borrar los `e2e/*.local.test.ts` antes de una corrida completa, porque Playwright también los corre.
- **Versión:** sube solo con cambios importantes. Hay que tocar tres cosas: `package.json`, las líneas 3 y 9 de `package-lock.json`, y una entrada al principio de `CHANGES` en `src/version.ts`.
- **Commits:** se suben solo con typecheck, unitarias y e2e en verde.
- **Derechos de autor:** imitar la funcionalidad de Excel o Sheets, no sus íconos ni sus textos.
