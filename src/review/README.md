# Revisión de datos

Lo que salta a la vista en los datos, no en las fórmulas.

- `lineStats.ts` — una lista de datos (fila o columna): calor por rango, atípicos robustos (mediana y MAD, y los que están a una potencia de diez), vacíos, texto y números guardados como texto entre números, unidades que faltan o no coinciden.
- `context.ts` — el **Análisis de contexto** (Alt+C): la fila y la columna de la celda activa dentro de su región; reconoce un *registro* (una fila de magnitudes distintas) para no compararlas entre sí.
- `auditData.ts` — lo mismo en todo el libro, por bloques de cada columna, para la Auditoría; suma los errores de unidades de las fórmulas.

La vista está en `components/review/ContextStrip.tsx` y en las marcas `ctx-*` de `Grid.tsx`.
