# Prompt para el repositorio del motor de esquemas

Cells usa el main del motor (`6f1ec92`), copiado sin cambios en `src/vendor/motor-esquemas`:

- el esquema del panel Ecuación, con las pieles R2 y R3 (`src/equations/motorMount.ts`, celdas en `src/equations/motor.ts`);
- los niveles Zona, Hoja y Libro (`src/equations/levelMount.ts`) y la matriz entera (`matrixMount.ts`);
- «Ver en R4» de Programas (`src/programs/motorScene.ts`).

Los dos pedidos anteriores ya están hechos en el motor. Abajo va lo que apareció con el main `6f1ec92`,
para pegar en una sesión del repositorio del motor. El detalle está en `docs/para-motor-esquemas.md`,
sección «Cells con el main 6f1ec92», y las capturas en `docs/capturas/motor-nuevo-2`.

---

```text
Cells ya usa el main 6f1ec92 de motor-esquemas. Quedan estas cosas. Cada una con su prueba;
comentarios y textos como en el resto del motor.

1. Funciones de cálculo como las escribe Cells (adaptadores/cells.ts). Los nombres llegan en inglés
   (NDERIV, DERIVATIVE, INTEGRATE, EVALEXPR) y la variable va al final y es opcional:
   - DERIVAR(f; x₀; [orden]; [variable]): la derivada en un punto, f′(x₀);
   - DERIVADA(f; [orden]; [variable]): la derivada escrita, d f/dx;
   - INTEGRAR(f; desde; hasta; [variable]);
   - EVALUAR(f; x₀; [variable]).
   DERIVADA y EVALUAR también aceptan la variable antes del número. Sin variable, es la primera de
   x, t, y, z que usa la función. La función puede venir de una celda con texto.
2. Derivadas de orden 2 o más: d²f/dx², f″(x₀).
3. Los textos "inf" y "-inf" como límites: ∞ y −∞.
4. Un espacio fino antes de una función: «x sen(x)» hoy se dibuja «xsen(x)».
5. El rótulo «↻ iterativo» no tiene que pisarse con un cable que va por abajo, y la vuelta tiene que
   quedar separada de ese cable (R2 y R3).
6. Un grupo abierto (faceta grupo) cuya escena trae posiciones: si el esquema va en vertical, que las
   ignore y lo acomode.
7. escena.abrir(id, si?) y alAbrir(ids), para abrir y cerrar un programa desde el menú de la app sin
   volver a montar (como plegar y alPlegar).
8. Exportar en src/index.ts: FacetaGrupo, CalculoDeAfuera, LecturaFormula y ValorCalculo.
9. Editor con cálculo propio:
   - que ValorCalculo acepte matrices, textos y VERDADERO/FALSO;
   - una ayuda para armar una LecturaFormula con el nombre, el árbol dibujable y las variables;
   - un lugar para que la app agregue lo suyo (gráfico, comparar valores, plantillas).
```
