# print/

Imprimir y PDF (Ctrl+P, Archivo).

- `setup.ts` — the page setup in Excel's own shape (`layout.pageSetup`, `layout.headerFooter`), with defaults and patches.
- `pages.ts` — cutting the used block (or the print area) into pages: whole columns and rows, repeated titles, fixed scale or "fit to N pages".
- `headerFooter.ts` — Excel's `&L &C &R &P &N &A &F &D` codes.
- `render.ts` — the pages as HTML on white paper, shared by the preview and the printer.

The screen is `components/print/PrintDialog.tsx`; `sendToPrinter.ts` prints the pages from the page itself (the browser's "Guardar como PDF" makes the PDF).
