# Prompt para el repositorio del motor de esquemas

Cells usa el main del motor (`a65f8e4`), copiado sin cambios en `src/vendor/motor-esquemas`. Los cuatro
pedidos anteriores ya están hechos. Abajo va lo que falta, para pegar en una sesión del repositorio del
motor. El detalle está en `docs/para-motor-esquemas.md`, sección «Cells con el main a65f8e4», y las
capturas en `docs/capturas/motor-nuevo-4`.

---

```text
Cells ya usa el main a65f8e4 de motor-esquemas, con el editor de nodos detrás de una opción. Quedan
estas cosas para que pueda reemplazar al editor de Cells. Cada una con su prueba; comentarios y textos
como en el resto del motor.

1. Una condición Alto fuera de un marco: una tarjeta suelta que dice si se cumple.
2. Abrir un marco con un estado sin valor inicial o sin siguiente, marcado como incompleto.
3. Elegir el nombre de la posición de un Para cada (hoy siempre i), y permitir una entrada llamada k o
   i cuando no se confunde.
4. Un enganche de la app en el menú del marco, como menuNodo: menuMarco(id, editor). Cells lo necesita
   para su casilla «fracciones exactas».
5. Mandar las salidas de un marco (valor final, historial, vueltas, motivo) a una salida del programa
   desde su menú.
6. Al cambiar el nombre de una entrada, cambiarlo también en las fórmulas que la usan.
7. Hasta 1 000 000 de vueltas por marco (hoy 100 000).
8. Listas de textos, complejos y fracciones como valores (hoy pasan a ser un texto): el historial de un
   estado y los resultados de Para cada, para usarlos en otras fórmulas.
9. Para cada sobre una matriz, elemento por elemento, con el resultado de la misma forma (como opción).
10. Una fracción muy larga se corta con «…» en la tarjeta, con el valor entero en el título.
11. En «Valores iniciales» del menú del marco, mostrar solo los estados (hoy también aparece una variable
    que se calcula en la misma vuelta).

Esquema
12. ajustarVista() se pasa la primera vez en un esquema con un programa abierto que pasó solo a vertical:
    pone 180 % y las tarjetas se salen a la derecha; al llamarla de nuevo pone 122 % y entra. El ancho del
    lienzo medido al 100 % no es el que tiene después de redibujar con zoom.
```
