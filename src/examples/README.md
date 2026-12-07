# examples/ — los ejemplos de la Guía

Cada ejemplo es una función que arma un libro (`Workbook`) y se abre desde el panel **Guía**
como un libro nuevo. Están pensados para clase: cada hoja tiene un título, una explicación de la
matemática y una consigna para el estudiante.

| Archivo      | Ejemplos                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------- |
| `draft.ts`   | `SheetDraft`: ayuda para escribir una hoja a mano (valores, fórmulas, formato, nombres de variables, escalas de color). |
| `heat.ts`    | Placa con calor y conducto con un caño caliente: ecuación de Laplace con diferencias finitas. |
| `flow.ts`    | Flujo potencial sobre un auto (función de corriente) y cavidad con tapa móvil (Navier–Stokes en ψ–ω). |
| `truss.ts`   | Puente reticulado por el método de rigidez: K = Bᵀ·diag(k)·B, u = K⁻¹·F, esfuerzo en cada barra. |
| `cooling.ts` | Ley de enfriamiento de Newton con el método de Euler, comparada con la solución exacta. |
| `canvas.ts`  | Lienzo de funciones: parábola con su tangente, la cónica de una matriz (con TIPO.CONICA), la transformación de una matriz 2×2, una rosa polar y un sistema de dos rectas (con CLASIFICAR.SISTEMA). |
| `complex.ts` | Números complejos: operaciones, módulo, argumento, forma polar y CCR en el plano de Argand; raíces n-ésimas. |
| `linear.ts`  | Álgebra lineal: rango, determinante, autovalores, polinomios, forma de Jordan y signatura de una matriz. |
| `numbers.ts` | Teoría de números del 1 al 60: paridad, primos, divisores, factorización, φ de Euler. |
| `index.ts`   | El catálogo que muestra la Guía: título, tema, descripción y la función que arma cada libro. |

## Reglas para un ejemplo nuevo

1. **Que corra en una computadora modesta.** Los campos con fórmulas en bucle se resuelven con el
   cálculo iterativo (`engine/iterate.ts`): con unas 600 celdas en bucle el primer cálculo tarda
   menos de 0,1 s. Evitá campos de más de ~1500 celdas.
2. **Una fórmula copiada por campo.** Si todas las celdas interiores tienen la misma fórmula (leída en
   forma relativa), la notación la escribe una vez con índices (T<sub>i,j</sub>) y el nivel
   *Matemática* la reconoce (∇²T ≈ 0). Los obstáculos (el auto, el caño) son números o fórmulas fijas
   dentro del campo: se marcan como «rompen el patrón», y está bien.
3. **Nombrá las variables** con `s.variable('C5', 'U', 'Velocidad del aire (m/s)')`: así las
   ecuaciones muestran símbolos y no direcciones. Un rango de varias filas y columnas nombra un bloque
   (`'D11:W24'`), un rango de una columna nombra la columna entera (`'B11:B51'`) y uno de una fila, la fila entera.
   Una matriz que escribe una fórmula (desborde) o que se lee entera se nombra con
   `s.matrix('H40:Q40', 'u', 'Desplazamientos (m)')`, aunque sea una sola fila o columna: así se escribe
   en negrita, **u** = (**K**⁻¹**F**)ᵀ, y una fila suya leída por una fórmula copiada es B<sub>i,m</sub>.
4. **Fórmulas en español**, con `;` entre argumentos y punto decimal (`0.001`).
5. Agregá el ejemplo a `index.ts` y una prueba en `examples.test.ts`: que calcule sin errores y, si
   tiene bucles, que converja.
