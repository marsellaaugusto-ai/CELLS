# Cells — arquitectura y guía para seguir desarrollando

Versión de la app al escribir este informe: **4.26** (diciembre de 2026).

Este documento es para quien vaya a tocar el código, sea una persona o un asistente de IA (LLM):

- cómo está armada la app;
- por dónde pasan los datos;
- qué reglas no escritas hay que respetar para no romper algo que no se ve a simple vista.

Las reglas cortas para trabajar en el repo están en [`CLAUDE.md`](../CLAUDE.md). Este informe es la versión larga.

---

## 1. Qué es Cells, en una frase técnica

Una hoja de cálculo que corre entera en el navegador.

- **Pila:** React 18, TypeScript y Vite.
- **Motor de fórmulas:** [`fast-formula-parser`](https://www.npmjs.com/package/fast-formula-parser) con unas 450 funciones agregadas y nombres en español.
- **Libro compartible:** el libro es un documento [Yjs](https://yjs.dev). Eso da colaboración en vivo y un deshacer separado para cada persona.
- **Sin servidor propio:** se guarda en el navegador (IndexedDB), en Supabase o en la base de datos de la página publicada en claude.ai.
- **Excel:** abre y guarda .xlsx con ExcelJS.

Encima de la hoja hay varias herramientas:

- notación matemática (KaTeX);
- esquema de ecuaciones;
- lienzos de funciones;
- vistas 3D (three.js);
- programas con nodos;
- estadística, Solver, escenarios y Monte Carlo;
- cálculo exacto con fracciones (BigInt);
- unidades, impresión y más.

### Tamaño aproximado

- **Código:** unos 370 archivos `.ts`/`.tsx`, con unas 53 000 líneas sin contar las pruebas.
- **Estilos:** unas 2 300 líneas de CSS.
- **Pruebas unitarias:** 116 archivos (vitest), con unas 700 pruebas.
- **Pruebas de punta a punta:** 49 archivos (Playwright), con unas 123 pruebas.

| Carpeta | Líneas | Qué tiene |
|---|---:|---|
| `src/components` | ~18 800 | Toda la interfaz |
| `src/engine` | ~8 200 | Motor de fórmulas y funciones |
| `src/model` | ~3 300 | Tipos del libro y operaciones puras |
| `src/canvas` | ~3 200 | Matemática de los lienzos de funciones |
| `src/programs` | ~2 700 | Programas con nodos |
| `src/examples` | ~2 450 | Libros de ejemplo de la Guía |
| `src/equations` | ~2 100 | Esquema de ecuaciones y revisión |
| resto | ~12 000 | Excel, notación, Solver, estadística, unidades, cotizaciones, etc. |

---

## 2. Mapa del repositorio

```
cells/
├─ src/
│  ├─ main.tsx              Punto de entrada: monta <App/>, carga styles.css y polish.css, registra el service worker
│  ├─ App.tsx              Orquestador (~2 000 líneas): libro, cálculo, selección, paneles, guardado
│  ├─ styles.css           Estilos base y temas (oscuro por defecto, claro con :root[data-theme='light'])
│  ├─ polish.css           Retoques de la v4.25 en adelante (se carga después de styles.css)
│  ├─ uiScale.ts           Tamaño de toda la app (CSS zoom) y conversión de píxeles: css(px)
│  ├─ version.ts           Lista de versiones (CHANGES); la primera es la que corre
│  │
│  ├─ model/               Tipos del libro (types.ts) y operaciones puras sobre hojas
│  ├─ state/               Las ediciones: Edit + applyEdit(wb, edit) → libro nuevo
│  ├─ collab/              Libro en Yjs, deshacer por persona, transportes, presencia
│  ├─ storage/             Dónde se guarda: IndexedDB, Supabase o la base de la página de claude.ai
│  ├─ engine/              Cálculo: evaluateWorkbook, traducción al español, funciones, iteración, matrices
│  ├─ exact/               Racionales BigInt y expresiones exactas (EXACTO, MINVERSA.EXACTA…)
│  ├─ io/                  Excel (.xlsx) de ida y vuelta: imágenes, filtros, minigráficos
│  ├─ notation/            La fórmula escrita como matemática (niveles, índices, patrones)
│  ├─ equations/           Esquema de ecuaciones (DAG), nombres de variables, revisión de defectos, PDF
│  ├─ canvas/              Matemática de los lienzos: expresiones, plano, cónicas, cálculo, álgebra lineal
│  ├─ view3d/              Especificaciones de las vistas 3D (el dibujo está en components/view3d)
│  ├─ programs/            Programas con nodos: modelo, análisis, ejecución, plantillas, recorrido
│  ├─ stats/ solver/ whatif/ pivot/ review/ units/ constant/   Herramientas de análisis
│  ├─ quotes/ links/       COTIZACION (datos de internet) y ENLACE (otros libros)
│  ├─ print/ templates/ examples/   Impresión, plantillas y ejemplos de la Guía
│  └─ vendor/motor-esquemas/ Motor propio del esquema (copia; se edita en su repositorio)
├─ e2e/                    Pruebas en el navegador (Playwright) y helpers.ts
├─ test/fixtures/          Archivos de prueba (.xlsx)
├─ public/                 Ícono, manifiesto PWA y service worker (sw.js)
├─ scripts/build-artifact.mjs   Arma un solo HTML para publicar en claude.ai
├─ supabase/schema.sql     Tabla y permisos si se usa Supabase
├─ docs/                   Informes y prototipos
└─ .github/workflows/      ci.yml (typecheck, unitarias, build y e2e) y pages.yml (GitHub Pages)
```

Varias carpetas tienen su propio README con más detalle:

- `src/programs/README.md`
- `src/examples/README.md`
- `src/notation/README.md`
- `src/pivot/README.md`
- `src/print/README.md`
- `src/review/README.md`
- `src/solver/README.md`
- `src/templates/README.md`

---

## 3. El flujo de datos

```mermaid
flowchart LR
  UI["Interfaz (components/)"] -- "Edit {type:…}" --> EDIT["App.edit()\n(grupos protegidos, modo alumno)"]
  EDIT --> BOOK["Book (collab/book.ts)\ndocumento Yjs"]
  BOOK -- "applyEdit(wb, e)\n(state/workbook.ts)" --> BOOK
  BOOK -- "snapshot: Workbook\n(useSyncExternalStore)" --> APP["App.tsx"]
  APP -- "withOverrides(deslizadores)" --> EVAL["evaluateWorkbook()\n(engine/evaluate.ts)"]
  EVAL -- "Evaluation {values, spills, iteration…}" --> UI
  BOOK <-- "updates Yjs" --> TR["Transporte\n(pestañas / Supabase / sala claude.ai)"]
  BOOK -- "guardado diferido" --> ST["Store\n(local / cloud / shared)"]
```

### 3.1 El libro: `Workbook` (`src/model/types.ts`)

- **Libro (`Workbook`):** tiene `id`, `name`, `sheets[]`, nombres definidos (`names`) y diccionario de variables (`vars`). También guarda la configuración de cálculo iterativo (`calc`), las cotizaciones (`quotes`), los enlaces (`links`), `whatif`, `solver` y `programs`.
- **Hoja (`Sheet`):** las celdas están en `cells: Record<"B3", Cell>`; una clave que falta es una celda vacía. Además tiene `rows`, `cols`, `layout` y `exercise`.
  - `layout` guarda anchos y altos, combinaciones, filas fijas, gráficos, lienzos, vistas 3D, imágenes, minigráficos, filtros, grupos protegidos y formato condicional.
- **Celda (`Cell`):** `raw` es **lo que la persona escribió**: un valor, o una fórmula que empieza con `=`. Un `'` al principio fuerza texto. Además puede tener:
  - `fmt`: el formato;
  - `note` y `link`;
  - `cached`: el último valor que calculó Excel, para las fórmulas que Cells no sabe calcular;
  - `validation`, `rich` y `slider`.
- **Lo que no se guarda:** los valores calculados. Se recalculan siempre a partir de `raw`.
- **Tamaño de hoja:** cada hoja nueva tiene 1000 filas × 200 columnas, y puede crecer hasta el tope de Excel (1 048 576 × 16 384).

### 3.2 Las ediciones: `Edit` y `applyEdit` (`src/state/workbook.ts`)

**Todo cambio al libro es un `Edit`**, una unión discriminada por `type`:

- `setCell`, `format`, `paste`, `clear`, `layout`;
- `canvas`, `view3d`, `image`, `program`;
- `structure` (insertar o borrar filas y columnas), `moveBlock`;
- y otros más.

`applyEdit(wb, edit)` es **pura**: devuelve un libro nuevo y nunca modifica el anterior. Algunas ediciones (`canvas`, `view3d`, `image`, `program`) llevan una función `update(actual) → nuevo | null`. Así, dos cambios seguidos no se pisan; por ejemplo, un campo que se guarda justo cuando se aprieta un botón.

En `App.tsx`, `edit(e)` primero revisa dos cosas:

- `blockedBy`: si hay un grupo protegido;
- `studentBlocks`: si es el modo ejercicio para alumnos.

Recién después llama a `book.edit(e)`.

### 3.3 El documento compartido: `Book` (`src/collab/book.ts`)

- **Estructura del documento:**
  - `meta` es un `Y.Map` con los ajustes del libro;
  - `sheets` es un `Y.Array` de `Y.Map`;
  - las celdas de cada hoja van en un `Y.Map<A1, Cell>`, y cada celda se reemplaza entera.
- **Cómo se aplica una edición:** `book.edit(e)` aplica `applyEdit` sobre la foto actual y escribe en el documento solo lo que cambió.
- **Cómo lo lee React:** con `useSyncExternalStore(book.subscribe, () => book.snapshot)`.
- **Deshacer:** usa un `Y.UndoManager` por persona, y cada persona deshace solo lo suyo. Cada `pointerdown`, `pointerup` o `keydown` empieza un paso nuevo (`book.newStep()`).
- **Orígenes de un cambio:** `REMOTE` es un cambio de otra persona, que no se reenvía ni se deshace. `BACKGROUND` es un cambio que hace la app sola (por ejemplo, traer cotizaciones): se guarda pero no se deshace.

> ⚠️ **Regla crítica.** Si agregás un campo opcional nuevo a `Workbook`, hay que sumarlo a `BOOK_SETTINGS`. Si es un campo nuevo de `Sheet` (salvo `cells`), va en `SHEET_SETTINGS`. Las dos listas están en `collab/book.ts`. Si falta, el campo se pierde al editar, guardar o compartir, y no aparece ningún error.

### 3.4 El cálculo: `evaluateWorkbook` (`src/engine/evaluate.ts`)

Cada cambio recalcula todo el libro, dentro de un `useMemo` de `App.tsx`. Los pasos son:

1. **Traducción** (`translate.ts`): los nombres en español pasan a inglés (`SUMA` → `SUM`), `;` pasa a `,` y la coma decimal pasa a punto.
2. **Dependencias:** el motor no puede correr una fórmula desde adentro de otra. Por eso `DepParser` encuentra primero las referencias de cada fórmula, y las celdas se calculan en orden de dependencia.
   - Las funciones que reciben una expresión como texto (`DERIVAR("A1·x²"; …)`) se agregan a mano en `depsOf` con una expresión regular.
3. **Ciclos** (`iterate.ts`): las fórmulas que dependen de sí mismas se compilan y se iteran con Gauss–Seidel o SOR, igual que el cálculo iterativo de Excel. La iteración arranca desde el cálculo anterior (`previous`).
4. **Desborde** (`spill.ts`): una fórmula que devuelve una matriz la escribe en las celdas de al lado. Como dónde desborda solo se sabe después de calcular, `evaluateWorkbook` hace hasta 3 pasadas hasta que los desbordes no cambian.
5. **Resultado:** devuelve `Evaluation`, con:
   - `values` (por hoja y por celda);
   - `approx` (las fórmulas que usaron el valor de Excel);
   - `iteration`, `spills`;
   - `quotes` y `links` pedidos;
   - `notes`, las explicaciones de errores que aparecen como esquina ámbar.

Hay tres detalles más:

- **Deslizadores:** mientras se mueven, sus valores se ponen encima del libro solo para el cálculo (`withOverrides`). Se guardan en el libro recién al soltar.
- **Programas:** los programas del libro se registran como funciones de la hoja (`programs/functions.ts`).
- **Celda vacía:** Excel lee una celda vacía como 0 donde espera un número. `evaluate.ts` agrega esa regla al motor una sola vez.

### 3.5 Las funciones

Para agregar una función nueva:

1. **Implementarla** en el archivo que corresponda dentro de `src/engine/`, por ejemplo `statFunctions.ts`, `financial.ts` o `calcFunctions.ts`.
   - Los argumentos llegan envueltos por el parser como `{ value, isArray, isRangeRef, isCellRef }`; para leerlos están los helpers de `args.ts` y `fnArgs.ts`.
   - Para devolver un error, lanzá `FormulaError` (`#VALUE!`, `#NUM!`…). Si querés explicar el porqué, usá `calcNote` de `calcContext.ts`.
2. **Registrarla** con su nombre en inglés, en el diccionario del módulo. Esos diccionarios se juntan en `EXTRA_FUNCTIONS` (`engine/functions.ts`).
3. **Agregar su nombre en español** en `SPANISH_FUNCTIONS` (`translate.ts`).
4. **Ofrecerla** en `FUNCTION_GROUPS` (`functionCatalog.ts`), con su ayuda en español. Eso la hace aparecer en el panel Fórmulas, en Insertar función y en el autocompletado.
5. **Si recibe una expresión como texto** que nombra celdas, sumarla a la expresión regular de `depsOf` (`evaluate.ts`).
6. **Probarla** con un `*.test.ts` al lado. Hay comparaciones contra Excel en `excelCompare.test.ts`.

---

## 4. La interfaz

### 4.1 `App.tsx`: el orquestador

Contiene:

- el estado global: libro, hoja activa, selección, modo del riel, tema, preferencias de Vista y paneles;
- el cálculo y el guardado;
- la colaboración;
- la composición de toda la pantalla.

Es grande a propósito, porque une todo, pero la lógica de cada cosa vive en otro lado: `components/`, hooks como `use*.ts`, y `model/`. **Al agregar algo, sacalo a un módulo propio y dejá en `App.tsx` solo la conexión.**

### 4.2 Distribución de la pantalla

```
┌ AppHeader: logo · nombre del libro · Exacto · tamaño de la app · fecha y hora ──────────┐
│ Riel │ Panel izquierdo (modo) │ Toolbar · barra de fórmula · Notación  │ Panel der. │ Riel │
│ izq. │ components/Panels.tsx  │ Grid (cuadrícula virtualizada)         │ (dock)     │ der. │
│      │ (MODES en ui.tsx)      │ Esquema / Programa (displays/)         │ 2D·Lienzos │      │
│      │                        │ pestañas de hojas · barra de estado    │ 3D·Program.│      │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Modos del riel** (`MODES` en `components/ui.tsx`): Guía, Celda, Archivo, Fórmulas, Datos, Ecuación, Explorar, Formato, Gráficos y Compartir.
  - Vista se abre con el engranaje del pie del riel.
  - Programas está en el riel derecho.
  - Cada modo tiene sus colores (`color`, `strong`, `tint`, más las variantes claras). `App.tsx` los pasa como variables CSS `--mode`, `--mode-strong` y `--mode-tint`.
- **Paneles:** el objeto `PANELS` de `App.tsx` dice qué componente muestra cada modo. Las secciones de un panel son `Card` (`ui.tsx`) y se pliegan con `fold.tsx`.
- **Cuadrícula** (`Grid.tsx`): dibuja solo las filas visibles (`gridWindow.ts`). Cada celda es un `div.cell` con `role=gridcell` y `data-key="B3"`, que es lo que usan las pruebas.
  - La selección (`Selection`) tiene un ancla y un foco, y puede tener varios bloques.
- **Esquema y Programa** (`components/displays/`): pueden ir abajo o a la derecha de la hoja, plegados, fijados o en una ventana aparte (`PopoutWindow.tsx`).
  - La ventana aparte es otro `document`: los manejadores reciben el `doc` como parámetro.
  - En una tablet o un celular el navegador abriría una pestaña y pausaría la de la app, que es la que hace andar el panel: ahí el panel va a pantalla completa en la misma página (`windowApart.ts`).
- **Panel derecho** (`components/dock/`): tiene las pestañas 2D, Lienzos, 3D y Programas. `useDockAutoOpen.ts` decide cuándo se abre solo.
- **Lienzos flotantes** (`components/canvas/FloatingCanvas.tsx`): `freeSpot` y `bestSpot` buscan un lugar libre de la hoja para que no tapen los datos.

### 4.3 Tamaño de la app y píxeles (`src/uiScale.ts`)

Toda la app se dibuja con **CSS `zoom`** (`--ui-scale`; Automático es 80 %). Las medidas del puntero y de `getBoundingClientRect` están en píxeles de pantalla.

> ⚠️ Toda medida de pantalla que se vaya a usar como ancho, alto o posición dentro de la app se convierte primero con `css(px)`.

Los menús y globos que se dibujan sobre todo (portales en `<body>`) quedan fuera del zoom. El menú contextual usa `zoom: var(--ui-scale)` para que tenga el mismo tamaño.

### 4.4 Interacción: errores que ya se corrigieron y que no hay que reintroducir

- **El clic que se pierde**
  - **Qué pasaba:** cuando un campo se guarda al perder el foco, la página se vuelve a dibujar entre que se aprieta y se suelta el botón. El botón se mueve y el clic se pierde.
  - **Cómo se evita:** se usa `afterRelease()` (`components/afterRelease.ts`) para guardar al soltar.
- **El foco vuelve a la hoja**
  - La barra de herramientas hace `preventDefault` en `mousedown` sobre sus botones.
  - Los menús y la paleta Ctrl+K usan `useRestoreFocus`, que devuelve el foco en una *microtarea*: una tecla apretada justo después de Esc ya tiene que encontrar la hoja.
- **Diálogos del navegador:** `alert`, `confirm` y `prompt` no funcionan en la página publicada. Se usan `notify()` y `ask()` de `components/Notices.tsx`.
- **StrictMode:** en desarrollo los efectos se montan dos veces. El código de limpieza debe tolerarlo; un ejemplo es `useRestoreFocus`, que revisa `isConnected`.
- **Globos de ayuda** (`components/hoverTips.ts`): aparecen sobre cualquier elemento con `title`, `aria-label` o `data-tip`, a los 3 s. Las insignias usan `data-tip-delay` (2 s).
- **Atajos:** imitan los de Excel. Están documentados en `ShortcutsCard.tsx` y en la Guía. Si cambiás uno, actualizá los dos.

### 4.5 Estilos

- **Hojas de estilo:** son dos CSS globales, `styles.css` y `polish.css`. No se usan CSS modules ni Tailwind.
- **Tema:** los colores son variables de `:root` (`--bg`, `--card`, `--text`, `--muted`…). El tema claro es `:root[data-theme='light']`.
- **Densidad:** está en `:root[data-density]`, con los valores `comoda`, `compacta` y `densa`.
- **Letras:** `--sans` es IBM Plex Sans y `--mono` es IBM Plex Mono. Los números de la hoja van en mono, salvo que Vista diga lo contrario con `data-num-font`.

---

## 5. Guardado, colaboración y publicación

### 5.1 Dónde se guarda

| Store | Archivo | Cuándo | Cómo |
|---|---|---|---|
| `local` | `storage/local.ts` | Por defecto | IndexedDB (cientos de MB); las pestañas se sincronizan con `tabTransport` (BroadcastChannel) |
| `cloud` | `storage/cloud.ts` | Si hay `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` y se inicia sesión | Tabla de `supabase/schema.sql`, permisos por dueño y miembros, tiempo real con `cloudTransport` |
| `shared` | `storage/shared.ts` | Dentro de la página publicada en claude.ai, si tiene la capacidad `db` | Updates Yjs en base64 en la base de la página; los de más de 256 KiB se parten; colaboración con `roomTransport` (capacidad `room`) |

- **Qué se guarda:** `StoredBook`, que es `{ wb, state }`. `wb` es una foto simple, la que leen otras apps por la API, y `state` es el documento Yjs en base64.
- **Versiones del libro:** se guardan con `storage/history.ts`.
- **Preferencias de la persona:** van en `localStorage` con `readPref` y `writePref` (`storage/prefs.ts`), con claves `cells:*`. Por ejemplo, `cells:show` guarda las opciones de Vista y `cells:uiScale` el tamaño de la app.
- **Secretos:** nunca se pide ni se guarda la clave `service_role` de Supabase. Solo se usa la `anon key` con políticas RLS.

### 5.2 Excel (`src/io/xlsx.ts`)

Abre y guarda con ExcelJS, e intenta **no perder nada en el viaje de ida y vuelta**:

- **Lo que Cells no edita** (por ejemplo, reglas de validación, formato condicional desconocido o configuración de página) se guarda tal cual en campos como `excel`, `conditional` o `pageSetup`, y se devuelve sin cambios.
- **Programas:** se guardan como JSON en una hoja muy oculta (`_CellsProgramas`). Las celdas que los llaman se guardan como su valor, con una nota que trae la fórmula de vuelta al abrir el archivo en Cells.
- **Deslizadores:** se guardan como su número, con una nota que guarda el rango.
- **Informe:** al abrir un archivo se muestra un informe (`ImportReport`) con lo que se trajo y lo que no.

### 5.3 Compilación y publicación

- **`npm run build`:** compila para la web normal (GitHub Pages), en `dist/`. Usa varios chunks y carga perezosa: el editor de Programas, el Esquema y la impresión se cargan con `lazy()`.
- **`npm run build:artifact`:** genera `dist-artifact/cells.html`, **un solo HTML** sin dependencias externas salvo Google Fonts.
  - Usa `vite --mode artifact` sin dividir el código.
  - Las fuentes de KaTeX van solo en woff2, para pesar unos 1,4 MB menos (plugin en `vite.config.ts`).
  - El `<!doctype html>` es obligatorio: sin él KaTeX no dibuja.
- **Service worker:** se registra solo en producción, fuera del modo artifact y bajo https.
- **Red:** COTIZACION consulta `dolarapi.com`, `api.bluelytics.com.ar` y `api.argentinadatos.com` (`quotes/providers.ts`). Cualquier host nuevo tiene que estar permitido donde se publique.

---

## 6. Subsistemas, en una línea cada uno

| Carpeta | Qué hace | Por dónde empezar |
|---|---|---|
| `engine/exact.ts` y `exact/` | Modo Exacto: muestra resultados como 1/3, π/4 o √2/2. Las funciones `*.EXACTO` calculan con racionales BigInt | `exactText`, `exactValueText`; el interruptor global es `setExactDisplay` |
| `notation/` | La fórmula como matemática: niveles Celdas, Nombres y Matemática; índices T<sub>i,j</sub> de fórmulas copiadas; el registro de cómo se escribe cada función (tipo, «como en el libro», tarjeta, argumentos matriz) | `notation.ts`, `registry.ts`, README |
| `equations/` | Esquema: grafo de dependencias (`dag.ts`), desplegado de funciones de cálculo (`analytic.ts`), matrices y de dónde sale cada entrada (`matrixModel.ts`, `matrixGrid.ts`, `matrixMount.ts`), niveles Libro/Hoja/Zona (`hierarchy.ts`, `levels.ts`, `levelMount.ts`, zonas en `zoneSettings.ts`), lo que dibuja el motor (`motorModel.ts`, `motorMount.ts`: datos, tarjetas, rangos enteros como vectores o matrices, controles y cables de vuelta de los bucles), para enseñar (`cardDetail.ts`: detalle de la cuenta y glosario; `diagramLayout.ts`: acomodos a mano; `paramRanges.ts`: rangos de los datos), nombres de variables (`names.ts`), revisión de defectos (`audit.ts`), exportar a PDF | `dag.ts` |
| `canvas/` | Lienzos de funciones: expresiones, muestreo, cónicas, transformaciones, cálculo, álgebra lineal | `types.ts`, `layers.ts` |
| `view3d/` y `components/view3d` | Superficies, nubes de puntos y barras 3D con three.js | `types.ts` |
| `programs/` | Programas con nodos: `run.ts` ejecuta con traza y un límite de 1 s; cada programa es una función de la hoja. `motorEditor.ts` lo traduce al editor del motor («Editar en R4») y de vuelta, `motorCalc.ts` calcula ahí con las fórmulas de la hoja y `motorNames.ts` lee lo que se escribe en sus menús. `framePath.ts` guarda el gráfico del recorrido de un marco (`path`, `pathAt`) | README propio |
| `stats/` | Generadores con semilla, ajuste de distribuciones, pruebas estadísticas (referencias de scipy en `scipy-ref.json`) | `tests.ts` |
| `solver/` | Simplex y ramificación para enteros; métodos no lineales | README |
| `whatif/` | Escenarios, tornado y Monte Carlo | `model.ts` |
| `units/` | Unidades en celdas, conversión y chequeo de dimensiones | `units.ts` |
| `review/` | Revisión de datos: atípicos, sumas que no cierran, semáforo | README |
| `quotes/` y `links/` | COTIZACION (dólar, inflación, riesgo país) y ENLACE (valores de otros libros) | `catalog.ts` |
| `print/` | Impresión y PDF con encabezado y pie de página de Excel | README |
| `examples/` y `templates/` | Libros de la Guía y plantillas de Archivo | README (con reglas para ejemplos nuevos) |

---

## 7. Pruebas

### 7.1 Unitarias: vitest

- **Dónde van:** en archivos `*.test.ts` al lado del código. Se corren con `npm test`.
- **Archivos locales:** `*.local.test.ts` está en `.gitignore`. Sirve para pruebas con archivos privados o para sondeos rápidos.
- **Depuración:** vitest no muestra `console.log`. Para ver un valor rápido, lanzá un `Error` con el valor.

### 7.2 De punta a punta: Playwright

- **Cómo se corren:** `npm run e2e`. Levanta Vite en el puerto **5199** (`playwright.config.ts`).
- **Proyectos:**
  - `escritorio`, a 1500×900;
  - `celular` (Pixel 7, solo `mobile.spec.ts`);
  - `vistas`, solo con `npm run e2e:vistas`, que genera imágenes de referencia.
- **Helpers** (`e2e/helpers.ts`):
  - `openApp(page)` deja fijados la escala 1, las secciones abiertas y la bienvenida ya vista, y junta los errores de la página. Toda prueba termina con `expect(problems).toEqual([])`.
  - `newBook`, `openExample`, `rail`, `cell(page,'B3')`, `type`, `shown`.
  - `pickMenu(page, nombre)` abre los submenús del clic derecho hasta encontrar el ítem.
- **Al correrlas a mano:**
  - pasá `--trace off`;
  - si quedó un servidor de una corrida anterior, cerralo (`pkill -f "vite --port 5199"`);
  - **borrá los `*.local.test.ts` de `e2e/` antes de la corrida completa**, porque Playwright también los corre.
- **CI** (`.github/workflows/ci.yml`): en cada push a `main` corre typecheck, unitarias, build y e2e.
- **Para que las pruebas no se rompan:**
  - buscá por rol y nombre accesible (`getByRole('button', { name: … })`) o por `data-key`;
  - si cambia un texto visible, actualizá las pruebas que lo buscan (`grep -rn "texto" e2e`);
  - **nunca** saltees ni desactives una prueba para pasar en verde.

---

## 8. Convenciones

### 8.1 Idioma y textos

- **Textos de la interfaz:** en español rioplatense, con voseo («Elegí», «Arrastrá»).
  - Tienen que ser frases claras para un estudiante y explicar el porqué, no solo el qué.
  - Los errores dicen qué hacer.
- **Comentarios del código:** en inglés, en frases normales que dicen *qué hace y por qué*. No describen el código línea por línea.
- **Nombres de funciones de la hoja:** en español como Excel en español, con su equivalente en inglés.

### 8.2 Código

- **Módulos chicos y puros:** la lógica va en `model/`, `engine/` o el dominio que corresponda, y es testeable sin React. Los componentes solo dibujan y conectan.
- **El libro no se modifica nunca:** todo cambio pasa por un `Edit`.
- **Funciones puras exportadas:** si una función se puede probar sola, exportala y probala. Ejemplos: `groupsThatFit`, `bestSpot`, `anchoredScroll`, `startsIn`.
- **TypeScript estricto:** `npm run typecheck` tiene que quedar limpio. No se formatea todo el repo con Prettier: se respeta el estilo de cada archivo.
- **Accesibilidad:** cada botón de solo ícono lleva `aria-label`, y los grupos llevan `role` y `aria-label`. También sirve para las pruebas.
- **Derechos de autor:** se imita la *funcionalidad* de Excel o Sheets, con íconos y textos propios. Los componentes de terceros van en `vendor/` y en `THIRD_PARTY.md`.

### 8.3 Versiones

La versión sube **solo con cambios importantes**. Para subirla:

1. Cambiá `"version"` en `package.json`.
2. Cambiá las **líneas 3 y 9** de `package-lock.json`, y nada más.
3. Agregá una entrada **al principio** de `CHANGES` en `src/version.ts`, con fecha y una descripción en español para la persona usuaria.

`version.test.ts` comprueba que los tres coincidan. La versión que se ve abajo a la derecha sale de `CHANGES[0]`.

---

## 9. Recetas rápidas

| Quiero… | Pasos |
|---|---|
| **Agregar una función a la hoja** | Ver la sección 3.5 |
| **Agregar un campo al libro** | 1. `model/types.ts`. 2. Un `Edit` nuevo y su `case` en `applyEdit`. 3. **`BOOK_SETTINGS` o `SHEET_SETTINGS`** en `collab/book.ts`. 4. Si va a Excel, `io/xlsx.ts`. 5. Una prueba en `collab/book.test.ts` |
| **Agregar una opción de Vista** | 1. Agregarla a `ShowOptions` (`components/Panels.tsx`, con su valor por defecto en `DEFAULT_SHOW` de `App.tsx`). 2. Su control en `VistaPanel`. 3. Aplicarla en `App.tsx` o en CSS |
| **Agregar un panel o un modo** | 1. `MODES` en `components/ui.tsx`. 2. Su ícono en `ModeIcon.tsx`. 3. Agregarlo a `PANELS` en `App.tsx` |
| **Agregar un ejemplo a la Guía** | 1. Un archivo en `src/examples/`, usando `SheetDraft` (`draft.ts`). 2. Registrarlo en `index.ts`. 3. Seguir las reglas del README. `e2e/examples.spec.ts` abre todos los ejemplos |
| **Agregar un ítem al clic derecho** | `components/CellMenu.tsx`; los submenús se arman con `SubMenu` (`ContextMenu.tsx`) |
| **Agregar una herramienta a la barra** | Un grupo nuevo en el arreglo `groups` de `Toolbar.tsx`; el botón «⋯» se ocupa solo de lo que no entra |
| **Agregar una plantilla de programa** | `programs/templates.ts` |
| **Probar con la app real** | `npm run dev`, o un `*.local.test.ts` en `e2e/` que saque capturas con `page.screenshot` |
| **Publicar en claude.ai** | `npm run build:artifact` y publicar `dist-artifact/cells.html` |

---

## 10. Riesgos y deuda técnica conocida

- **Recálculo completo** en cada cambio: anda bien con libros de clase, de miles de celdas. Con libros muy grandes habría que pasar a recálculo incremental, guardando el grafo de dependencias entre cálculos.
- **`App.tsx` y `Panels.tsx`** son archivos grandes. Conviene seguir sacando partes a hooks (`use*.ts`) y a componentes propios.
- **`fast-formula-parser`** está parcheado en tiempo de ejecución en `evaluate.ts` y `arrayOps.ts`. Actualizar esa dependencia exige correr toda la batería de pruebas.
- **Valores con decimales en el modo Exacto:** cuando un valor vino de muchas operaciones con decimales, su fracción se adivina y puede fallar. Para resultados exactos de verdad están las funciones `*.EXACTO` y la casilla «fracciones exactas» del nodo Iterar.
- **Dos CSS globales** (`styles.css` y `polish.css`): un selector nuevo puede afectar otras partes. Usá clases con prefijo de módulo (`pg-`, `cv-`, `fx-`, `ctx-`…).

---

## 11. Glosario de la interfaz y del código

| En la interfaz | En el código |
|---|---|
| Riel, modo, panel | `Rail`, `ModeId`, `PANELS` |
| Esquema (Ecuación) | `EquationView`, `equations/dag.ts`, `equations/motorMount.ts` |
| Notación | `NotationBar`, `notation/` |
| Lienzo | `CanvasSpec`, `canvas/` |
| Panel derecho (2D, Lienzos, 3D) | `dock/` |
| Programa, nodo, marco Iterar, Alto | `programs/types.ts` (`IterateNode`, `StopNode`) |
| Recorrer | `components/programs/Recorrer.tsx`, `Scrub` |
| Gráfico del recorrido | `Trajectory.tsx`, `TrajectoryPanel.tsx` |
| Deslizador | `model/slider.ts`, `DESLIZADOR` |
| Exacto / Fracción | `engine/exact.ts`, `exact/` |
| Grupo protegido | `model/groups.ts` |
| Modo ejercicio | `model/exercise.ts` |
| Insignia (la T de una matriz, el candado) | `matrix-tag`, `ActiveOutline.tsx` |
