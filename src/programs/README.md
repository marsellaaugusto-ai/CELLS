# Programas

Cálculos armados con nodos unidos por cables (modo «Programas» del riel). Cada programa es una función de la hoja (`=COLLATZ(A1)`) y también se llama con `=PROGRAMA("nombre"; …)`.

- `types.ts`: el modelo: nodos (entrada, valor, fórmula, por tramos, Alto, Iterar, Para cada, salida), cables y programa. Vive en `wb.programs` y se edita con la edición `{type:'program'}` (deshacer y colaboración).
- `ports.ts`: los puertos de cada nodo. Las variables de una fórmula salen de su texto; un puerto sin cable se lee por nombre (estados del marco que la contiene o entradas del programa).
- `structure.ts`: el análisis: alcance de cada nodo, orden de cálculo por marco, cables que cruzan bordes mal, vueltas fuera de un Iterar y problemas para mostrar.
- `formula.ts`: corre una fórmula con variables: primero la compila (`engine/iterate.ts`) y, si no puede, usa el parser; las variables se renombran `_V0`, `_V1`… para que no se lean como columnas.
- `run.ts`: ejecuta el programa. Iterar se detiene por condición (la suya o la de un nodo Alto adentro, que se mira antes de cada vuelta), convergencia, máximo, ciclo, error, tiempo (1 s) o precisión; la traza guarda cada vuelta para «Recorrer». Para cada recorre una matriz elemento por elemento o, con `by: 'rows'`, por filas (cada una llega como lista).
- `functions.ts`: registra las funciones de la hoja (una por programa y `PROGRAMA`), con caché por cálculo y profundidad máxima.
- `names.ts`: nombres válidos y libres (no pisan funciones existentes).
- `templates.ts`: plantillas de programas nuevos.
- `xlsx.ts`: guardado en Excel: los programas van como JSON en la hoja muy oculta `_CellsProgramas`; las celdas que los llaman van como valor con una nota que trae la fórmula de vuelta al abrir en Cells.
- `tex.ts`: las fórmulas de los nodos escritas como matemática (KaTeX): lo que llega de un Iterar es nₖ y lo que vuelve, nₖ₊₁; RESIDUO es mod.
- `quick.ts`: crear nodos escribiendo (el cuadro rápido): una fórmula, un número (Valor), el nombre de una función sola (se aplica a lo que llega) o el tipo de nodo, ya conectado al puerto del que vino el cable.
- `trajectory.ts`: el recorrido de un estado para el panel Gráfico (`components/programs/Trajectory.tsx`): lee el historial, arma la vista (en el plano, con la misma escala en los dos ejes) y el zoom.
- `motorScene.ts`: el programa como escena del motor de esquemas (`src/vendor/motor-esquemas`), para «Ver en R4» (`components/programs/ProgramScene.tsx`): Entrada y Valor son píldoras, Fórmula, Por tramos y Salida son tarjetas, Iterar y Para cada son marcos, y el Alto es el «hasta» del marco. Los valores son los de la corrida de Cells.
- `layout.ts`, `edit.ts`, `sample.ts`: medidas del lienzo, operaciones del editor (agregar, mover, conectar, borrar) y valores de prueba.

La vista está en `components/programs/` (editor, tarjetas de nodos, marcos, Recorrer y el panel). Entrada, Valor y Salida se dibujan como fichas en carriles (Datos a la izquierda, Resultados a la derecha); cada nodo que da valores tiene su color de cable (`wireColors.ts`, la paleta del Esquema, con tipos de línea para blanco y negro) y la vuelta de cada Iterar se dibuja sobre su borde.
