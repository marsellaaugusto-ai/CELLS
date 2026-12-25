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

> **Hecho.** El motor agregó todo lo de esta lista (main `d515caf`), y Cells ya lo usa: ver la sección siguiente.

Cells copió el `src/` del main del motor (sin las pruebas) a `src/vendor/motor-esquemas` y lo usa,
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

## Cells en el motor nuevo (main `d515caf`), v4.38

Cells dejó la copia vieja del motor. `src/vendor/motor-esquemas` es ahora el `src/` del main
`d515caf` (sin las pruebas), sin tocar. Capturas en [capturas/motor-nuevo](capturas/motor-nuevo).

### Qué usa Cells

- **Esquema de una fórmula (R2 y R3):**
  - `escenaDesdeCells` con las celdas del DAG de Cells: `src/equations/motor.ts`. Usa `separador: ';'`, `valoresRango`, `nombres` solo con «Como en la planilla», `hallazgos` y `verifica`.
  - `crearEscena` con `pieles: ['r2', 'r3']`, `desplazar: false`, `recalcular: false`, `chispa`, `mover`/`alMover`, `plegadas`/`alPlegar`, `alIrACelda` y `alCambiarConfig`.
  - Lo elegido en «Personalizar» se guarda en el libro (`Workbook.esquema`, edición `esquema`). El zoom queda en el navegador.
- **Zoom:** los botones de Cells llaman a `ponerZoom` y «Ajustar» llama a `ajustarVista`. Ctrl + rueda lo hace el motor, y Cells sigue su zoom con `alCambiarConfig`. Se sacó el arreglo que anulaba el `zoom` de la app: el motor ya mide bien adentro.
- **Datos que se arrastran:**
  - Tienen `ajuste` (el rango del dato o el que escribió la persona).
  - Mientras se arrastra, Cells recalcula con su DAG y llama a `ponerValores` y `ponerEstado`.
  - Con `fin`, escribe el número en la celda con una edición del libro.
- **Exportar:** espera `escena.listo`. Para una sola tarjeta oculta `.esc-cables` y `.esc-puertos`.
- **Niveles Zona, Hoja y Libro:** tarjetas con `bloque` (`src/equations/levelMount.ts`). Las fórmulas de una zona son tarjetas comunes con su árbol (`nodoDesdeCells`).
- **Matriz entera:** una tarjeta con la matriz como valor y sus matrices de entrada como datos (`matrixMount.ts`).
- **Programas, «Ver en R4»:** `src/programs/motorScene.ts`, sin disfraces:
  - Entrada y Valor son `Dato`.
  - Fórmula es una tarjeta. Por tramos es una tarjeta con `casos` y `rama`. Alto es una tarjeta con `alto`.
  - Iterar es un marco con `estados`, `condicion`, `maximo`, `resultado` y `traza`, y con `salidas` cuando se usan las vueltas, el motivo o el historial. Para cada es un marco con `lista` y `resultados`.
  - El número de vuelta k es `vueltaActual`. El elemento y la posición son `elementoDe` y `posicionDe`. Un marco dentro de otro va en sus `tarjetas`.
  - Las salidas del programa son `DatosEscena.salidas`. Las posiciones del lienzo de Cells van en `posiciones`, y `mover`/`alMover` guarda en el programa lo que se mueve en R4.

### Problemas encontrados

Los 9 (ciclos, dibujarse sola, marcos que crecen, ecuaciones anchas, resultados de Para cada, `data-n`,
sumatorias, funciones de cálculo y trazo por color) están resueltos en el main `6f1ec92`. Ver la sección que sigue.

### El editor de nodos del motor (`crearEditor`) frente al de Cells

Cells no reemplazó su editor de Programas. Lo que le falta al editor del motor para hacer lo mismo:

1. **Fórmulas de la hoja.** El editor del motor lee expresiones propias (`leerFormula`: «y = 2x + 1»). Cells usa las fórmulas de la hoja, con sus funciones en español (SI, RESIDUO, IM.REAL…), los números complejos y los otros programas del libro como funciones. Haría falta que el editor reciba un lector y un calculador de afuera.
2. **Entradas del programa.** Cells distingue las Entradas (los argumentos de la función, en orden, con su valor de prueba) de los Valores fijos. `Programa` solo tiene datos y `prueba` por nombre.
3. **Por tramos.** No hay un nodo de casos con sus condiciones y su «si no». Habría que escribirlo como una fórmula con SI.
4. **Posiciones.** `Programa` no guarda dónde está cada nodo. Cells guarda las del lienzo y las comparte con la vista R4.
5. **Nombre y descripción de la función** (COLLATZ, «qué hace»), con que se usa desde la hoja.
6. **Cálculo exacto** (fracciones, sin redondear) y **detección de ciclos** de los estados, con el motivo de la parada.
7. **Gráfico de trayectorias**, comparar valores de inicio y «A la hoja», que escribe las columnas vivas.
8. **Plantillas** (programas de ejemplo para empezar).

Con 1, 2 y 4 se podría probar `crearEditor` detrás de una opción y traducir con `programaAJSON` / `programaDesdeJSON`.

Los puntos 1 a 5 están en el main `6f1ec92`. Ver «El editor de nodos con el cálculo de Cells», más abajo.

