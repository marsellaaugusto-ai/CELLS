# Para llevar a motor-esquemas

Este archivo tiene dos partes:

1. un informe de los cambios en los **puntos y las aureolas** (los puertos de las tarjetas), para llevarlos a la app original de los esquemas;
2. la **lista de cambios propuestos para el motor**.

Desde ahora Cells no cambia nada de lo que pertenece al motor: ni `src/vendor/motor-esquemas/` ni las clases `.me-*`. Cada cambio nuevo se anota acá y se lleva a `Mathster-a11y/motor-esquemas`. Después Cells copia la versión nueva del motor sin tocarla.

---

## 1. Informe: puntos y aureolas

### 1.1 Lo que ya estaba (diseño de referencia, sin cambios)

Viene de `docs/referencias/esquemas-en-dos-modos.html` y de `docs/instrucciones.md` («Van del punto (sale, lleno) al aro (llega, hueco), y los dos quedan centrados sobre el borde de la tarjeta»). En el motor está así desde el commit `70cfd1f`:

```css
.me-puertos { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 3; pointer-events: none; }
.me-pt { position: absolute; width: 11px; height: 11px; margin: -5.5px 0 0 -5.5px; border-radius: 50%;
         background: var(--me-lienzo); border: 2px solid var(--me-c); transition: opacity .15s; }
.me-pt.me-sale { background: var(--me-c); }                       /* punto: sale, lleno */
.me-plano .me-pt { border-radius: 1px; transform: rotate(45deg); width: 10px; height: 10px; margin: -5px 0 0 -5px; } /* rombo */
```

- **Punto (sale):** lleno, del color de la variable. Hay uno solo por nodo, aunque salgan varios cables (clave `s:<id>`).
- **Aro o aureola (llega):** hueco, con el fondo del lienzo y el borde del color de la variable que llega. Hay uno por cable que llega (clave `l:<tarjeta>:<de>`).
- **Centrados sobre el borde:** el margen negativo (la mitad del tamaño) pone el centro justo sobre el borde de la tarjeta.
- **Dónde va cada uno:**
  - Horizontal: la salida va a la altura del símbolo de salida (`.me-out`) y cada entrada a la altura de su fila (`.me-in[data-de]`).
  - Vertical: la salida va abajo, bajo el símbolo del resultado, y las entradas arriba.
  - Un dato tiene la salida en el centro de su borde derecho (horizontal) o de abajo (vertical).
- **Pieles:** en Circuito son redondos; en Plano técnico, rombos (un cuadrado girado 45°).
- **Foco:** con `.me-enfocado`, lo que no está activo se apaga con `opacity`. Por eso los puertos llevan `transition: opacity`.

### 1.2 Lo que cambió: puertos según el tipo (commit `49ef4c6`, rama `claude/objetos`, PR #2 del motor)

**Para qué:** distinguir de un vistazo si por un cable pasa un número, un vector o una matriz. El informe de esquemas lo pedía como «puertos según el tipo», con la idea de los editores de nodos que distinguen el tipo por la forma del enchufe.

**API.** `DefDato` y `DefTarjeta` aceptan dos campos opcionales nuevos. Sin ellos, todo queda como antes.

```ts
tipo?: 'escalar' | 'vector' | 'matriz';   // por defecto 'escalar'
dim?: string;                              // «n = 7», «[6×6]»: se escribe en sus cables
```

**Regla:** el tipo es el **del nodo de donde sale el cable**. Sus dos puntas llevan esa forma: el punto que sale y la aureola que llega a la tarjeta que lo usa.

**Código (en `dibujar`, `esquema.ts`):** cada puerto guarda también su tipo y suma una clase.

```ts
const tipoDe = (id: string): TipoValor => defT.get(id)?.tipo ?? defD.get(id)?.tipo ?? 'escalar';
// …
puntos.set(`s:${de}`,      { p: o, c: cl(colorDe(de)), sale: true,  t: tipoDe(de) });
puntos.set(`l:${a}:${de}`, { p: l, c: cl(colorDe(de)), sale: false, t: tipoDe(de) });
// …
i.className = `me-pt ${c}${sale ? ' me-sale' : ''}${t === 'escalar' ? '' : ` me-pt-${t}`}`;
```

