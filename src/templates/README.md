# templates/ — las plantillas de Archivo

Libros listos para completar, para el trabajo de todos los días. Cada plantilla es una función que
arma un libro con `SheetDraft` (de `examples/draft.ts`) y se abre como un libro nuevo.

| Archivo     | Plantillas |
| ----------- | ---------- |
| `home.ts`   | Presupuesto mensual, Control de gastos, Gastos compartidos |
| `work.ts`   | Presupuesto o factura, Inventario, Lista de tareas, Registro de horas |
| `money.ts`  | Flujo de caja (12 meses, con minigráficos) |
| `school.ts` | Calificaciones (promedio ponderado y condición) |
| `look.ts`   | El aspecto común: celdas para completar (verde azulado), títulos, totales y formatos |
| `own.ts`    | Plantillas propias: guardar un libro como plantilla (en este navegador), con o sin sus números |
| `index.ts`  | El catálogo que muestra Archivo → Plantillas |

## Reglas para una plantilla nueva

1. **Datos de ejemplo pocos y creíbles**, para que se entienda qué va en cada lugar; las filas de
   abajo quedan con el formato y las fórmulas listas para seguir cargando.
2. **Fórmulas en español** con `;`, que se protegen de las filas vacías: `=SI(A5="";"";…)`.
3. Las celdas para completar llevan `INPUT`; las listas de valores, `s.choices(...)`; las tablas
   largas, `s.filter(...)` y `s.freeze(...)`.
4. Agregala a `index.ts` y probala en `templates.test.ts`: que calcule sin errores y algún valor clave.
