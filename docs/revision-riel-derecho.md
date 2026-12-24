# Revisión del riel derecho (v4.33)

> **Estado:** los 30 defectos se corrigieron en la versión 4.34 (ver la columna «Estado»). Quedan pendientes los dos puntos de «Fuera del riel» (O1 y O2): tocan cómo se muestra cualquier celda de la hoja y conviene hacerlos aparte.

Revisé una por una las cuatro pestañas del riel derecho y sus herramientas: **2D** (Gráficos de la hoja), **Lienzos**, **3D** y **Programas**. También revisé el marco del panel: ancho, ventana aparte, ocultar, contadores y teclado.

**Cómo lo probé.** En el navegador, con los ejemplos de la Guía que usan cada pestaña: Finanzas, Lienzo de funciones, Vistas en 3D, Zeta de Riemann y la plantilla Collatz de Programas. Toqué cada botón y miré el resultado en pantalla. También revisé:
- el modo oscuro y el claro;
- un tamaño de tablet (1024 × 768, táctil);
- el ancho mínimo y el máximo del panel;
- la consola, donde no hubo errores (solo avisos de WebGL; ver V6).

Cada defecto dice **cómo verlo** y **dónde está** en el código.

**Gravedad:**
- **Alta:** se pierde trabajo, o el estudiante no puede usar la herramienta.
- **Media:** se usa, pero confunde o se ve mal.
- **Baja:** es un detalle.

---

## Resumen

| # | Pestaña | Defecto | Gravedad | Estado (v4.34) |
|---|---|---|---|---|
| G1 | Todas | Después de Borrar, Quitar capa, Editar o A la hoja, el teclado no vuelve a la hoja (Ctrl+Z no deshace) | Alta | Corregido |
| G2 | 2D, Lienzos | Borrar un gráfico o quitar una capa no avisa ni ofrece «Deshacer» | Alta | Corregido |
| G3 | Marco | El panel puede ensancharse hasta tapar la hoja | Alta | Corregido |
| V1 | 3D | El ejemplo «Vistas en 3D» promete una superficie que arranca cerrada | Alta | Corregido |
| P2 | Programas | El editor abre cortado; «Ajustar» deja el texto ilegible | Alta | Corregido |
| D1 | 2D | El título del gráfico aparece dos veces | Media | Corregido |
| D2 | 2D | En la cascada, las etiquetas se pisan con el eje y entre sí | Media | Corregido: si los valores no entran en el ancho del panel, se ven al pasar el mouse |
| D3 | 2D | «Editar» abre el panel Gráficos con la sección de edición plegada | Media | Corregido |
| L1 | Lienzos | La pestaña del lienzo elegido no se distingue de las otras | Media | Corregido |
| L4 | Lienzos | «Flotando sobre la hoja» lo pone encima de otro lienzo y el título queda en una letra | Media | Corregido |
| L5 | Lienzos | La capa implícita muestra «0 = x^2 + y^2 = 4» | Media | Corregido |
| L6 | Lienzos | Algunos campos usan punto decimal (0.25) y la app usa coma | Media | Corregido |
| V2 | 3D | La caja 3D no tiene nombres de ejes; las barras no dicen qué fila ni qué columna son | Media | Corregido |
| V3 | 3D | La leyenda no dice qué representan el color ni el tamaño | Media | Corregido |
| V4 | 3D | La vista 3D no se puede usar con el teclado | Media | Corregido |
| P1 | Programas | Al crear un programa, el panel sigue en la lista de plantillas | Media | Corregido |
| P3 | Programas | Un nombre que no sirve se descarta sin decir por qué | Media | Corregido en parte: el mensaje ya aparecía (la revisión lo buscó mal); ahora además avisa cuando ajusta el nombre |
| P4 | Programas | Puertos y casilla sin nombre para lectores de pantalla | Media | Corregido |
| M1 | Marco | La ventana aparte no tiene título | Media | Corregido |
| L2 | Lienzos | El botón de color mide 13 px (11 px en tablet) | Baja | Corregido |
| L3 | Lienzos | El botón para ocultar una capa se llama «●» | Baja | Corregido |
| L7 | Lienzos | El menú ⋯ se sale del panel y tapa el riel | Baja | Corregido |
| L8 | Lienzos | La lista de tipos dice «1 + cos(t)» para r = f(θ) | Baja | Corregido |
| L9 | Lienzos | «Usar A1» no explica qué hace | Baja | Corregido |
| L10 | Lienzos | La descarga PNG llegó como «download» (hay que confirmarlo) | Baja | Corregido |
| V5 | 3D | Con todas las vistas cerradas no hay ningún texto, solo botones | Baja | Corregido |
| V6 | 3D | La consola avisa «GPU stall due to ReadPixels» | Baja | Corregido |
| P5 | Programas | La ayuda del editor queda cortada | Baja | Corregido |
| P6 | Programas | Al crear un programa se pliega el panel izquierdo sin avisar | Baja | Corregido: avisa la primera vez y el panel vuelve a abrirse al salir de Programas |
| M2 | Marco | El aviso de «A la hoja» tapa las pestañas de las hojas | Baja | Corregido |

