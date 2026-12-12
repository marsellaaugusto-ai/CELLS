# Revisión de datos

Lo que salta a la vista en los datos, no en las fórmulas.

- `lineStats.ts` — una lista de datos (fila o columna): calor por rango, atípicos robustos (mediana y MAD, y los que están a una potencia de diez), vacíos, texto y números guardados como texto entre números, unidades que faltan o no coinciden.
- `context.ts` — el **Análisis de contexto** (Alt+C): la fila y la columna de la celda activa dentro de su región; reconoce un *registro* (una fila de magnitudes distintas) para no compararlas entre sí.
- `auditData.ts` — lo mismo en todo el libro, por bloques de cada columna, para la Auditoría; suma los errores de unidades de las fórmulas (los totales al pie de una columna no cuentan como datos).
- `rules.ts` — la **validación de datos**: número o entero entre límites, mayor o menor que un valor, o una lista; lee las de Excel y escribe las propias. Tarjeta en `components/review/ValidationCard.tsx`.
- `sumChecks.ts` — los totales: SUMA que no llega al final de su lista, totales escritos a mano que no cuadran, fórmulas que suman filas ocultas o filtradas.
- `semaphore.ts` — el **semáforo**: cada celda con la luz de su peor hallazgo, y en verde las fórmulas sin observaciones (`components/review/SemaphoreToggle.tsx`, marcas `sem-*`).

La comparación entre versiones está en `model/compare.ts` (`components/VersionCompare.tsx`). Las unidades de los encabezados, en `units/headers.ts`; las constantes físicas de `CONSTANTE`, en `units/constants.ts`.

La vista está en `components/review/ContextStrip.tsx` y en las marcas `ctx-*` de `Grid.tsx`.
