# Informe: el Esquema de ecuaciones (pestaña 06) y el motor de esquemas

> **Versión 2 (20/12/2026)**, entregada aparte como PDF con figuras (no está en el repositorio porque usa capturas y datos de un libro privado de la persona usuaria). Suma las decisiones de la persona usuaria, la jerarquía de lo general a lo particular, las matrices formadas por muchas celdas y el caso de estudio de un libro real (torre de 7 hojas y 4.081 fórmulas). Abajo, el resumen de lo nuevo; después, la versión 1 completa.

## Versión 2: lo nuevo

### Decisiones
| Pregunta | Respuesta |
|---|---|
| Notación de libro o de planilla | Un interruptor («Como en el libro / Como en la planilla») |
| Cambiar datos desde el esquema | Por ahora, solo desde las celdas (arrastrar en el esquema es una prueba y no escribe la celda); no se descarta para más adelante |
| Dónde se guardan los acomodos | En el navegador (`localStorage`), lo más simple posible |
| Motor compartido | Sí: las piezas nuevas se hacen en `motor-esquemas` y Cells y Tower copian esa versión |

### Jerarquía (lo más importante)
- **Cinco niveles**, como un fractal con zoom semántico (Pad++, Bederson y Hollan; «vista general, zoom y filtro, detalle a pedido», Shneiderman):
  1. **Libro:** una tarjeta por hoja; los cables son las referencias entre hojas.
  2. **Hoja:** zonas (marcos con nombre).
  3. **Zona:** sus bloques, es decir, las fórmulas copiadas, cada una dibujada una vez con índice.
  4. **Bloque:** la fórmula con índice y sus vectores.
  5. **Celda:** la cuenta con números.
- **Se navega** con el zoom (pasado un umbral, una tarjeta se abre en las del nivel de abajo), con doble toque y con una ruta arriba del esquema: Libro › viento › Presiones de diseño › P5:P58 › P53.
- **Alcance:** es un eje aparte (libro, hoja completa, selección o celda), según qué se elige en la hoja.
- **Jerarquías que se cruzan con los niveles:**
  - de cálculo: de los resultados finales (celdas que nadie usa) a los datos;
  - algebraica: matriz → fila o columna → elemento;
  - didáctica: capítulos propuestos desde los títulos de la hoja.
- **Se arma con código, sin dibujar a mano.** Las piezas son las referencias entre hojas, `copiedBlock` (la «localidad tabular» de TACO), las zonas (separadas por filas vacías, títulos o cadenas de cálculo), los resultados y los datos. Conviene poder corregir los nombres de las zonas y los bloques 2D que juntan variables distintas.

### Matrices formadas por muchas celdas
| Qué se elige en la hoja | Qué muestra el esquema |
|---|---|
| El rango de una matriz (o una celda + «Toda la matriz») | **A.** La matriz como objeto, con una píldora de matriz y su dimensión en los cables |
| Una celda de una matriz | **B.** El elemento (K₂,₃ = Σₖ A₂,ₖ Bₖ,₃), con la fila y la columna de origen resaltadas y su lugar en K |
| Una celda de una matriz armada celda por celda | Su fórmula, y la matriz a la que pertenece con la fórmula que la usa entera |
| Una celda de un bloque 2D copiado | **C.** La regla (estencil) con los vecinos marcados, y ↻ si es iterativo |

Cómo se reconoce cada caso:
- **Fórmula matricial:** `spills`.
- **Matriz armada celda por celda:** un rango que alguna fórmula lee entero en un argumento de matriz.
- **Bloque 2D:** `copiedBlock` con índice en filas y columnas, con una regla nueva: **las columnas con encabezados distintos son variables distintas**.

### Caso de estudio: el libro de la torre
**Estructura:** 7 hojas, 4.081 fórmulas, 146 bloques copiados y 547 fórmulas sueltas. La hoja «viento» (871 fórmulas) entra en 11 tarjetas. Las hojas de rototraslación (~180 fórmulas sueltas cada una) necesitan el nivel zona.

**Verificación contra Excel:** 4.081 de 4.081 fórmulas dan el mismo valor que guardó Excel (tolerancia relativa 1e-9), y ninguna usó el valor de Excel como respaldo.

**Arreglos que salieron del libro:**
1. `C5:G55` (V, K_d, I, z_g, α copiados hacia abajo) aparece como una sola matriz `[C5:G55]_{i,j}`: separar por columna, y mostrar como escalar «copiado en n pisos» si todos sus valores son iguales.
2. La unidad «ton/m2» se lee como el símbolo `t_on`: no tomar unidades conocidas como símbolo.
3. Aparece el índice doble `W_{i,i}`: si el encabezado ya termina en i (Wi, Qi, Mi), no agregar otro índice.
4. Una referencia a otra hoja con desplazamiento (`i+1`) debería decir de qué hoja viene.
5. Los títulos de las tarjetas son muy largos (encabezados de tres renglones).
6. Las filas de pisos sin uso dan 0: avisarlo y proponer la primera fila con datos.
7. Comparar la fórmula escrita en el encabezado (`Kz=2,01(Z/Zg)2/a`) con la fórmula real.

