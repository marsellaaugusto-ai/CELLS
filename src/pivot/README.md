# Tablas dinámicas

Una tabla dinámica es una fórmula que se desborda, como en Excel 365:

- `=AGRUPARPOR(campos_fila; valores; función; …)` (GROUPBY): un renglón por grupo, con subtotales y total.
- `=PIVOTARPOR(campos_fila; campos_columna; valores; función; …)` (PIVOTBY): además, un campo al costado.

La función se pasa por su nombre (`SUMA`, `PROMEDIO`, `CONTARA`, `MAX`, `MIN`, `MEDIANA`, `DESVEST.M`, `PORCENTAJEDE`…).

- `engine/pivot.ts` — el cálculo (agrupar, ordenar, totales, filtro) y las funciones del motor.
- `engine/translate.ts` — el nombre de la función como argumento, y los prefijos `_xlfn.` / `_xleta.` de los archivos de Excel.
- `spec.ts` — lo que se elige en la tarjeta ↔ la fórmula (se lee de vuelta para editarla) y la vista previa.
- `look.ts` — encabezados y totales resaltados en la hoja.
- `components/pivot/PivotCard.tsx` — Datos → Tabla dinámica.

Al exportar a Excel, toda matriz desbordada va como fórmula de matriz sobre su rango con sus valores; al volver, se desborda de nuevo.
