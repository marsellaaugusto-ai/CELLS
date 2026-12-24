# Revisión de los displays (v4.34)

> **Estado:** todo corregido en la v4.36. P4 resultó ser casi todo un error de medición: la prueba medía la esquina del nodo, no el punto bajo el puntero. Igual, ahora los saltos rápidos de la rueda se suman.

Revisé los dos displays de la app: **Esquema** (Ecuación) y **Programa** (Programas). Son los paneles que se muestran abajo de la hoja, a su derecha o en una ventana aparte.

También revisé:
- la rueda del mouse sobre los gráficos de los paneles;
- el marco de los displays.

**Cómo lo probé.**
- En el navegador, con barras de desplazamiento reales y la app al 90 %.
- Con dos ejemplos:
  - Finanzas: el esquema de C17.
  - La plantilla «Collatz 3z+1»: el programa.
- En cada lugar (abajo, a la derecha y en una ventana aparte), medí:
  - qué pasa con Ctrl + rueda, con + y − y con «Ajustar»;
  - si el contenido se puede recorrer hasta los bordes con las barras y con la rueda;
  - cuánto se corre lo que estaba bajo el puntero al cambiar el zoom.

Gravedad:
- **Alta:** no se puede usar.
- **Media:** se usa, pero cuesta.
- **Baja:** detalle.

---

## Resumen

| # | Display | Defecto | Gravedad |
|---|---|---|---|
| E1 | Esquema | Con zoom, el diagrama se corta a la derecha y no hay barra horizontal para llegar | Alta |
| E2 | Esquema | Ctrl + rueda no mantiene quieto lo que está bajo el puntero (se corre ~290 px) | Alta |
| E3 | Esquema | Ventana aparte: el diagrama ampliado queda recortado y no se puede mover hacia los costados | Alta |
| E4 | Esquema | Hay dos zonas con desplazamiento, una dentro de otra | Media |
| R1 | Lienzos y 3D | La rueda sobre un lienzo o una vista 3D hace zoom y no deja bajar por el panel | Alta |
| P1 | Programa | A la derecha de la hoja, el lienzo del editor queda en 223 px de ancho | Alta |
| P2 | Programa | + y − amplían desde la esquina de arriba a la izquierda: lo que se miraba se va de la vista | Media |
| P3 | Programa | «Ajustar» no baja del 75 %: un programa grande no entra entero | Media |
| P4 | Programa | Ctrl + rueda: lo que está bajo el puntero se corre unos 15 px (45 px en ventana aparte) | Baja |
| P5 | Programa | Los complejos en los puertos se ven con punto decimal y cortados («0.2626953») | Media |
| P6 | Programa | El zoom queda guardado: la ventana aparte abre al 196 % si así quedó antes | Baja |
| M1 | Marco | Las barras de desplazamiento casi no se ven en modo oscuro | Media |
| M2 | Marco | El panel Programas de la derecha tiene una barra horizontal por 2 px de más | Baja |

---

## Esquema (pestaña 06 · Ecuación)

### E1 · Con zoom, el diagrama se corta a la derecha — Alta
- Con Ctrl + rueda, o con +, el diagrama pasa del 100 % al 169 %.
- El diagrama crece hacia la derecha, pero el display no tiene barra horizontal. Las tarjetas de la derecha («Valor presente · C17») quedan cortadas y no hay manera de llegar a ellas.
- Hacia abajo sí se puede bajar.

**Dónde.** `styles.css:510`: `.display.equation` tiene `overflow-y: auto`, y por eso el eje x queda en `hidden`. Así se corta lo que pasa del ancho.

**Arreglo.**
- Usar `overflow: auto` en los dos ejes, o un contenedor propio para el diagrama.
- La barra de arriba (`.display-strip`, sticky) sigue fija igual.

### E2 · Ctrl + rueda no mantiene el punto bajo el puntero — Alta
`useDiagramNav` calcula el desplazamiento para que lo que está bajo el puntero no se mueva. Como el display no puede desplazarse hacia los costados (E1), el `scrollLeft` queda en 0. Al pasar al 169 %, la primera tarjeta se corrió 292 px a la derecha y 61 px hacia abajo.

**Arreglo.** Sale solo al corregir E1. Hay que probarlo de nuevo después.

### E3 · Ventana aparte: el diagrama ampliado queda recortado — Alta
En la ventana aparte pasa lo mismo que en E1, y se suma un recorte más: `.dag-zoom` tiene `overflow: hidden` (`styles.css:656`). Al 285 % se ve solo una parte del diagrama. No hay barras, y arrastrar el fondo no lo mueve hacia los costados.

### E4 · Dos zonas con desplazamiento, una dentro de otra — Media
`.equation-dag` (`styles.css:513`) tiene su propio `overflow-x: auto`, dentro del display que también se desplaza. Hay dos barras posibles y la rueda no siempre mueve la que uno espera.

**Arreglo.** Una sola zona de desplazamiento: el display.

---

## La rueda sobre los gráficos (Lienzos y 3D)

### R1 · La rueda hace zoom en vez de bajar por el panel — Alta
Probé con la rueda a distintas alturas del panel.