### Plan reordenado
1. Base de la pestaña 06.
2. **Jerarquía** (niveles, zonas, ruta, zoom semántico, grupos que se abren, cables agregados, vistas de matrices, arreglos del libro).
3. Registro de notación con las dos escrituras.
4. Objetos algebraicos en el motor.
5. Para enseñar (deslizador oscilante, detalle, acomodos en el navegador).
6. Verificación contra Excel en la app.

Elementos nuevos para el motor: J1 tarjeta de grupo que se abre, J2 zoom semántico, J3 cables agregados. Para Cells: J4 ruta y J5 zonas automáticas.

---

# Versión 1 (19/12/2026)

Cells v4.27 · 19/12/2026 · revisión del Esquema, de cómo se escriben las funciones, de la pestaña 06 Ecuación, de lo que le falta al motor `motor-esquemas` y de cómo verificar un libro completo.

**Objetivo del Esquema.** Mostrar cómo se relacionan las celdas, las ecuaciones y los objetos algebraicos de la planilla (rangos, matrices, bloques copiados, funciones de cálculo), con nombres o con direcciones de celda. Sirve para enseñar y para verificar que la planilla funciona como sistema de cálculo, como los esquemas de ecuaciones de Tower for College.

---

## 0. Resumen

1. **El esquema vacío de las capturas era un error del zoom, y ya está arreglado** (sección 1). Con el zoom del esquema distinto de 100 %, si al abrir la pestaña 06 la celda elegida no tenía fórmula, el recuadro quedaba con 0 px de alto y el esquema, aunque se dibujaba, no se veía. Lo arregla el commit de este informe, con una e2e que lo cubre. No está publicado todavía: falta integrarlo a `main`.
2. **El mayor problema es cómo se escriben las funciones** (sección 3). De los 519 nombres de función en español (algunos son sinónimos), solo 88 funciones tienen notación matemática propia. Además SUMA se dibuja como Σ y las 4 funciones de cálculo se despliegan en un nodo. Las demás se ven como texto genérico, `SENO(θ)` o `Y(…)`. En los 26 ejemplos aparecen **1.911 llamadas genéricas**. Las más frecuentes son `Y` (406), `ES.PRIMO` (260), `ES.IMPAR` (200), `SI.ERROR` (162), `SENO` (161), `O` (110), `COS` (66), `PROMEDIO`, `MAX` y `MIN`.
3. **La pestaña 06 tiene controles sueltos o duplicados y le faltan otros**, que Tower ya tiene (sección 4). Faltan nombres o celdas, dirección (de dónde viene o a dónde va), «que entre todo», el detalle de la cuenta elegida, mostrar los números en vez de los símbolos, mover y guardar acomodos, y un mapa del libro entero.
4. **Al motor le faltan piezas para objetos algebraicos y para enseñar** (sección 5). La lista tiene 24 elementos: el deslizador oscilante, la píldora de matriz, la de rango o vector, las dimensiones en los cables, la tarjeta de casos (SI), el bucle iterativo, los marcos que se pliegan y un minimapa, entre otros.
5. **Un Excel importado se puede verificar entero** (sección 6). Cells ya guarda el valor que calculó Excel en cada celda (`cell.cached`), pero no lo compara con el suyo. Una «Verificación contra Excel» daría el porcentaje que coincide, la lista de diferencias y su marca en el esquema.
6. **Hay un plan por etapas** (sección 8), con lo que va en Cells y lo que va en `motor-esquemas`, que también usa Tower.

---

## 1. El esquema vacío de las capturas (resuelto)

**Qué se veía.** Ejemplo «Cálculo», celdas B38 y B17, en la tablet: la barra del esquema y el texto de ayuda aparecían, pero no había ni tarjetas ni barra de pieles.

**Causa.** `EquationView` dibuja el esquema a 100 % y lo escala con `transform: scale(zoom)`. Para que el recuadro tome la altura escalada, mide la altura del dibujo con un `ResizeObserver`. Ese observador se enganchaba una sola vez, cuando aparecía el componente. Si en ese momento la celda no tenía fórmula, el recuadro todavía no existía y el observador quedaba sin enganchar. Con un zoom distinto de 100 % el recuadro tomaba `height: 0px` y, como tiene `overflow: hidden`, no se veía nada. Con zoom de 100 % no hay escala y el error no se nota. Por eso aparece con el 55 % que tenías guardado.

**Arreglo.** El observador se vuelve a enganchar cada vez que aparece el recuadro (`src/components/EquationView.tsx`). La e2e `e2e/esquema.spec.ts` («con el zoom del esquema achicado…») falla sin el arreglo y pasa con él.

**Lo que no es la causa:**
- la tablet: con emulación de iPad y de Galaxy Tab el esquema se dibuja;
- la versión publicada: la compilación de producción se dibuja igual;
- la caché: el service worker pide primero a la red.

---

## 2. Qué dibuja hoy el Esquema

**Medición.** Un script local recorre todas las fórmulas de los 26 ejemplos, arma su esquema con `buildDag` y `motorModel` y valida cada ecuación con KaTeX. Resultados:

| Medida | Valor | Lectura |
|---|---|---|
| Fórmulas | 7.627 | todas dan un esquema |
| Tarjetas distintas | 7.583 | |
| Errores de KaTeX | 0 | la notación nunca rompe el dibujo |
| Llamadas que quedan como texto genérico | 1.911 | sección 3 |
| Tarjetas con un rango escrito como texto (`E2:E8`) | 191 | el rango no es un objeto: falta la píldora de rango o vector |
| Esquemas que pierden un cable por un bucle | 141 | placas, cavidad, Euler… El cable que cierra el bucle se omite y no se avisa |
| Tarjetas con una ecuación muy larga (más de 400 caracteres de TeX) | 122 | hace falta plegar, cortar en renglones o resumir |
| Funciones de cálculo desplegadas en un nodo f(x) | 18 | anda; falta para DERIVADA.PARCIAL, INTEGRAR.DATOS y SUAVIZAR |

**Ejemplos con más texto genérico:** zeta (801 llamadas), números (304), hidrógeno (251), 3D (183), cálculo exacto (125), puente (115), finanzas (40), cálculo (21).

**Lo que ya anda bien:**
- un bloque copiado se dibuja como una sola tarjeta con índices (`T_i = T_{i-1} + …`);
- una matriz que desborda es una tarjeta;
- los nombres salen de los encabezados y del diccionario;
- un dato se arrastra y todo se recalcula;
- las funciones de cálculo se despliegan;
- se exporta a PNG y PDF, uno por uno o en lote con un resumen de verificación.

---

## 3. Las funciones de la app y su notación en el esquema

### 3.1 El problema

`formulaTex` (`src/notation/tex.ts`) tiene un `switch` con 88 funciones. Todas las demás caen en el genérico `\operatorname{NOMBRE}(args)`. Además:

- **Se escriben en mayúsculas de planilla.** `SENO(θ)` no es lo que escribe un estudiante, que escribe sen θ. Se ve en la barra de Notación de tus capturas.
- **Las funciones lógicas no se distinguen.** `Y(a>0; b<1)` debería ser `a > 0 ∧ b < 1`, y `SI.ERROR(x; 0)` debería ser un caso.
- **Las funciones de rango no muestran su rango como objeto.** `PROMEDIO(E2:E8)` debería verse como x̄ o como (1/n) Σ xᵢ, con el rango como píldora de vector.
- **Las búsquedas no se leen como tabla.** BUSCARV, INDICE, COINCIDIR y ELEGIR deberían verse como «tabla → fila elegida», con la tabla como objeto.
- **No hay una tabla única.** La misma función se escribe en tres lugares:
  - la barra de Notación;
  - el esquema;
  - el motor, en la notación propia `[id]`, `^{}`, `/`, `√{}`.

### 3.2 Propuesta: un registro de notación único

Un módulo puro, `src/notation/registry.ts`, con una entrada por función:

```ts
{
  name: 'SIN',                      // nombre del motor de cálculo
  kind: 'función' | 'operador' | 'agregado' | 'lógica' | 'búsqueda' | 'matriz' | 'texto' | 'cálculo' | 'finanzas' | 'estadística',
  tex: (args) => '\\operatorname{sen} {a0}',   // cómo se escribe
  motor?: (args) => 'sen([a0])',               // en la notación del motor (para Tower u otras apps)
  card?: 'casos' | 'tabla' | 'sumatoria' | 'control' | 'función-desplegada',  // tarjeta especial
  ranges?: number[],                // argumentos que son rangos o vectores (píldora de rango)
  matrices?: number[],              // argumentos que son matrices (píldora de matriz)
  help?: string,                    // el nombre largo, para el glosario
}
```

Lo usarían la barra de Notación, el esquema, la exportación y el glosario. Una prueba recorrería `SPANISH_FUNCTIONS` y fallaría si una función nueva no tiene entrada, aunque sea `kind: 'función'` con su nombre en minúsculas. Así la regla 3 de CLAUDE.md («una función nueva necesita cuatro lugares») pasa a tener cinco y queda vigilada.

### 3.3 Prioridades, por frecuencia en los ejemplos y en planillas de cátedra

