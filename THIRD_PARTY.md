# Componentes de terceros

Cells usa estas bibliotecas de código abierto. Sus licencias permiten usarlas
en un producto propio y cerrado, siempre que se conserven sus avisos de copyright.

| Biblioteca | Para qué | Licencia |
|---|---|---|
| [React](https://github.com/facebook/react) | Interfaz | MIT |
| [fast-formula-parser](https://github.com/LesterLyu/fast-formula-parser) | Motor de fórmulas | MIT |
| [Yjs](https://github.com/yjs/yjs) | Edición colaborativa en vivo | MIT |
| [supabase-js](https://github.com/supabase/supabase-js) | Nube, login y tiempo real | MIT |
| [ExcelJS](https://github.com/exceljs/exceljs) | Abrir y guardar archivos .xlsx | MIT |
| [JSZip](https://github.com/Stuk/jszip) | Leer el contenido de los .xlsx | MIT (licencia doble MIT/GPL; se usa bajo MIT) |
| [SSF](https://github.com/SheetJS/ssf) | Formatos de número de Excel | Apache 2.0 |
| [IBM Plex](https://github.com/IBM/plex) | Tipografía | SIL Open Font License 1.1 |
| [wigglystuff](https://github.com/koaning/wigglystuff) (FormulaDAG) | El orden de las filas del esquema de ecuaciones (`src/equations/layout.ts`, adaptado de su código; aviso completo abajo y en `src/equations/LICENSE-wigglystuff`). El esquema en pantalla lo dibuja `motor-esquemas`, código propio. | MIT |
| [STIX Two Math](https://github.com/stipub/stixfonts), [Libertinus Math](https://github.com/alerque/libertinus), [Noto Sans Math](https://github.com/notofonts/math), IBM Plex Math (paquetes `@fontsource/*`) | Letras de las ecuaciones del esquema (`src/vendor/motor-esquemas`: `motor-esquemas`, código propio con licencia MIT, copiado del main del repositorio `Mathster-a11y/motor-esquemas`, commit `1f2902e`) | SIL Open Font License 1.1 |
| [KaTeX](https://github.com/KaTeX/KaTeX) | Dibujar las ecuaciones | MIT |

## Aviso de licencia de wigglystuff (FormulaDAG)

Cells usó FormulaDAG para dibujar el esquema de ecuaciones hasta la versión 4.26. Desde la 4.27
el esquema lo dibuja `motor-esquemas` (código propio, copiado en `src/vendor/motor-esquemas`),
pero el orden de las filas del esquema (`src/equations/layout.ts`) sigue adaptado de su código,
así que su aviso se conserva:

```
MIT License

Copyright (c) 2022 Vincent D. Warmerdam

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