**CSS nuevo:**

```css
/* vector: una barra redondeada, a lo largo del cable (acostada en horizontal, parada en vertical) */
.me-pt.me-pt-vector { width: 15px; height: 8px; margin: -4px 0 0 -7.5px; border-radius: 4px; transform: none; }
.me-mv .me-pt.me-pt-vector { width: 8px; height: 15px; margin: -7.5px 0 0 -4px; }
/* matriz: un cuadrado */
.me-pt.me-pt-matriz { width: 11px; height: 11px; margin: -5.5px 0 0 -5.5px; border-radius: 1px; transform: none; }
```

| | Escalar | Vector | Matriz |
|---|---|---|---|
| Circuito | ● círculo 11 px | ▬ barra 15 × 8 px | ■ cuadrado 11 px |
| Plano técnico | ◆ rombo 10 px | ▬ barra (sin girar) | ■ cuadrado (sin girar) |
| Sale | lleno | lleno | lleno |
| Llega (aureola) | hueco | hueco | hueco |

- `transform: none` hace falta para que en Plano técnico la barra y el cuadrado no hereden el giro de 45° del rombo.
- **Diferencia con el plan del informe.** El informe decía «escalar ●, vector ◆, matriz ■». Pero en Plano técnico el escalar ya es un rombo, así que un vector ◆ no se distinguiría. Por eso el vector es una barra, en las dos pieles.

**Lo que va junto (cables del mismo tipo):**

```css
.me-cable.me-t-vector { stroke-width: 3; }
.me-cable.me-t-matriz { stroke-width: 4.2; }
.me-enfocado .me-cable.me-activo.me-t-vector { stroke-width: 3.6; }
.me-enfocado .me-cable.me-activo.me-t-matriz { stroke-width: 4.8; }
.me-rotulo { font: 500 10.5px 'IBM Plex Mono', ui-monospace, monospace; fill: var(--me-c); paint-order: stroke;
             stroke: var(--me-lienzo); stroke-width: 3px; text-anchor: middle; }   /* la dim al medio del cable */
.me-enfocado .me-rotulo { opacity: .35; }
```

### 1.3 Lo que cambió: puertos de los cables de vuelta (mismo commit, más `45676f9`)

- Un cable que cierra un ciclo (un cálculo iterativo) ya no rompe el acomodo: se dibuja aparte, punteado (`.me-cable.me-vuelta`), y da la vuelta por debajo de todo lo que está entre sus puntas.
- Sus dos puntas usan los **mismos puertos** que un cable común: el punto de salida del nodo (comparte la clave `s:<id>`, así que no se duplica) y una aureola propia en la entrada de la tarjeta que lo usa.
- La entrada mantiene su fila en el orden de la ecuación, aunque el cable venga de una tarjeta que está más adelante.

### 1.4 En Cells

- Cells no pisa ningún estilo de `.me-pt` ni de `.me-puertos`.
- Lo único que hace con los puertos está en `exportDiagrams.ts`: al exportar **una sola tarjeta**, saca `.me-cables, .me-puertos` de la imagen, para que no queden puntos sueltos sin su cable.

### 1.5 Problemas que se vieron (también van en la lista de abajo)

- **Vector en una tarjeta con su propio modo:** la orientación de la barra sigue la del esquema entero (`.me-mv` en el lienzo), no la de la tarjeta. En una tarjeta vertical dentro de un esquema horizontal (clic derecho → «Pasar a vertical»), la barra de entrada queda acostada sobre un borde horizontal. Habría que poner la clase según `modoDe(id)` de la tarjeta que recibe.
- **Etiqueta de dimensión sobre el puerto:** con cables cortos, el rótulo «n = 3» cae cerca de la aureola de llegada y la tapa un poco (se ve en la captura de Cells). Conviene correrlo hacia la salida (por ejemplo, al 40 % del largo) o saltearlo si el cable mide menos de 80 px.