## Cells con el main `6f1ec92`, v4.39

`src/vendor/motor-esquemas` es el `src/` del main `6f1ec92` (sin las pruebas), sin tocar. Capturas,
con la app al 80 % y al 90 %, en [capturas/motor-nuevo-2](capturas/motor-nuevo-2).

### Qué sacó y qué usa ahora Cells

- **Ciclos:** se fue `breakCycles`. Las celdas en ciclo van tal cual, y el motor dibuja la vuelta con «↻ iterativo».
- **Dibujarse sola:** se fueron las esperas de `listo` al montar. Quedan la de exportar y la que ubica los gráficos chicos.
- **Datos:** se buscan por `data-n`.
- **Posiciones:** solo se guardan las que se mueven a mano (`alMover`). `alAcomodar` no hizo falta.
- **DERIVADA, DERIVAR, INTEGRAR y EVALUAR:** con `funcionesAparte`, la función va en su tarjeta f(x) = …, también cuando está escrita en otra celda. Cells traduce las llamadas al orden del motor (`src/equations/analyticCalls.ts`, ver el punto 1).
- **Programa llamado desde una celda** (`=COLLATZ(A1)`): «Ver COLLATZ por dentro», en el menú de su tarjeta, lo abre con la corrida de esa celda (faceta `grupo` y `abiertos`; `src/equations/programGroups.ts`).
- **Un trazo por color:** se elige en «Personalizar» y se guarda en el libro con el resto.
- **Disposición del núcleo en Python:** no se usa. Cells no tiene nada que corra en un servidor; exporta desde el navegador.

### Para arreglar o agregar en el motor

1. **Los argumentos de las funciones de cálculo no son los de Cells** (`adaptadores/cells.ts`, `nodoDesdeCells`).
   - `parseFormula` da los nombres en inglés (`NDERIV`, `DERIVATIVE`, `INTEGRATE`, `EVALEXPR`), que no están en `EN_CASTELLANO`: sin traducir, se lee «integrate(f; a; x₀)».
   - El orden es otro: en Cells la variable va al final y es opcional.

   | En Cells | En el motor |
   | --- | --- |
   | `DERIVAR(f; x₀; [orden]; [variable])`, la derivada en un punto | `DERIVADA(f; x; x₀)` |
   | `DERIVADA(f; [orden]; [variable])`, la derivada escrita | `DERIVAR(f; x)` |
   | `INTEGRAR(f; desde; hasta; [variable])` | `INTEGRAR(f; x; a; b)` |
   | `EVALUAR(f; x₀; [variable])` | `EVALUAR(f; x; x₀)` |

   Propuesta: que el adaptador lea estas cuatro como las escribe Cells.
2. **Derivadas de orden 2 o más.** No tienen notación (d²/dx², f″(x₀)): Cells las deja con su nombre.
3. **Límites infinitos.** `"-inf"` e `"inf"` son textos en Cells. Cells los pasa como −∞ y ∞; convendría que los lea el adaptador.
4. **Espacio antes de una función.** «x sen(x)» se dibuja «xsen(x)». Captura: `integrar-90.png`.
5. **El rótulo «↻ iterativo» se pisa con un cable.** Pasa si otro cable va por abajo, junto a la vuelta: en R2 el rótulo queda encima del cable; en R3 el cable y la vuelta corren casi pegados. Capturas: `iterativo-R2-dark-80.png`, `iterativo-R3-light-90.png`.
6. **Un grupo con `posiciones` en un esquema vertical.** Las posiciones dadas son de un lienzo horizontal, y los cables de adentro se tuercen. Cells no las pasa. Propuesta: que un grupo las ignore cuando el esquema va en vertical.
7. **Abrir y cerrar un programa sin volver a montar.** `abiertos` es solo inicial, y el menú de Cells reemplaza al del motor. Falta `escena.abrir(id, si?)`, y un aviso `alAbrir(ids)`, como `plegar` y `alPlegar`.
8. **`FacetaGrupo` no se exporta** en `src/index.ts`.

### El editor de nodos con el cálculo de Cells

Cells no tiene el editor del motor detrás de una opción. Se probó aparte, con `aEscena(programa, {}, formato, { leer, calcular })`:

- **Anda:** Collatz con `SI(ES.PAR(n); n/2; 3*n+1)` y un Alto da las 111 vueltas de 27; una fórmula con complejos da 54 + 2i; y `COLLATZ(n; "pasos")`, otro programa llamado como función, da 111. No se probó la edición en pantalla.
- **Falta, frente al editor de Cells:**
  1. Valores que no son un número, un complejo ni una lista: `ValorCalculo` no tiene matriz, texto ni VERDADERO/FALSO, que en Cells viajan por los cables.
  2. Una forma corta de escribir `leer`. Hay que armar una `LecturaFormula` entera a mano. Alcanzaría con una ayuda que reciba el nombre, el árbol dibujable y las variables.
  3. Exportar `CalculoDeAfuera`, `LecturaFormula` y `ValorCalculo` en `src/index.ts`.
  4. El cálculo exacto con fracciones y la parada por ciclo de los estados.
  5. El gráfico de trayectorias, comparar valores de inicio, «A la hoja» y las plantillas. Son de Cells: el editor tendría que dejarles un lugar.
