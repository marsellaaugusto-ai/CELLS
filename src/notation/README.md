# notation/ — la fórmula escrita como matemática

Este módulo muestra la fórmula de una celda como una ecuación (botón **∑ Notación** de la
barra de fórmulas, y el globo que aparece al dejar el mouse sobre una celda).

Cubre las etapas 1 y 2 de la guía de diseño «Cells — Guía de diseño: la matemática visible».

## Niveles

| Nivel     | Ejemplo                                   | Qué hace                                                    |
| --------- | ----------------------------------------- | ----------------------------------------------------------- |
| `cells`   | `E10 = C10 · D10`                         | La fórmula tal cual, con direcciones.                        |
| `names`   | `Total_i = Cantidad_i · Precio_i`         | Nombres de variables, con índices si la fórmula fue copiada. |
| `math`    | `∇²T = ∂²T/∂x² + ∂²T/∂y² ≈ 0`             | Lo que aproxima una fórmula copiada (ver `patterns.ts`). Siempre va con «≈ interpretado» y con la fórmula de las celdas debajo. |

En los niveles `names` y `math`, las variables se pueden mostrar **por nombre**
(`Cantidad_i`) o **por celda** (`C_i`). La opción es `{ vars: 'names' | 'cells' }` de
`notationOf`. Cambia solo cómo se llama cada variable: los índices y las Σ quedan iguales.

Los índices siguen la convención del álgebra de matrices:

- `i` recorre **filas**;
- `j` recorre **columnas**;
- su valor es el número de fila o la letra de la columna en la hoja.

## Archivos (de lo más simple a lo más compuesto)

| Archivo        | Qué hace                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `tex.ts`       | Árbol de una fórmula → LaTeX (fracciones, potencias, raíces, SI como casos). No sabe nombrar celdas: lo decide quien lo llama. También lo usa el esquema (`equations/dag.ts`). |
| `blocks.ts`    | Encuentra el **bloque copiado** de una celda: celdas vecinas con la misma fórmula leída en forma relativa (R1C1). De ahí salen los índices. También informa las celdas que **rompen el patrón**: una fórmula distinta o un número escrito a mano en medio del bloque. |
| `pieces.ts`    | Lee cada referencia de la fórmula como una «pieza»: a qué variable pertenece (columna, fila, bloque o celda) y su desplazamiento (i−1, j+1…). |
| `patterns.ts`  | Reconoce qué aproxima la fórmula: Laplace de 5 puntos, diferencias finitas (derivadas primera y segunda, dY/dX), paso de Euler, integral por trapecios o rectángulos, suma acumulada. Responde solo si la forma coincide exactamente, coeficientes incluidos. |
| `naming.ts`    | Cómo se llama una columna, una fila, un bloque o una celda. Distingue nombre **confirmado** (diccionario), **propuesto** (leído de un encabezado) y **dirección** (sin nombre). |
| `notation.ts`  | Junta todo: `notationOf(libro, valores, hoja, celda, nivel, { vars })` devuelve el LaTeX, los símbolos (para iluminar sus celdas y renombrarlos) y los nombres que esperan confirmación. |
| `katex.ts`     | Carga KaTeX cuando hace falta y convierte LaTeX en HTML, permitiendo solo `\htmlData` y `\htmlClass` con clases `nt-`. |

Pantalla (en `components/`):

- **`NotationBar.tsx`** muestra la franja bajo la barra de fórmulas. Tiene los niveles, la ecuación y la lista de nombres propuestos con «Confirmar». Con clic derecho en un símbolo se lo renombra.
- **`CellMathTip.tsx`** muestra el globo con la ecuación al pasar el mouse por una celda.
- **`MathTex.tsx`** dibuja LaTeX y avisa cuando el mouse pasa por un símbolo o se hace clic derecho en él.

## Reglas que no hay que romper

1. **Nunca mentir.**
   - Un nombre leído de un encabezado se muestra subrayado con guiones hasta que alguien lo confirma.
   - Sin nombre se muestra la dirección, en gris.
2. **Todo símbolo es rastreable.** Cada símbolo va envuelto en `\htmlData{sym=N}{…}`, donde `N` es su posición en `symbols`, que tiene sus celdas.
3. **Los nombres viven en el diccionario del libro** (`wb.vars`). Las claves son:

   | Clave               | Qué nombra |
   | ------------------- | ---------- |
   | `hoja!B4`           | una celda  |
   | `hoja!col:C`        | una columna |
   | `hoja!row:5`        | una fila   |
   | `hoja!blk:B2:F10`   | un bloque, por ejemplo un campo 2D |

   `describeVarId` (en `equations/names.ts`) las explica en palabras.

## Agregar un patrón nuevo

En `patterns.ts`:

1. Agregá el nombre del patrón a `PatternKind`.
2. En `recognize`, compará la forma. Usá `linear` (la fórmula como Σ coef·valor) y `along` (los desplazamientos sobre un eje) para comparar coeficientes.
3. Devolvé `title`, `detail` y `tex(w)`, usando el `MathWriter` para escribir variables:
   - `w.variable` da el nombre solo;
   - `w.term` da el nombre con su índice;
   - `w.node` da una subfórmula con nombres.
4. Agregá una prueba en `notation.test.ts`.

## Pruebas

`notation.test.ts` prueba tres casos:

- una lista de precios copiada hacia abajo;
- una suma escrita como Σ;
- la pared de una chimenea, donde cada temperatura es el promedio de sus cuatro vecinas y se escribe como un campo `T_{i,j}`;
- cada patrón del nivel `math`;
- las celdas que rompen el patrón;
- las variables mostradas por celda.

Se corren con `npm test`.