---

## 2. Lista de cambios propuestos para el motor

Están en orden de prioridad para la etapa 4 («Para enseñar»). Los que dicen **«ya escrito»** están en la rama `claude/ensenar` de motor-esquemas (commit `320b4ae`, sin PR). Son una propuesta: se puede tomar entera, por partes o descartar.

1. **Deslizador oscilante (y LFO).** *Ya escrito:* `src/oscilador.ts`, con 6 pruebas.
   - Modos: ida y vuelta (triangular), repetir (diente de sierra), una vez y onda (seno).
   - Arranca desde el valor de ahora, sin salto (`faseDe`). Cambia de velocidad sin saltar (`ponerPeriodo`). Redondea al paso del dato.
   - `crearOscilador(valorDato, { periodo, modo, min?, max? }, alTerminar?)` llama a `alCambiar(x, false)` en cada cuadro y a `alCambiar(x, true)` al parar.
   - El demo tiene «▶ Animar H» con el modo para elegir.
2. **Tarjetas plegadas.** *Ya escrito.* `plegar(id, si?)`, `plegadas`, las opciones `plegadas`/`alPlegar`, doble clic en el título y «Plegar (solo el título)» / «Desplegar» en el menú. La plegada queda en una fila: entradas, título con ▸ y salida.
3. **Vecinos directos.** *Ya escrito.* `vecinos(id) → { usa, loUsan }`, para el «detalle de la cuenta» (de qué depende y qué la usa).
4. **Rango editable de un dato.** `ValorDato` tiene `min`, `max` y `paso` fijos. Propuesta: `ponerRango(id, { min, max, paso })`, que actualice también `aria-valuemin`/`aria-valuemax`.
5. **Escribir un valor (teclado numérico en tablet).** Al tocar un dato sin arrastrarlo, el motor puede abrir un campo chico con `inputmode="decimal"` sobre la píldora. Enter llama a `alCambiar(x, true)` y Esc cierra. Hoy `alTocar(id)` no dice dónde ni con qué se tocó, así que quien usa el motor no puede ubicar el campo; otra opción es pasar el elemento a `alTocar(id, el)`.
6. **Mover a mano sin recrear el esquema.** `mover` se elige al crear el esquema. Propuesta: `ponerMover(b)` y `volverAlAcomodo()` (vacía `movidas` y reacomoda), para el botón «Acomodo automático».
7. **Marcos con nombre editables.** Los grupos ya se dibujan con su nombre. Falta renombrarlos (doble clic en el nombre → campo) y un `alRenombrarGrupo`.
8. **Exportar a SVG desde el motor.** `aSvg(esq)`: los cables y puertos ya son SVG y las tarjetas van en `<foreignObject>`, con los estilos de `esquema.css`. Cells hoy rasteriza por su cuenta (`snapshot.ts`).
9. **Puertos de vector según el modo de cada tarjeta** (ver 1.5).
10. **Rótulo de dimensión lejos de la aureola** (ver 1.5).
11. **Casos y tabla, con los datos de quien usa el motor.** Las tarjetas ya están en `objetos.ts`. Para que Cells las use, alcanza con que `casos()` acepte el valor de cada condición desde afuera (ya lo hace con `cumple`). Lo que falta en Cells es calcular qué rama vale y qué fila eligió BUSCARV; eso es de Cells, no del motor.

### Lo que Cells hizo por su cuenta con lo que el motor ya ofrece (v4.33)

Para que quede registrado qué podría pasar al motor más adelante:

- **Probar otro valor y cambiar el rango** de un dato: un formulario de Cells (`ValueForm.tsx`) abierto desde el menú del dato, o tocándolo en una tablet (`alTocar` del dato). El rango se aplica al volver a montar el esquema, con `ValorDato.min/max/paso`. Con los puntos 4 y 5 de la lista, el motor lo haría sin volver a montar.
- **Mover tarjetas:** usa `mover`, `posiciones` y `alMover`. Al prenderlo o apagarlo, el esquema se vuelve a montar (punto 6).
- **Detalle de la cuenta:** Cells lo arma con su propio modelo (`cardDetail.ts`), sin `vecinos` (punto 3).
- **SVG:** Cells lo arma con su copia en `<foreignObject>` (`snapshot.ts`, `svgOf`) (punto 8).