| Grupo | Funciones | Notación propuesta |
|---|---|---|
| Trigonométricas y logaritmos | SENO, COS, TAN, ASENO, ACOS, ATAN, ATAN2, SENOH…, LN, LOG, LOG10, GRADOS, RADIANES | sen θ, cos θ, ln x, log₁₀ x, θ·180/π |
| Lógica | Y, O, NO, XO, SI.ERROR, SI.CONJUNTO, CAMBIAR | ∧, ∨, ¬, ⊕; casos con { … } y una tarjeta de casos |
| Agregados | PROMEDIO, MAX, MIN, PRODUCTO, CONTAR, CONTARA, CONTAR.SI, SUMAR.SI, PROMEDIO.SI, MEDIANA, MODA | x̄, max, min, ∏, n(…), Σ con condición debajo |
| Redondeo | REDONDEAR, REDONDEAR.MAS, REDONDEAR.MENOS, TRUNCAR, ENTERO, MULTIPLO.SUPERIOR | redondeo a n cifras, ⌈x⌉, ⌊x⌋ |
| Búsqueda | BUSCARV, BUSCARH, BUSCARX, INDICE, COINCIDIR, ELEGIR, DESREF | tarjeta de tabla: la tabla como píldora y la fila o columna elegida resaltada |
| Estadística | DESVEST, VAR, CORREL, PENDIENTE, INTERSECCION.EJE, TENDENCIA, PRONOSTICO | σ, s², r, m, b, ŷ |
| Teoría de números | ES.PRIMO, ES.PAR, ES.IMPAR, DIVISORES, FACTORIZAR, ES.PERFECTO | p ∈ ℙ, 2 ∣ n, d(n), n = ∏ pᵢ^{kᵢ} |
| Texto y fechas | LARGO, EXTRAE, HALLAR, CONCAT, FECHA, DIAS | tarjeta de texto: entrada → salida, sin pretender ser álgebra |
| Finanzas | PAGO, PAGOINT, PAGOPRIN, VA, VF, VNA, TIR | sus fórmulas de libro (VA = Σ Fₜ/(1+i)ᵗ), con un despliegue opcional como en DERIVADA |
| Cálculo sobre datos | DERIVADA.DATOS, DERIVADA.PARCIAL, INTEGRAR.DATOS, SUAVIZAR, ESTABILIDAD.CALOR | dy/dx sobre la columna, ∂T/∂x, ∫ y dx, con el bloque como píldora de matriz |

Una función de usuario, `PROGRAMA("nombre")` o `=COLLATZ(A1)`, debería verse como una tarjeta de subesquema que se abre al programa.

### 3.4 Nombres o celdas

La barra de Notación ya tiene «Variables: Por nombre / Por celda», pero el esquema siempre usa nombres. Falta el mismo interruptor en la barra del esquema: con «Por celda» los símbolos son `B37`, `E2:E8` y los títulos son las direcciones. Es lo que pide el objetivo («ya sea con nombres o con las celdas»). Hay una tercera opción útil para corregir: «Los dos», el nombre con la celda chica debajo.

---

## 4. La pestaña 06 Ecuación: qué sobra, qué falta

### 4.1 Lo que hay hoy

**Panel de la izquierda:**
- Variable: símbolo, qué es, solo la celda, toda la columna o toda la matriz;
- Cuántos niveles dibujar (1, 2, 3, 4 o 6);
- Exportar esquemas (PDF o PNG, en lote);
- Gráficos de la función;
- Flechas: un trazo por color, para blanco y negro;
- Créditos del esquema;
- Revisar la planilla;
- Diccionario de variables.

**Tira del esquema:**
- Fijar celda;
- zoom − / % / +, y Ajustar;
- Gráficos en todas, Gráfico grande;
- A la hoja;
- Exportar ▾;
- panel abajo o a la derecha, fijar, ventana aparte, plegar.

**Barra del motor, dentro del dibujo:** Circuito / Plano técnico, Horizontal / Vertical, a/b apilada / a / b.

**Menú de cada tarjeta** (clic derecho o mantener apretado): gráfico al lado, gráfico de los datos del rango, ampliar, ir a la celda, exportar, pasar a vertical u horizontal, división.

### 4.2 Lo que sobra o está en el lugar equivocado

| Qué | Problema | Propuesta |
|---|---|---|
| Barra del motor como segunda fila dentro del dibujo | dos filas de botones; se escala con el zoom y queda diminuta (se ve en tu captura al 50 %) | pasarla a un menú «Vista ▾» de la tira (piel, disposición, división, nombres o celdas, con números) |
| «Gráficos de la función» como sección larga de texto | es ayuda, no un control | dejar el interruptor y pasar el texto a la Guía o a un «?» |
| «Flechas» como sección propia | solo sirve para imprimir | moverla dentro de Exportar ▾ / Imprimir como «Trazos para blanco y negro» |
| «Créditos del esquema» | es obligatorio mostrarla, pero no es un control | dejarla plegada al final, o llevarla a un «Acerca de» general con las demás licencias |
| Niveles 1, 2, 3, 4, 6 | falta «todo»; el corte no se ve en el dibujo | agregar «Todo» y una píldora «+3 fórmulas más» donde se cortó (Dag.cut ya existe), que al tocarla abra un nivel más |
| «Revisar la planilla» | da hallazgos, pero no se ven en el esquema | pintar las tarjetas con `ponerEstado` (verifica / no verifica / aviso) según los hallazgos |

### 4.3 Lo que falta (comparado con Tower, Excel Inquire, Observable y Mathcad)

