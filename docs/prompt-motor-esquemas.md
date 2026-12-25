# Prompt para el repositorio del motor de esquemas

Cells usa el main del motor (`14bb989`), copiado sin cambios en `src/vendor/motor-esquemas`:

- el esquema del panel Ecuación, con las pieles R2 y R3 (`src/equations/motorMount.ts`, celdas en `src/equations/motor.ts`);
- los niveles Zona, Hoja y Libro (`src/equations/levelMount.ts`) y la matriz entera (`matrixMount.ts`);
- «Ver en R4» (`src/programs/motorScene.ts`) y «Editar en R4» (`src/components/programs/MotorEditor.tsx`) de Programas.

Los tres pedidos anteriores ya están hechos. Abajo va lo que falta, para pegar en una sesión del
repositorio del motor. El detalle está en `docs/para-motor-esquemas.md`, sección «Cells con el main
14bb989», y las capturas en `docs/capturas/motor-nuevo-3`.

---

```text
Cells ya usa el main 14bb989 de motor-esquemas, con el editor de nodos detrás de una opción. Quedan
estas cosas. Cada una con su prueba; comentarios y textos como en el resto del motor.

Esquema
1. «Ajustar», + y − con un esquema que pasó a vertical porque no entraba: hoy vuelve a horizontal y se
   sale de la vista (en ajustarVista el zoom se calcula para el vertical, pero con zoom distinto de 1
   encajar devuelve true y redibujar vuelve a config.modo). Tiene que seguir en vertical.
2. Que el texto de una función acepte «x²», «xy», cbrt(x) y argumentos con coma; o que se pueda pasar
   el árbol junto con la referencia a la celda del texto, para no perder su cable.
3. El límite superior de una integral no tiene que tocar el signo ∫ (se ve con ∞).

Editor de nodos
4. Un marco adentro de otro (Para cada con un Iterar adentro).
5. Estados y resultados dentro de un marco que no sean números reales: complejos, matrices, textos y
   VERDADERO/FALSO, con el calcular de la app. Hoy sus tarjetas muestran «—».
6. Historial, vueltas y motivo de un marco, como salidas y para usar en otras fórmulas.
7. Condición del marco con k, con una condición que no sea una relación (ES.PAR(n)) y con el calcular
   de la app.
8. Valor inicial de un estado escrito con una fórmula o tomado de otro nodo, sin una tarjeta aparte.
9. La lista de Para cada como resultado de una fórmula.
10. Máximo de vueltas mayor que 1000, y parada cuando un estado se repite (ciclo).
11. menuNodo también para las entradas; y un menú para agregar, sacar y ordenar los tramos.
12. Dos marcos con un estado del mismo nombre.
13. Los cables esquivan las tarjetas también cuando las posiciones están dadas, y llegan siempre al
    puerto de entrada.
14. Cálculo exacto con fracciones, si la app lo da.
```
