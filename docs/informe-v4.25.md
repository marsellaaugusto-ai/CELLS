# Informe v4.25 — pulido de la interfaz

Fecha: 15 de diciembre de 2026.

Esta versión resuelve los 12 detalles de la lista «Detalles para el jueves». Para cada uno había
varias opciones; acá está la opción que se eligió, qué hace ahora la app y dónde está el código.

| # | Detalle | Opción | Qué cambió |
|---|---------|--------|------------|
| 1 | Nodos de Programas | A | Los nodos crecen hacia abajo hasta mostrar la fórmula entera; ya no tienen barras de desplazamiento adentro. Los valores largos se leen completos al pasar el mouse. |
| 2 | Panel derecho | C | El panel derecho no se abre solo cuando el libro o la hoja no tienen nada para mostrarle (gráficos, lienzos, 3D o programas). |
| 3 | Ventanas flotantes | A | Una ventana nueva se abre en el lugar libre más grande de la hoja visible, sin tapar datos. Si la movés o le cambiás el tamaño, se queda donde la dejaste. |
| 4 | Números largos | C | Un resultado que no entra en su columna termina en «…» y se lee entero al pasar el mouse. |
| 5 | Esquema | A | Sin celda con fórmula, el esquema de Ecuación es una barra fina con una sola línea de ayuda. Además se navega mejor: Ctrl o ⌘ + rueda acerca o aleja hacia el puntero, arrastrar el fondo mueve el esquema y doble clic en el fondo vuelve al 100 %. |
| 6 | Barra de herramientas | A | Lo que no entra en la barra va a un botón «⋯» (Más herramientas). La barra ya no ocupa dos líneas. |
| 7 | Encabezado de los paneles | A | Fondo suave del color del panel, con el número y el título en el color pleno. Lo mismo en el panel derecho. |
| 8 | Títulos de las secciones | A | El título queda limpio y la celda va como etiqueta a la derecha («Validación · B5» → «Validación» + `B5`). |
| 9 | Barra de arriba | A | Los botones (Exacto, tamaño de la app) son iguales entre sí. La fecha es corta («mar 15 dic») y la completa aparece al pasar el mouse. |
| 10 | Insignias | Como estaban | Se ven igual. Al dejar el mouse 2 segundos sobre una insignia aparece un globo que explica qué significa: la «T» de una matriz (nombre, qué es, qué rango ocupa), el candado, el desborde, el dato externo y el error. |
| 11 | Menú del clic derecho | A | Submenús: Pegar especial ▸, Insertar ▸, Eliminar ▸, Ordenar y limpiar ▸, Ver en 3D ▸. El menú pasó de unas 30 filas a unas 13. Se usa con el mouse (se abre al pasar) o con el teclado (→ abre, ← cierra). |
| 12 | Letras | B | La letra de siempre sigue por defecto. En Vista → Fuente de las celdas hay dos opciones nuevas: «Letra de los números» (Monoespaciada, o Como el texto con cifras del mismo ancho) y «Letra de la app» (menús, paneles y botones). |

## Detalles técnicos

- **Estilos**: todo lo visual nuevo está en `src/polish.css`, que se carga después de `styles.css`.
- **Nodos** (`src/components/programs/MathField.tsx`, `NodeCard.tsx`, `PortDot.tsx`, `src/programs/layout.ts`):
  la fórmula achica su letra de a medio punto, hasta 9 px, si no entra en el ancho del nodo, y se vuelve a medir
  cuando terminan de cargar las letras de KaTeX. El nodo Alto es más ancho (250 px). En el ejemplo Collatz 3z+1
  los nodos «mitad» y «triple» ya no se superponen.
- **Panel derecho**: `src/components/dock/useDockAutoOpen.ts`.
- **Ventanas flotantes**: `freeSpot` y `bestSpot` en `src/components/canvas/FloatingCanvas.tsx`. Buscan en una
  grilla de 16 px el lugar que menos datos tapa, dentro de la parte visible de la hoja. Se prueban tres tamaños:
  el pedido, 420 × 300 y 340 × 250. La ventana se vuelve a ubicar cuando se abre el panel derecho, hasta que la
  movés vos.
- **Números largos**: `mightNotFit` en `src/components/Grid.tsx`.
- **Esquema**: `src/components/useDiagramNav.ts`, con `anchoredScroll` (el punto bajo el puntero no se mueve al
  hacer zoom) y `wheelZoom`.
- **Barra «⋯»**: `src/components/useToolOverflow.ts` mide cada grupo de la barra y calcula cuántos entran
  (`groupsThatFit`).
- **Títulos con celda**: la tarjeta `Card` de `src/components/ui.tsx` recibe `cell` y `join`.
- **Insignias**: `BADGE_TIP_MS = 2000` en `src/components/hoverTips.ts`; cada elemento puede pedir su propia
  demora con `data-tip-delay`. El texto de la «T» lo arma `matrixTip` en `src/model/matrixMarks.ts`.
- **Submenús**: `SubMenu` en `src/components/ContextMenu.tsx`; el menú de la celda está en
  `src/components/CellMenu.tsx`.
- **Letras**: `numFont` y `uiFont` en las opciones de Vista (`src/components/Panels.tsx`); `App.tsx` los aplica
  en la raíz de la página.

## Pruebas

- Pruebas unitarias nuevas en `src/components/polish425.test.ts`: la barra «⋯», el lugar libre de las ventanas,
  el zoom anclado al puntero, los números largos, la fecha corta y el globo de la matriz.
- Pruebas de punta a punta nuevas en `e2e/polish.spec.ts`: los submenús con mouse y teclado, el botón «⋯» en una
  ventana angosta, la barra fina del esquema, el panel derecho cerrado en un libro en blanco y el globo de la
  insignia a los 2 segundos.
- Las pruebas que usaban ítems del clic derecho abren el submenú con el ayudante `pickMenu` (`e2e/helpers.ts`).