---

## Generales (más de una pestaña)

### G1 · El teclado no vuelve a la hoja después de los botones del panel — Alta
**Cómo verlo.**
1. En Finanzas, abrí 2D y tocá × (Borrar) en un gráfico.
2. Apretá Ctrl+Z. No pasa nada, porque el foco quedó en `BODY`.
3. Escribí un número: tampoco entra en la celda.

Pasa lo mismo con:
- «Quitar la capa» en un lienzo;
- «Editar» y «A la hoja», que dejan el foco en el botón.

El botón Deshacer de la barra sí funciona.

**Por qué importa.** Va contra la regla 7 del CLAUDE.md: después de un botón, el teclado vuelve a la hoja. El estudiante que borra sin querer y aprieta Ctrl+Z cree que perdió el gráfico.

**Dónde.**
- `src/components/dock/DockCharts.tsx` (botones Editar y ×);
- `src/components/canvas/CanvasSide.tsx` (Quitar la capa);
- `src/components/images/placeContext.tsx` (ToSheetButton).

Hay que usar `useRestoreFocus` o el `preventDefault` en `mousedown`, como en la barra de herramientas.

### G2 · Borrar y quitar no avisan ni ofrecen deshacer — Alta
**Cómo verlo.** «Borrar el gráfico» (×) y «Quitar la capa» (×) borran al instante. No aparece ningún aviso del tipo «Se borró… · Deshacer».

Programas, en cambio, pide «¿Borrar? Clic de nuevo». Convendría lo mismo en todo el panel: preguntar como Programas, o mostrar un `notify()` con «Deshacer».

**Dónde.** `DockCharts.tsx:51` (remove) y `CanvasSide.tsx` (botón ×).

---

## 2D · Gráficos de la hoja

### D1 · Título repetido — Media
La cabecera de la tarjeta dice «Flujo de fondos del proyecto» y, justo debajo, el gráfico repite el mismo título en grande. Ocupa lugar y se ve como un error.

**Dónde.** `DockCharts.tsx:60` (`<h3 className="plot-title">`). En el panel conviene sacarlo; en «A la hoja» sí sirve.

### D2 · La cascada pisa sus etiquetas — Media
En «Cómo se llega al VAN»:
- la etiqueta «-100.000» queda encima del «0» del eje;
- en modo claro queda recortada dentro de la barra roja («00.0»);
- con el panel en 280 px se pisan «16.170» y «14.670», y la categoría «Inversión» se corta en «Inver…».

**Dónde.** `src/components/Plot.tsx` (cascada): la etiqueta de una barra negativa va adentro y arriba. Conviene ponerla debajo de la barra y ocultar las etiquetas que no entran.

### D3 · «Editar» abre la sección plegada — Media
Al tocar «Editar», el panel izquierdo cambia a Gráficos, pero la sección «Editar · Flujo de fondos del proyecto» queda cerrada. Hay que encontrarla y abrirla a mano.

**Dónde.** El `edit(id)` que viene de `App.tsx`: además de elegir el gráfico, tiene que abrir esa tarjeta.

---

## Lienzos de funciones

### L1 · No se ve qué lienzo está elegido — Media
Las pestañas (Cónica de M, Transformación A…) tienen `aria-selected`, pero todas se dibujan igual: mismo fondo y mismo borde. Solo se distingue la que tiene el foco del teclado.

**Dónde.** `DockCanvases.tsx:21` (`.dock-picks .pill[aria-selected=true]` no tiene estilo).

### L2 · Botón de color muy chico — Baja
Mide 13 × 13 px (11 × 11 en tablet). Con el dedo cuesta acertarle.

**Dónde.** `CanvasSide.tsx`, botón «Cambiar el color».

### L3 · El botón para ocultar una capa se llama «●» — Baja
Un lector de pantalla lee «●» o «◌». Tiene `title`, pero no `aria-label` ni `aria-pressed`.

**Dónde.** `CanvasSide.tsx:189`.

### L4 · «Flotando sobre la hoja» cae encima de otro lienzo — Media
**Cómo verlo.** En el ejemplo, abrí ⋯ → «Flotando sobre la hoja» en «Cónica de M».

**Qué pasa.**
- El lienzo aparece justo encima del que ya flotaba («Parábola y tangente»).
- Su título queda en «C». En tablet pasa lo mismo con «P».
- En tablet, además, tapa la matriz M de la hoja.

**Dónde.** `src/components/canvas/FloatingCanvas.tsx`. Hay que buscar un lugar libre y dejarle al título un ancho mínimo, o ponerlo en `title`.