| Falta | De dónde viene la idea | Detalle |
|---|---|---|
| **Nombres / Celdas / Los dos** | barra de Notación, Inquire | sección 3.4 |
| **Dirección: de dónde viene / a dónde va / los dos** | Excel Inquire, Cell Relationship (precedentes, dependientes, profundidad) | hoy solo se dibuja hacia atrás; «qué usa este resultado» es clave para enseñar (Tower lo muestra como «Lo usan») |
| **Zoom: «Que entre todo» y «Ajustar al ancho»** | Tower | hoy «Ajustar» solo ajusta el ancho; con el panel abajo el esquema alto se corta |
| **Volver a la vista inicial y centrar la celda elegida** | | al cambiar de celda, que el zoom se quede pero el foco vaya a la tarjeta |
| **Minimapa** | Observable, marimo | un rectángulo chico con todo el esquema y la ventana actual; imprescindible con 30 o más tarjetas |
| **Buscar un símbolo** | | tipear «T_amb» y que lo ilumine (el motor ya ilumina usos) |
| **Detalle de la cuenta elegida** | Tower («La cuenta elegida»: qué es, la ecuación con números, de qué depende, qué la usa, si verifica, qué hacer) | un cajón al costado o abajo; hoy no hay dónde leer la ecuación con los valores puestos |
| **«Con números»** | Calcpad (#varsub: la ecuación con los valores reemplazados) | interruptor permanente; hoy solo se ve mientras se arrastra un dato (`revelar`) |
| **Mover tarjetas y guardar acomodos** | Tower («Mover burbujas», «Guardar acomodo…») | el motor ya tiene `mover` y `posiciones`; falta el botón y guardarlo en el libro (`BOOK_SETTINGS`) |
| **Agrupar en marcos** | Tower (sectores), Blender (marcos y grupos de nodos), Hermans (diagramas por niveles) | marcos por hoja, por bloque o por zona con nombre; el motor ya tiene `grupos` y no se usa |
| **Plegar una tarjeta larga** | Blender (nodo plegado) | 122 tarjetas tienen más de 400 caracteres de TeX: plegar a «T_i = …» con el resultado |
| **Bucles visibles** | | 141 esquemas pierden un cable: dibujar el cable de vuelta punteado con «↻ iterativo (n pasadas)» |
| **Unidades** | Mathcad (unidades vivas) | la unidad junto al valor en píldoras y tarjetas; Cells ya infiere unidades (`units/infer`) |
| **Leyenda o glosario** | Tower (glosario imprimible) | símbolo, qué es, celda, unidad; exportable a PDF |
| **Exportar a SVG** | especificación del motor | vectorial, para apuntes |
| **Animar un dato** | Desmos, GeoGebra, Mathematica | sección 5 (deslizador oscilante) |

### 4.4 Zoom y navegación

- **Hoy:** el zoom aplica `transform: scale` sobre un recuadro de alto medido (de ahí el error de la sección 1). Se acerca con el pellizco y con Ctrl + rueda, y se arrastra el fondo para desplazar.
- **Propuesta:**
  - zoom desde el punto del pellizco o del puntero;
  - límites de 25 % a 200 %;
  - doble toque en una tarjeta para acercarla;
  - teclas `+`, `−`, `0` (100 %) y `F` (que entre todo);
  - que el zoom se guarde por libro, no global;
  - mover la barra del motor fuera del área escalada, así no se achica;
  - a mediano plazo, que el zoom lo haga el motor (escalar el lienzo y redibujar los cables) en vez de un `transform` de afuera, así el texto no se ve borroso al 50 %.

---

## 5. Lo que le falta al motor de esquemas

Numerados para poder pedirlos uno por uno. «Motor» quiere decir que va en `motor-esquemas` (lo usan Cells y Tower); «Cells» quiere decir que se arma en la app.

**Widgets de datos**
1. **Deslizador oscilante** (Motor). Un dato que se anima solo. Modos, como en Desmos y GeoGebra: ida y vuelta, siempre hacia arriba (vuelve al mínimo), una vez. También velocidad (como GeoGebra: 1 = unos 10 s por vuelta) y botón ▶ / ⏸ en la píldora. Variante LFO, como TouchDesigner: forma de onda (seno, triángulo, rampa), frecuencia, amplitud, desplazamiento y fase, para que un dato «respire» y se vea qué tarjetas se mueven. API: `DefDato.valor.animar?: { modo: 'idaYVuelta' | 'repetir' | 'unaVez'; segundos: number }`.
2. **Deslizador con rango editable** (Motor). Hoy el rango es fijo (0 a 3× el valor). Agregar mínimo, máximo y paso al tocar la píldora, doble toque para volver al valor del libro, y que el cambio quede solo en el esquema o pase a la celda (con confirmación).
3. **Perilla y entrada numérica** (Motor). En tablet, tocar el número abre un teclado numérico (Cells lo tenía en FormulaDAG y se perdió).
4. **Interruptor y lista** (Motor). Un dato booleano (VERDADERO/FALSO) o de una lista de validación (`validation.list`) como interruptor o desplegable.
5. **Píldora de rango o vector** (Motor y Cells). `E2:E8` como un objeto con sus n valores en una mini-barra o sparkline, el símbolo en negrita (x) y «n = 7». Resuelve las 191 tarjetas con el rango como texto.
6. **Píldora de matriz** (Motor y Cells). La matriz como una grilla chica (hasta 6×6 con números, más grande como mapa de calor) con su dimensión [3×3]. Al tocarla, ver la matriz completa. Para matrices que desbordan, K, F, A⁻¹.
7. **Visor o panel** (Motor). Una píldora de salida que muestra el valor completo de lo que recibe, un número largo, un texto o una matriz, como el Panel de Grasshopper.

**Tarjetas especiales**

8. **Tarjeta de casos** (Motor). SI, SI.CONJUNTO, SI.ERROR y CAMBIAR como casos, con la rama activa resaltada y la condición evaluada (✓/✗).
9. **Tarjeta de control** (Motor; ya existe `ponerEstado`). Una comparación (≤, ≥) como control que verifica o no verifica, con el texto «qué hacer si no verifica», como en Tower. En Cells: validaciones de datos, formato condicional con regla y hallazgos de la revisión.
10. **Tarjeta de tabla o búsqueda** (Motor). BUSCARV, INDICE y COINCIDIR: la tabla como píldora de matriz, la clave entrando y la fila o columna resaltada.
11. **Tarjeta de sumatoria desplegable** (Motor). Σ que se abre en sus primeros términos (x₁ + x₂ + … + xₙ) para enseñar.
12. **Tarjeta de subesquema** (Motor y Cells). Una función de Programas o un grupo plegado como una tarjeta que se abre (como un grupo de nodos de Blender o un cluster de Grasshopper).
13. **Nota o comentario** (Motor). Un cartel de texto, para que el docente explique un paso.

**Cables**

14. **Dimensiones en los cables** (Motor). Un rótulo «[3×3]», «n = 40» o «escalar», como Simulink, y cables más gruesos para vectores y matrices.
15. **Cable de vuelta** (Motor). Para bucles: punteado y con su marca, en vez de omitirlo (hoy `asignarCapas` lanza «ciclo» y Cells lo esquiva quitando el cable).
16. **Cable con error** (Motor y Cells). Si una celda da #DIV/0!, el camino desde el origen hasta la raíz en rojo punteado, para encontrar dónde nace el error.
17. **Desvíos** (Motor). Un punto intermedio para ordenar cables a mano (los reroute de Blender).

**Organización**

18. **Marcos con nombre y plegables** (Motor; `grupos` ya existe). Plegar un marco lo reduce a una tarjeta con sus entradas y salidas.
19. **Plegar una tarjeta** (Motor). Solo título y resultado.
20. **Minimapa y «que entre todo»** (Motor). El motor sabe el tamaño de todo: que exponga `encuadrar()` y un minimapa opcional.
21. **Exportar a SVG y PNG** (Motor; está en la especificación). Hoy Cells rasteriza el DOM.
22. **Menú por tarjeta extensible** (Motor). Una función `alMenu(id, x, y)` para que la app ponga sus opciones, en vez de capturar `contextmenu` desde afuera. También mantener apretado con el dedo, dentro del motor.
23. **Plegar o cortar la ecuación en renglones** (Motor). Para las 122 tarjetas largas: cortar en los + del nivel de arriba.
24. **Rendimiento** (Motor). Medir la disposición con 80 a 200 tarjetas (el lote de «Todas las fórmulas de la hoja» llega a 243); si hace falta, ordenar por capas con un límite de intercambios y dibujar los cables con `requestAnimationFrame` por partes.

---

## 6. Evaluar un Excel de manera completa

### 6.1 Lo que ya existe
- **Exportar esquemas en lote:** un PNG o una página de PDF por fórmula, con una portada que dice cuáles calculan sin error.
- **Revisar la planilla:** errores, fórmulas distintas a las de su columna, números escritos a mano, constantes metidas en fórmulas, referencias vacías, vínculos y funciones sin soporte.
- **Valor de Excel guardado:** al importar un `.xlsx`, cada fórmula guarda el valor que calculó Excel (`cell.cached`, en `io/xlsx.ts`). Hoy solo se usa para mostrar ese valor cuando Cells no sabe calcular la fórmula (queda en `approx`).

### 6.2 Lo que falta: «Verificar contra Excel»

Un informe que recalcula todo con el motor de Cells y compara celda por celda con `cell.cached`:

- **Resumen:** «De 1.240 fórmulas, 1.231 dan lo mismo que Excel (tolerancia relativa 1e-9), 6 difieren y 3 usan funciones que Cells no calcula».
- **Lista de diferencias:** celda, fórmula, valor de Excel, valor de Cells y diferencia. Al tocar una, se abre su esquema con la tarjeta marcada «no verifica».
- **En el esquema:** cada tarjeta con ✓ si coincide con Excel, ⚠ si es aproximado y ✗ si difiere (`ponerEstado`).
- **Exportable:** a PDF con la misma portada de verificación que el lote.

Es lo que más ayuda a «verificar el funcionamiento de la planilla como sistema de cálculo». Hace dos verificaciones a la vez: que la planilla calcula lo mismo en Excel y en Cells, y que cada paso está a la vista.

### 6.3 El mapa del libro (vista por niveles)

Las planillas grandes se entienden de arriba hacia abajo:

- **Hermans, Pinzger y van Deursen (ICSE 2011, herramienta GyroSAT, después Breviz):** diagramas de flujo por niveles, con tres vistas (libro, hoja y celdas) para analizar de arriba hacia abajo. Lo evaluaron con analistas de una empresa financiera.
- **TACO (Berkeley, VLDB 2023):** las fórmulas vecinas comparten estructura porque se copian y se rellenan («localidad tabular»). El grafo se comprime en patrones y se consulta sin descomprimirlo. TACO-Lens lo dibuja como un complemento de Excel.

**Propuesta para Cells:** un modo «Libro» en la pestaña 06 con tres niveles.
1. **Libro:** una tarjeta por hoja, con cables entre hojas y la cantidad de referencias.
2. **Hoja:** una tarjeta por bloque (fórmulas copiadas, matrices, tablas), con su fórmula representativa con índices. Cells ya detecta bloques: `copiedBlock` y `cardCells`, con 10.134 celdas agrupadas en la auditoría.
3. **Celda:** el esquema de hoy.

Al tocar una tarjeta se baja un nivel. Esto permite explicar un libro completo en una pantalla y encontrar hojas o bloques que no alimentan nada (cálculos muertos) o que leen de lugares inesperados.

---

## 7. Comparación con programas parecidos

| Programa | Qué hace bien | Qué conviene tomar |
|---|---|---|
| **Excel Inquire** (Cell Relationship, Workbook Relationship) | diagrama de las relaciones de una celda con alcance (hoja, libro, otros libros), dirección (precedentes, dependientes, ambos) y profundidad; doble clic va a la celda | dirección y alcance; diagrama entre libros vinculados |
| **Arixcel Explorer, RefTreeAnalyser** | árbol de la fórmula: celdas, rangos y funciones anidadas en el orden en que se aplican | despliegue de una fórmula en su árbol (tarjeta de subexpresiones) |
| **Breviz / GyroSAT** (investigación) | diagramas de flujo por niveles | modo Libro (6.3) |
| **TACO / TACO-Lens** (investigación) | compresión por patrones de fórmulas copiadas; visualización compacta | bloques como una tarjeta; escala a libros grandes |
| **Mathcad Prime, SMath** | notación matemática viva con unidades que se convierten solas | unidades en píldoras; notación de libro |
| **Calcpad** | informe con las ecuaciones y los valores reemplazados (#varsub, #novar) | interruptor «Con números»; informe imprimible |
| **Desmos, GeoGebra** | deslizadores animados (ida y vuelta, repetir, una vez; velocidad) | deslizador oscilante (5.1) |
| **Mathematica** (Manipulate, Animator) | AnimationDirection: Forward, Backward, ForwardBackward | mismos modos en el motor |
| **Tangle, Explorable Explanations** (Bret Victor) | números que se arrastran dentro del texto; documentos reactivos | ya está en el motor (datos arrastrables); llevarlo al detalle de la cuenta |
| **Grasshopper** | deslizador numérico, Graph Mapper, Panel (visor) y clusters (subgrafos) | visor (5.7), subesquema (5.12) |
| **Blender** (nodos) | formas de puerto según el tipo (círculo para un valor, rombo para un campo), marcos, desvíos, grupos de nodos | puertos según el tipo: escalar ●, vector ◆, matriz ■ |
| **Simulink** | dimensiones y tipos en los cables ([N1xN2], buses) | dimensiones en los cables (5.14) |
| **TouchDesigner** (LFO CHOP) | oscilador con forma de onda, frecuencia, amplitud, desplazamiento y fase | variante LFO del deslizador oscilante |
| **Observable, marimo** | minimapa de dependencias entre celdas; al tocar una, los cables a lo que usa y a lo que la usa | minimapa (4.3) y dirección |
| **Tower for College** (la app de referencia) | capítulos, sectores, detalle de la cuenta, «qué hacer si no verifica», datos en el panel con deslizador, acomodos guardados, glosario imprimible | detalle de la cuenta, controles, acomodos, glosario |

---

## 8. Plan propuesto

**Etapa 1 · Correcciones y controles de la pestaña 06** (Cells)
- [x] Esquema invisible con zoom (este commit).
- [ ] Barra del motor dentro de un «Vista ▾» de la tira (no se escala con el zoom).
- [ ] Nombres / Celdas / Los dos.
- [ ] Dirección: de dónde viene / a dónde va / los dos, y profundidad «Todo».
- [ ] Zoom: «Que entre todo», «Ajustar al ancho», teclas, centrar la tarjeta elegida, zoom por libro.
- [ ] «Con números» permanente.
- [ ] Reordenar el panel: Flechas dentro de Exportar, ayuda a la Guía, Créditos al final.

**Etapa 2 · Registro de notación** (Cells; la notación del motor, también para Tower)
- [x] `notation/registry.ts` con prueba de cobertura sobre todas las funciones del motor (v4.31).
- [x] Las funciones de la tabla 3.3, en orden de frecuencia (trigonométricas, lógica, agregados, redondeo, estadística, números). Búsqueda y texto quedan con su nombre hasta que el motor tenga la tarjeta de tabla.
- [x] La auditoría de la sección 2 como prueba: las llamadas genéricas en los ejemplos bajaron de 1.961 a 298 y no pueden subir.

**Etapa 3 · Objetos algebraicos** (motor y Cells)
- [x] Píldora de rango o vector, píldora de matriz, dimensiones en los cables, puertos según el tipo (v4.32; en el motor, `objetos.ts`).
- [x] Tarjeta de casos, de control y de tabla en el motor. En Cells, el control ya marca «verifica / no verifica»; los casos siguen escritos con KaTeX y la tabla de búsqueda queda para cuando BUSCARV muestre la fila elegida.
- [x] Cable de vuelta para bucles (hasta 4; una placa que se resuelve iterando tiene demasiados y se siguen sacando).

**Etapa 4 · Para enseñar** (motor y Cells)
- [ ] Deslizador oscilante (y LFO): es del motor, está en la lista de `para-motor-esquemas.md`.
- [x] Rango editable y teclado numérico en tablet, en Cells: «Cambiar el rango…» y «Probar otro valor…» (v4.33).
- [x] Detalle de la cuenta elegida: qué es, con números, de qué depende, qué la usa, verifica (v4.33).
- [x] Mover tarjetas y guardar acomodos, en el navegador por celda (v4.33). Marcos con nombre y plegar son del motor: en la lista.
- [x] Glosario imprimible (PDF) y exportar a SVG (v4.33).

**Etapa 5 · Verificar un libro** (Cells)
- [ ] «Verificar contra Excel» con `cell.cached`.
- [ ] Estados en las tarjetas desde la revisión y la verificación.
- [ ] Modo Libro (libro → hoja → bloque → celda) y minimapa.

---

## 9. Dudas para decidir

1. **Notación de las funciones:** ¿libro de texto (sen θ, x̄, ∧) siempre, o un interruptor «como en la planilla / como en el libro»? La segunda es más clara para pasar de Excel a la matemática, pero suma otro botón.
2. **Cambiar un dato desde el esquema:** ¿queda solo en el esquema (como Tower: «no cambia el proyecto») o se puede pasar a la celda?
3. **Acomodos guardados:** ¿en el libro (viajan con el archivo y a Excel no) o en el navegador?
4. **Motor compartido:** las piezas nuevas del motor (deslizador oscilante, matriz, casos…), ¿se hacen primero en `motor-esquemas` para que también las tenga Tower, aunque tarde un poco más en llegar a Cells?

---

## Fuentes

- Hermans, Pinzger, van Deursen, «Supporting Professional Spreadsheet Users by Generating Leveled Dataflow Diagrams», ICSE 2011: https://2011.icse-conferences.org/content/supporting-professional-spreadsheet-users-generating-leveled-dataflow-diagrams.html · Breviz: https://arxiv.org/pdf/1111.6895
- Tang et al., «Efficient and Compact Spreadsheet Formula Graphs» (TACO): https://arxiv.org/abs/2302.05482 · TACO-Lens: https://people.eecs.berkeley.edu/~totemtang/paper/TACO-Lens.pdf
- Microsoft, «See links between cells» (Inquire, Cell Relationship): https://support.microsoft.com/en-US/Excel/see-links-between-cells-in-excel-for-windows · «See links between workbooks»: https://support.microsoft.com/en-us/excel/see-links-between-workbooks
- Desmos, «Sliders and Movable Points»: https://help.desmos.com/hc/en-us/articles/202529069-Sliders-and-Movable-Points
- GeoGebra, «Animation»: https://geogebra.github.io/docs/manual/en/Animation
- Wolfram, «AnimationDirection»: https://reference.wolfram.com/language/ref/AnimationDirection.html
- Bret Victor, «Explorable Explanations»: https://worrydream.com/ExplorableExplanations/ · «Tangle»: https://worrydream.com/Tangle
- Calcpad: https://en.wikipedia.org/wiki/Calcpad · informes: https://imartincei.github.io/CalcpadCE/reporting.html
- PTC Mathcad Prime: https://ptc.com/en/products/MathCAD
- Grasshopper Primer: https://modelab.gitbooks.io/grasshopper-primer/content/appendix/A-1/0_index-of-components.html
- Blender, «New Socket Shapes»: https://code.blender.org/2025/08/new-socket-shapes/ · «Node Parts»: https://docs.blender.org/manual/en/5.0/interface/controls/nodes/parts.html
- MathWorks, «Display Signal Properties» y «Signal Dimensions»: https://www.mathworks.com/help/simulink/ug/displaying-signal-properties.html · https://www.mathworks.com/help/simulink/ug/signal-dimensions.html
- Derivative, «LFO CHOP»: https://derivative.ca/UserGuide/LFO_CHOP
- Observable, «Minimap»: https://observablehq.com/documentation/debugging/minimap · marimo, «Dataflow»: https://docs.marimo.io/guides/editor_features/dataflow/
- Arixcel Explorer: https://sourceforge.net/app/arixcel-explorer/ · RefTreeAnalyser: https://jkp-ads.com/RefTreeAnalyser.asp
- Tower for College (repositorio `Mathster-a11y/tower-for-college-app`): `src/ui/grafo.ts`, `src/ui/ecuaciones/vista.ts`
