# Prompt para el repositorio del motor de esquemas

Cells usa el main del motor (`feb66ad`), copiado en `src/vendor/motor-esquemas-2`, en dos lugares:

- el «Esquema nuevo» del panel Ecuación, con las pieles R2 y R3 (`src/components/MotorView.tsx`);
- «Ver en R4» de Programas (`src/components/programs/ProgramScene.tsx`). El programa de Cells se traduce a una escena del motor en `src/programs/motorScene.ts`.

Abajo está lo que le falta al motor para que esas dos vistas queden completas, escrito como pedido para pegar en una sesión del repositorio del motor. Los detalles de cada punto están en `docs/para-motor-esquemas.md`, sección «Para el motor nuevo».

---

```text
Trabajá en el repositorio motor-esquemas, rama main. Cells (la hoja de cálculo) ya usa el motor
copiado desde src/ para dos cosas: el esquema de una fórmula (pieles R2 y R3, con
adaptadores/cells.ts) y la vista de sus programas por nodos en R4. Esta vista la arma Cells
traduciendo su programa a DatosEscena; está en src/programs/motorScene.ts del repo de Cells.
Hacé estos cambios en el motor, con sus pruebas, sin romper la API que ya existe (todo lo nuevo
es opcional), respetando CLAUDE.md (código propio, sin rojo ni azul para variables, tema claro y
oscuro, textos en español con voseo). Al terminar, actualizá docs/cells-integracion.md con lo
nuevo.

A. Medidas y tamaño
1. Medir bien dentro de un CSS zoom o un transform. Cells dibuja toda la app con `zoom`
   (0,8 o 0,9). Las juntas, los cables y los puertos se miden con getBoundingClientRect, pero se
   dibujan en píxeles CSS, así que quedan corridos. Dividí las medidas por la escala real del
   contenedor (raiz.getBoundingClientRect().width / raiz.offsetWidth) o medí con offsetLeft y
   offsetTop. Hoy Cells lo esquiva anulando el zoom en la escena.
2. Acercar y alejar la escena entera: un `zoom` (de 0,3 a 2) en la Configuración o en
   escena.configurar(). Que vuelva a dibujar los cables y que tenga un «ajustar» (todo a la vista)
   y Ctrl + rueda. `escala` solo cambia las ecuaciones y no baja de 0,8.
3. Una opción para que la escena no se desplace sola: `.esc` tiene overflow: auto propio, y dentro
   de un panel que ya se desplaza quedan dos barras. Con la opción, la escena toma su tamaño
   natural y deja el desplazamiento a quien la contiene.
4. Una promesa `listo` en Escena, que se cumpla cuando terminó de dibujar (fuentes, cables,
   juntas), para exportar imágenes y para las pruebas.

B. Panel «Personalizar»
5. Elegir qué pieles ofrece el panel: `pieles: ['r2','r3']` en OpcionesEscena. Cells usa R2 y R3
   en el esquema y R4 solo en programas.

C. Marcos (Iterar y Para cada), para los programas de Cells
6. Salidas del marco además del valor final de cada estado, cada una con su id de puerto (por
   ejemplo salidaMarco(m, 'vueltas'), 'motivo' e historial(m, estado)): las vueltas que dio, por
   qué paró (condición cumplida, convergió, máximo, ciclo, error) y el historial de un estado (la
   lista de sus valores, como vector). En Cells, los nodos Salida «pasos», «motivo» e «historial»
   salen de ahí; hoy quedan como tarjetas sueltas, sin cable.
7. El número de vuelta k como valor de adentro del marco, con un registro como los estados
   (estadoActual(m, 'k') o un id propio). Las fórmulas de Cells pueden leer k.
8. Marcos dentro de marcos (un Iterar dentro de un Para cada, o al revés). Hoy las tarjetas de
   un marco interno se dibujan como si fueran de otro marco aparte.
9. Para cada con lo que es suyo: la lista que entra, el elemento y su posición (i, desde 1) como
   registros de adentro, y la lista de resultados que sale. Hoy Cells lo disfraza de un estado
   «item».
10. Condiciones de parada como nodos de adentro: el nodo «Alto» de Cells es una condición que se
    mira antes de cada vuelta, con sus entradas cableadas. Que una tarjeta pueda marcarse como
    «alto» (faceta), se dibuje dentro del marco con su estilo y se resuma en el «hasta …» del
    título. Que acepte varias, unidas por «o», y que muestre la tolerancia si la hay.

D. Valores y tarjetas
11. Números complejos como valor (a + bi): tipo de valor 'complejo' con su puerto, escrito con
    coma decimal y con la i en itálica. Hoy llegan como texto.
12. Por tramos con la rama que eligió la app: en DatosTarjeta, `rama?: number` (−1: «si no»)
    para marcar el caso que vale cuando el motor no puede calcularlo (recalcular: false).
13. Salidas como píldoras a la derecha: un tipo de nodo «salida» (como un dato, pero al final de
    los cables) para los resultados de un programa, en lugar de una tarjeta «pasos = …».
14. Posiciones dadas por la app: que la escena acepte x e y por nodo (y por marco, con su
    tamaño) y no se reacomode, para que la vista R4 de un programa coincida con el lienzo de
    Cells.
15. Nombres de función en el idioma de la app: el adaptador escribe en inglés y en minúscula
    las funciones que no conoce (imreal, imaginary). Que nodoDesdeCells acepte un mapa de nombres
    (`nombres?: Record<string,string>`) o reconozca los de Cells en español (RESIDUO → mod,
    ES.PAR, IM.REAL, COMPLEJO, REDONDEAR…).
16. Separador de argumentos elegible (coma o punto y coma), según el formato numérico: con coma
    decimal, Cells escribe «redondear(a + b; 9)».

E. El esquema de una fórmula (R2 y R3)
17. Un lugar chico junto al valor de cada dato y cada resultado, para que la app dibuje un
    gráfico chico (cómo cambia el resultado con ese dato).
18. Rangos grandes con sus valores: en EsquemaCells, un `valoresRango(hoja, desde, hasta)` para
    que un rango leído entero sea una píldora de vector o matriz con sus números (barras o mapa de
    calor), no solo un símbolo con índice.
19. Mover tarjetas a mano y avisar dónde quedaron (mover, posiciones, alMover del motor viejo).
20. Tarjetas de bloque para los niveles Zona, Hoja y Libro de Cells: un título, un resumen y las
    entradas y salidas del bloque, en las pieles nuevas.

F. Editor de nodos (crearEditor), para que algún día reemplace al de Cells
21. Fórmulas con casos (SI / Por tramos), RESIDUO, funciones de la hoja y números complejos; hoy
    leerFormula solo conoce sen, cos, tg, ln, log, exp, raíz y abs.
22. Nodos Alto y Para cada, salidas del programa con nombre, valores de prueba para las entradas,
    y un evento con el programa cambiado en un formato que la app pueda guardar.
```