### L5 · La capa implícita dice «0 = x^2 + y^2 = 4» — Media
Al agregar una capa «Implícita», el rótulo del campo es «0 =» y el ejemplo ya trae su propio «=». Leído junto queda «0 = x^2 + y^2 = 4».

**Dónde.** `CanvasSide.tsx:70`. Una salida: que el rótulo sea «Ecuación» y aceptar «a = b» o «f = 0».

### L6 · Punto y coma decimales mezclados — Media
En «Coordenadas parabólicas», los campos «cada 0.25» usan punto, pero el resto de la app y del mismo panel usa coma («λ = 3,618»). También se mezcla la notación: el texto habla de σ, τ y los campos de u, v.

**Dónde.** Los campos de la capa «Transformación del plano» (`CanvasSide.tsx` y `src/canvas/`).

### L7 · El menú ⋯ se sale del panel — Baja
Se abre hacia la derecha y tapa los botones del riel (3D, Programas).

**Dónde.** `CanvasFrame.tsx`, la posición del menú: alinearlo al borde derecho del botón.

### L8 · Texto de la lista de tipos — Baja
La lista dice «r = f(θ) — cos(3θ) · 1 + cos(t)». Debería decir «1 + cos(θ)».

**Dónde.** Las descripciones de los tipos de capa (`src/canvas/`).

### L9 · «Usar A1» no se entiende — Baja
El botón toma la selección de la hoja, pero su texto y su `title` dicen lo mismo («Usar A1»), sin explicar qué hace.

**Dónde.** `CanvasSide.tsx:52` y `:61`. Por ejemplo: `title="Tomar la selección de la hoja (A1)"`.

### L10 · Nombre del PNG descargado — Baja (hay que confirmarlo)
En el navegador de prueba, «Descargar como imagen PNG» llegó con el nombre «download». El código pone bien el nombre (`exportPng.ts:47`), así que puede ser cosa del navegador de prueba. Hay que mirarlo en Chrome.

Si se confirma, se arregla agregando el enlace al documento antes de `click()`, o usando un `Blob`.

---

## Vistas 3D

### V1 · El ejemplo promete una superficie que está cerrada — Alta
En «Vistas en 3D», la consigna (fila 3) dice: «En el panel 3D de la derecha está la superficie y movés su amplitud». Pero al abrir el ejemplo solo se ve la partícula. La superficie y las barras están cerradas, como botones «Abrir…».

**Dónde.** `src/examples/space.ts`: abrir las tres vistas, o cambiar la consigna.

### V2 · Ejes y categorías sin nombre — Media
- La caja 3D no dice cuál eje es x, y o z, ni tiene marcas.
- Las barras de «Ventas por región y mes» no dicen qué región ni qué mes es cada una.

Para un estudiante no se puede leer el gráfico.

**Dónde.** `src/components/view3d/View3DScene.tsx`.

### V3 · La leyenda no dice qué es el color ni el tamaño — Media
La leyenda de la partícula dice «10,04 ▬ 29,99», pero no que eso es la temperatura, ni que el tamaño es la masa. Además, los decimales no coinciden: «x: -2,174 … 2,11».

**Dónde.** `Views3D.tsx:63` (`.v3-legend`).

### V4 · No se puede usar con el teclado — Media
El `canvas` 3D no tiene `tabindex` ni nombre: girar y acercar solo se hace con mouse o con el dedo. Faltan flechas para girar y +/− para acercar, como en los lienzos.

**Dónde.** `View3DScene.tsx`.

### V5 · Con todas cerradas, solo quedan botones — Baja
Si se cierran todas las vistas, el panel muestra solo los botones «Abrir…», sin ningún texto que explique.

**Dónde.** `DockViews.tsx:29`.

### V6 · Aviso de rendimiento de WebGL — Baja
La consola avisa «GPU stall due to ReadPixels»: parece que se leen píxeles de la tarjeta gráfica mientras se dibuja. Habría que leerlos solo al exportar o al tocar «A la hoja».

**Dónde.** `View3DScene.tsx`.

---

## Programas

### P1 · Al crear un programa, el panel no lo muestra — Media
Al elegir una plantilla (por ejemplo, Collatz), el editor se abre en el centro. Pero el panel sigue en «Nuevo programa», con todas las plantillas a la vista, y «Este programa» (nombre, qué hace, Escribir en…) queda plegado.

**Dónde.** `src/components/programs/ProgramsPanel.tsx`: al crear un programa, abrir «Este programa».

### P2 · El editor abre cortado y «Ajustar» lo deja ilegible — Alta
- Abre al 60 %, y el marco «Iterar» se corta a la derecha: «n final» y «historial» quedan cortados.
- «Ajustar» lo baja al 44 %, donde los nombres («multiplicador», «divisor») miden unos 4 px. Además deja media pantalla vacía abajo, porque ajusta solo al ancho.