| Panel | Dónde estaba el mouse | Resultado |
|---|---|---|
| Lienzos | Sobre el lienzo | El panel no se mueve |
| Lienzos | Sobre la lista de capas | El panel baja |
| 3D | En cualquier lugar | El panel no baja nunca: las vistas lo ocupan entero |
| Gráficos 2D | Sobre un gráfico | El panel baja: estos gráficos no atrapan la rueda |

El panel Gráficos de la izquierda (pestaña 09) no tiene dibujos que atrapen la rueda. Si te referías a otro panel, decime cuál y lo reviso.

**Dónde.**
- `CanvasPlot.tsx:437`: la rueda siempre hace zoom.
- La vista 3D: OrbitControls hace zoom con la rueda.
- La trayectoria del programa (`Trajectory.tsx:144`): lo mismo.

**Arreglo.** Hacer como el esquema y el editor de programas:
- la rueda sola desplaza el panel;
- Ctrl + rueda (o pellizcar) hace zoom;
- si se intenta hacer zoom sin Ctrl, un aviso corto: «Ctrl + rueda para acercar».

Así funcionan los mapas cuando están dentro de una página.

---

## Programa (Programas)

### P1 · A la derecha de la hoja, el editor queda en 223 px — Alta
El editor se abre a la derecha de la hoja, con el panel Programas abierto. El panel «Gráfico» del programa se lleva unos 340 px, así que el lienzo de los nodos queda en 223 px de ancho para un programa de 1.660 px.

Funciona, pero la barra horizontal es una franja mínima y cada nodo ocupa todo el ancho.

**Arreglo.** Por debajo de cierto ancho (por ejemplo, 520 px), que el «Gráfico» vaya abajo de los nodos y no al costado. El CSS ya lo hace en pantallas angostas (`styles.css:1870`), pero mira el ancho de la ventana, no el del display. Tiene que mirar el ancho del display (container query).

### P2 · + y − amplían desde la esquina de arriba a la izquierda — Media
Con + o −, el punto fijo es el borde de arriba a la izquierda (`usePinchZoom`, «the top-left corner for any other change of zoom»). Si estabas mirando un nodo del medio, al acercar se va hacia abajo a la derecha y hay que buscarlo con las barras. Por eso parece que el zoom «no funciona».

**Arreglo.** Con los botones, ampliar desde el centro de lo que se ve.

### P3 · «Ajustar» no baja del 75 % — Media
En la v4.34 puse un mínimo legible para que el editor no abriera ilegible (P2 de la revisión anterior). Pero con un programa grande, «Ajustar» se queda en 75 % y el programa no entra.

**Arreglo.**
- Al abrir, mantener el 75 % como mínimo.
- «Ajustar» debería mostrar todo, aunque quede chico: es lo que se le pide.

### P4 · Ctrl + rueda se corre un poco — Baja
Lo que está bajo el puntero se corre unos 15 px, y 45 px en la ventana aparte.

**Causa probable.** Varios saltos de la rueda llegan antes de que se redibuje, y cada uno calcula desde el zoom anterior.

**Arreglo.** Acumular los saltos en un `requestAnimationFrame`.

### P5 · Complejos con punto y cortados en los puertos — Media
- En «Fórmula mitad» y «triple» se lee «0.2626953» y «2.5761718», con punto y sin la parte imaginaria.
- Los números reales sí salen con coma («0,52539063»).

**Dónde.** `programs/sample.ts:37`: los complejos son texto y se cortan tal cual.

Es el mismo problema que O1 de la revisión anterior: cómo se muestran los complejos.

### P6 · El zoom queda guardado entre el lugar en la app y la ventana — Baja
Si el editor quedó al 196 %, la ventana aparte abre al 196 %. Sería mejor «Ajustar» al abrir la ventana, porque su tamaño es otro.

---

## Marco de los displays

### M1 · Las barras de desplazamiento casi no se ven — Media
En modo oscuro, la barra es gris oscura sobre el fondo del lienzo, y en el editor de programas tapa el punteado. Se nota recién al pasar el mouse. Eso explica, en parte, por qué cuesta encontrarlas.

**Dónde.** `styles.css:1061`: `--scroll-thumb` con la pista transparente.

**Arreglo.** Que las barras de los displays tengan más contraste y una pista visible.

### M2 · Barra horizontal de más en el panel Programas — Baja
El panel mide 440 px y su contenido 442 px. Aparece una barra horizontal abajo que no sirve para nada.

---

## Lo que anda bien
- El editor de programas se recorre hasta los bordes con las barras, con la rueda y con Mayús + rueda, en los tres lugares.
- «Volver a la app» y los botones del marco (abajo/derecha, fijar, ventana aparte, contraer) funcionan.
- No hubo errores en la consola.

## Orden sugerido
1. E1–E3: una sola zona de desplazamiento en el esquema, en los dos ejes.
2. R1: la rueda sola desplaza el panel; Ctrl + rueda hace zoom.
3. P1–P3: el gráfico va abajo cuando el display es angosto, + y − desde el centro, «Ajustar» sin mínimo.
4. El resto.
