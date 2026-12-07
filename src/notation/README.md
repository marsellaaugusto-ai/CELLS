# notation/ — la fórmula escrita como matemática

Este módulo muestra la fórmula de una celda como una ecuación (botón **∑ Notación** de la
barra de fórmulas, y el globo que aparece al dejar el mouse sobre una celda).

Es la etapa 1 de la guía de diseño «Cells — Guía de diseño: la matemática visible».

## Niveles

| Nivel     | Ejemplo                                   | Qué hace                                                    |
| --------- | ----------------------------------------- | ----------------------------------------------------------- |
| `cells`   | `E10 = C10 · D10`                         | La fórmula tal cual, con direcciones.                        |
| `names`   | `Total_i = Cantidad_i · Precio_i`         | Nombres de variables, con índices si la fórmula fue copiada. |

Los índices siguen la convención del álgebra de matrices:

- `i` recorre **filas**;
- `j` recorre **columnas**;
- su valor es el número de fila o la letra de la columna en la hoja.

## Archivos (de lo más simple a lo más compuesto)

| Archivo        | Qué hace                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `tex.ts`       | Árbol de una fórmula → LaTeX (fracciones, potencias, raíces, SI como casos). No sabe nombrar celdas: lo decide quien lo llama. También lo usa el esquema (`equations/dag.ts`). |
| `blocks.ts`    | Encuentra el **bloque copiado** de una celda: celdas vecinas con la misma fórmula leída en forma relativa (R1C1). De ahí salen los índices. |
| `naming.ts`    | Cómo se llama una columna, una fila, un bloque o una celda. Distingue nombre **confirmado** (diccionario), **propuesto** (leído de un encabezado) y **dirección** (sin nombre). |
| `notation.ts`  | Junta todo: `notationOf(libro, valores, hoja, celda, nivel)` devuelve el LaTeX, los símbolos (para iluminar sus celdas y renombrarlos) y los nombres que esperan confirmación. |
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

## Pruebas

`notation.test.ts` prueba tres casos:

- una lista de precios copiada hacia abajo;
- una suma escrita como Σ;
- la pared de una chimenea, donde cada temperatura es el promedio de sus cuatro vecinas y se escribe como un campo `T_{i,j}`.

Se corren con `npm test`.