**Dónde.** `ProgramEditor.tsx`, el cálculo de «Ajustar». Conviene:
- ajustar al ancho y al alto;
- poner un mínimo legible, por ejemplo 70 %;
- ajustar ya al abrir.

### P3 · Un nombre que no sirve se descarta sin decir por qué — Media
Si se escribe «SUMA», «A1» o se deja vacío, el nombre vuelve al anterior sin ningún mensaje. «mi programa» pasa a «MI_PROGRAMA», también sin aviso.

Tendría que decir, por ejemplo: «SUMA ya es una función de la hoja» o «A1 es el nombre de una celda».

**Dónde.** El campo «Nombre del programa» en `ProgramsPanel.tsx`.

### P4 · Sin nombre para lectores de pantalla — Media
- Los puertos de salida se anuncian como «Salida : arrastrá para conectar», con el nombre vacío.
- La casilla «fracciones exactas» del marco Iterar se anuncia como «on».

**Dónde.**
- `PortDot.tsx:63`: cuando no hay `label`, usar el nombre del nodo.
- `FrameBox.tsx:76`: la casilla tiene que estar dentro del `<label>` o tener `aria-label`.

### P5 · La ayuda del editor queda cortada — Baja
Se lee «Doble clic en el lienzo, o soltá un cable en el vacío, para cr…».

**Dónde.** `ProgramEditor.tsx:336`. Conviene permitir dos líneas o acortar el texto.

### P6 · Se pliega el panel izquierdo — Baja
Al crear un programa, el panel izquierdo se cierra solo, sin aviso. Si es a propósito, para dar lugar, conviene decirlo o volver a abrirlo al cerrar el editor.

---

## Marco del riel

### G3 · El panel puede tapar la hoja — Alta
El ancho máximo es fijo, 1200 px. En una pantalla de 1500 px, la hoja queda en unos 60 px y la barra de herramientas se reduce a Deshacer y Rehacer. Hay que limitar el ancho para que la hoja conserve, por ejemplo, 360 px.

**Dónde.** `RightDock.tsx:14` (`W.max`) y el arrastre de la línea 59.

### M1 · La ventana aparte no tiene título — Media
«Abrir en una ventana aparte» abre la ventana bien, pero la pestaña del navegador queda sin título. Con varias ventanas, no se sabe cuál es cuál.

Si se cambia de pestaña en el riel con la ventana abierta, la ventana pasa a mostrar «Vistas 3D», pero el título no cambiaría: el código lo fija una sola vez.

**Dónde.** `src/components/displays/PopoutWindow.tsx`:
- La línea 24 pone `doc.title`, pero en la ventana termina vacío; parece que algo lo reemplaza después de abrirla.
- La línea 153 lo deja fijo mientras la ventana está afuera.

### M2 · El aviso tapa las pestañas de las hojas — Baja
El aviso «… quedó en la hoja, en H3…» se apoya sobre la barra de abajo y tapa las pestañas «Bono» y «+» mientras está visible.

**Dónde.** `components/Notices.tsx`, la posición del aviso.

---

## Lo que anduvo bien

- **Contadores del riel:** se actualizan al crear, borrar o cerrar, y dicen la cantidad en `aria-label`.
- **Cambios en la hoja:** los gráficos 2D, los lienzos y las vistas 3D los siguen al instante (probado con la amplitud y el tiempo en 3D).
- **Gráfico sin números:** si se borran sus datos, dice «No hay números para graficar en estos datos.».
- **Ventana aparte:** al cambiar de pestaña en el riel, la ventana cambia también. Al cerrarla, el panel vuelve a la app.
- **Lienzos:**
  - polar/cartesiano, acercar, alejar y ajustar funcionan;
  - cerrar un lienzo lo deja en la lista como «(cerrado)»;
  - agregar una capa la dibuja.
- **3D:** girar, «Centrar» (vuelve exacto a la vista de partida), «Misma escala» y «A la hoja» funcionan.
- **Programas:**
  - las plantillas funcionan;
  - «Escribir en H3» escribe la fórmula;
  - =COLLATZ(27;"pasos") da 111;
  - Duplicar crea COLLATZ2;
  - Borrar pide confirmación.
- **Teclado:** el riel abre con Enter, y el separador cambia el ancho con las flechas.
- **Recordar:** el estado del panel se mantiene al recargar.
- **Consola:** no hubo errores en ninguna pestaña.

## Visto de paso, fuera del riel

- **Zeta de Riemann:** la celda B8 muestra «-3.3087605749451e-…», con punto decimal y cortado.
- **Inventario:** la insignia de la selección («Σ 25 · x̄ 8,33») tapa el texto de la celda de abajo (A5).