### Estilos de Cells sobre clases del motor (para revisar al copiar)

En `src/polish.css`, Cells cambia la letra de algunas clases del motor:

- `.cm-esquema .me-obj .me-grilla td { font-family: var(--mono) }`: la letra monoespaciada de Cells en las grillas de matriz;
- `.cm-esquema .katex`, `.me-in .katex` y `.me-out .katex`: el tamaño de KaTeX dentro de las tarjetas.

Son ajustes de la piel de Cells. Si el motor tuviera una variable para la letra de los números (`--me-mono`), Cells la pondría sin tocar clases `.me-*`.

## Para el motor nuevo (main, `feb66ad`), copiado en Cells en la v4.37

Cells copió el `src/` del main del motor (sin las pruebas) a `src/vendor/motor-esquemas-2` y lo usa,
con el adaptador `escenaDesdeCells` y el parche de `docs/cells-parche`, para el «Esquema nuevo».
Se prende desde «⋯» en la barra del esquema. Las pieles son R2 y R3; la R4 queda para los nodos de
Programas: «Ver en R4» dibuja el programa con el motor (`src/programs/motorScene.ts` lo traduce a una escena) y la edición sigue en el lienzo de Cells. El esquema de siempre (la copia vieja en
`src/vendor/motor-esquemas`) sigue siendo el que se ve por defecto y el que dibuja Zona, Hoja y Libro.

El pedido completo para el repositorio del motor, listo para pegar, está en [prompt-motor-esquemas.md](prompt-motor-esquemas.md). Lo que haría falta para que el esquema nuevo reemplace al viejo:

1. **Elegir qué pieles ofrece el panel «Personalizar».** Por ejemplo, `pieles: ['r2', 'r3']` en `OpcionesEscena`. Hoy el panel también ofrece R4: si se la elige, se ve hasta que Cells vuelve a dibujar el esquema con la piel de su barra.
2. **Acercar y alejar.** Cells tiene botones de zoom y Ctrl + rueda. Al motor le falta un `escala` (o `configurar({ escala })`) que agrande el esquema y vuelva a medir los cables. La app usa CSS `zoom`, así que el motor también tendría que medir bien dentro de un `zoom`.
3. **Un solo lugar que se desplace.** `.esc` tiene `overflow: auto` propio. Dentro del panel de Cells, que ya se desplaza, quedan dos barras. Haría falta una opción para que el esquema tome su tamaño natural y deje el desplazamiento a quien lo contiene.
4. **Lugares para gráficos chicos.** El esquema viejo deja en cada dato y en cada resultado un lugar (`cm-spark`) para que Cells dibuje cómo cambia el resultado. El motor nuevo tiene `grafico` por tarjeta, pero no un lugar chico junto al valor.
5. **Rangos grandes con sus valores.** `escenaDesdeCells` escribe un rango grande como un símbolo con índice. El esquema viejo lo muestra como una píldora de vector o de matriz, con barras o con un mapa de calor (`pildoraVector`, `pildoraMatriz`). Con `valor` como lista ya se podría: falta que el adaptador lea los valores del rango (por ejemplo, un `valoresRango(hoja, desde, hasta)` en `EsquemaCells`).
6. **Mover tarjetas y guardar dónde quedaron** (`mover`, `posiciones`, `alMover` del motor viejo).
7. **Avisar cuando terminó de dibujar** (una promesa `listo`). Cells la necesita para exportar el esquema como imagen y para sus pruebas.
8. **Niveles Zona, Hoja y Libro.** Hoy los dibuja Cells con la copia vieja (`levelMount.ts`, tarjetas `objetos.ts`). Haría falta algo como `crearTarjeta` para un bloque (un título, un resumen y las entradas y salidas), en las pieles nuevas.
