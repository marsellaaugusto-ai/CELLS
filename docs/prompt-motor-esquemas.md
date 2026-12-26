# Prompt para el repositorio del motor de esquemas

Cells usa el main del motor (`b3cb202`), copiado sin cambios en `src/vendor/motor-esquemas`. Los diecisiete
puntos anteriores están hechos y comprobados. Abajo va lo que falta, para pegar en una sesión del repositorio
del motor. El detalle está en `docs/para-motor-esquemas.md`, sección «Cells con el main b3cb202, v4.43».

---

```text
Cells ya usa el main b3cb202 de motor-esquemas: los diecisiete puntos anteriores andan. Quedan estos, del
más útil al menos. Cada uno con su prueba; comentarios y textos como en el resto del motor.

1. El foco al deshacer. En el editor, con el foco en un nodo o un marco, Ctrl+Z vuelve a armar el dibujo y
   el foco queda en la página: el segundo Ctrl+Z no llega a nadie. Lo mismo al llamar a
   escena.ponerRecorrido desde la app con el foco en el marco. Usar ahí lo que ya hacen los menús
   (recordarFoco, en menu/menu.ts).
2. Elegir la vuelta desde la app: escena.elegirVuelta(marco, k), con null para el resultado final y sin
   avisar por alElegirVuelta. Hoy el gráfico mueve el control de vueltas de Cells, pero no al revés.
3. Un Para cada vacío no tiene que borrarse solo con el primer cambio de otro marco (limpiar, en
   editor/editor.ts). El Iterar vacío ya queda, porque dice sus estados.
4. Elegir dónde va cada nodo adentro de un marco (arrastrarlo, y pasarlo en las posiciones), sin perder el
   acomodo automático de los que no se movieron.
5. Un límite de tiempo optativo para el cálculo del editor (por ejemplo, tiempoMaximo en ms): al pasarlo,
   el marco para con el motivo «tiempo». Con 1 000 000 de vueltas, cada cambio frena la página 1,2 s o más.
6. Si cada vuelta de un Para cada da una matriz de una sola fila, juntarlas en una matriz. Hoy sale el
   texto «[(1×2); (1×2)]».
7. «Ajustar» dos veces seguidas no tendría que cambiar el zoom: con un programa abierto por dentro, en
   vertical, da 106 % y después 110 %. Entra en los dos casos.
```
