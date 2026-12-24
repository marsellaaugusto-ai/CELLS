# Prompt para el repositorio del motor de esquemas

Cells usa el main del motor (`d515caf`), copiado sin cambios en `src/vendor/motor-esquemas`:

- el esquema del panel Ecuación, con las pieles R2 y R3 (`src/equations/motorMount.ts`, celdas en `src/equations/motor.ts`);
- los niveles Zona, Hoja y Libro (`src/equations/levelMount.ts`) y la matriz entera (`matrixMount.ts`);
- «Ver en R4» de Programas (`src/programs/motorScene.ts`).

El pedido anterior (22 puntos) ya está hecho en el motor. Abajo va lo que apareció al pasar Cells al
motor nuevo, para pegar en una sesión del repositorio del motor. Los detalles y las capturas están
en `docs/para-motor-esquemas.md`, sección «Cells en el motor nuevo», y en `docs/capturas/motor-nuevo`.

---

```text
Cells ya usa el main de motor-esquemas (d515caf) para su esquema (R2/R3), sus niveles y la vista R4
de sus programas. Al pasarse aparecieron estas cosas. Cada una con su prueba; comentarios y textos
como en el resto del motor.

1. Ciclos. Dos fórmulas que se leen entre sí (cálculo iterativo de una hoja: F4 = F5/2+1 y
   F5 = F4/2+1) hacen que crearEscena tire «Hay un ciclo en el esquema que pasa por …»
   (tarjeta/capas.ts). Que el acomodo corte el ciclo solo y dibuje la referencia que lo cierra con
   un cable de vuelta punteado y el rótulo «↻ iterativo» (como el motor viejo). escenaDesdeCells
   también tiene que aceptar celdas en ciclo.

2. Dibujarse sola. Si nadie lee `escena.listo` (ni cambia el tamaño), una escena con `posiciones`
   queda con el lienzo de ancho 0, centrado, y los nodos corridos. Que la escena termine de
   dibujarse sola cuando entra a la página (lo que hoy hace esperarListo).

3. Posiciones dadas y marcos que crecen. Con `posiciones`, un marco se arma con tarjetas R4 más
   grandes que los nodos de la app y crece más que su `ancho`; lo que está a su derecha queda encima
   de su borde (las salidas de COLLATZ). Correr a la derecha y abajo lo que un marco tapa al
   crecer, conservando las distancias, o avisar los tamaños finales (`alAcomodar(tamaños)`).

4. Ecuaciones más anchas que su caja (R4). «condición = residuo(nₖ; b) = 0» y el «si condición»
   de unos casos se salen del recuadro de la ecuación y se pisan con los rótulos de los puertos.
   Pasa con nombres de varias letras escritos rectos. La caja tiene que medir su contenido.

5. Para cada: el registro de resultados va en el borde izquierdo y el cable que le llega cruza por
   debajo de las tarjetas. Ponerlo en el borde derecho, junto a la salida del marco.

6. data-n en todos los nodos. Los datos llevan su id en data-out y las tarjetas en data-n. Que los
   datos también tengan data-n (sin quitar data-out), para los menús de la app y las pruebas.

7. Sumatoria de un rango grande. SUMA(A1:A10) se escribe ∑ con A1:A10 abajo y otra vez como
   término. Dejar una sola de las dos.

8. DERIVADA, DERIVAR, INTEGRAR y EVALUAR de Cells reciben la función como texto («x^2*B4») y la
   variable. Que el adaptador las escriba como en el libro (d/dx f, f′(x₀), ∫ₐᵇ f(x) dx, f(x₀)) y,
   con una opción, abra la función del texto como una tarjeta propia f(x) = … alimentada por las
   celdas que nombra.

9. Un trazo por color, para imprimir en blanco y negro: una configuración `trazosPorColor`
   (lleno, guiones, puntos, guion y punto…), que también se vea en el panel «Personalizar».

10. Editor de nodos (crearEditor), para que una app con su propio cálculo pueda usarlo:
    - un lector y un calculador de fórmulas de afuera (Cells usa las fórmulas de su hoja, en
      español, con complejos y con otros programas como funciones);
    - entradas del programa (argumentos en orden, con su valor de prueba) aparte de los datos fijos;
    - un nodo «por tramos» con sus casos y su «si no»;
    - posiciones de cada nodo dentro del Programa (programaAJSON / programaDesdeJSON);
    - nombre y descripción del programa.
```
