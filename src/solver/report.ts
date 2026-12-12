import type { Condition } from './model';
import type { SolveResult } from './problem';

// What the solver found, said for the person, and the conditions with their margin (Excel's
// "informe de respuestas": which ones hold the answer back).

export interface Verdict {
  /** Whether the values are written into the cells. */
  write: boolean;
  text: string;
}

export function verdict(r: SolveResult, stoppedByUser = false): Verdict {
  if (stoppedByUser) return { write: false, text: 'Detenido: las celdas quedaron como estaban.' };
  switch (r.status) {
    case 'optimal':
      return {
        write: true,
        text: r.cut
          ? 'Encontré una solución con números enteros, pero corté la búsqueda antes de revisar todas las ramas: puede haber una algo mejor.'
          : 'Encontré la mejor solución. El modelo es lineal, así que es la óptima (método símplex).',
      };
    case 'local':
      return {
        write: true,
        text: 'Encontré una solución que cumple todas las restricciones. El modelo no es lineal: es la mejor cerca de los valores de partida; probá con otros valores iniciales para comparar.',
      };
    case 'infeasible':
      return { write: false, text: 'No hay valores que cumplan todas las restricciones a la vez. Revisá si alguna se contradice con otra.' };
    case 'unbounded':
      return { write: false, text: 'El objetivo puede mejorar sin límite: falta alguna restricción (por ejemplo, un máximo de recursos o de cantidad).' };
    case 'stopped':
      return { write: false, text: 'Llegué al límite de recálculos sin cumplir todas las restricciones. Probá con otros valores de partida.' };
    case 'error':
      return { write: false, text: 'El objetivo o una restricción da un error o no es un número con estos valores.' };
  }
}

export interface ConditionRow {
  left: string;
  op: Condition['op'];
  right: string;
  value: number;
  /** How much is left before the condition binds (0 when it is met exactly). */
  slack: number;
  /** It holds the answer back: met exactly. */
  binding: boolean;
}

/** Each condition at the answer; `valueOf` reads a cell of the book calculated with it. */
export function conditionRows(conditions: Condition[], valueOf: (key: string) => number | null): ConditionRow[] {
  return conditions.map((c) => {
    const l = valueOf(c.left) ?? NaN;
    const r = typeof c.right === 'number' ? c.right : valueOf(c.right) ?? NaN;
    const tol = 1e-7 * Math.max(1, Math.abs(r));
    const slack = c.op === '<=' ? r - l : c.op === '>=' ? l - r : Math.abs(l - r);
    return { left: c.left, op: c.op, right: String(c.right), value: l, slack: Math.abs(slack) < tol ? 0 : slack, binding: Math.abs(l - r) < tol };
  });
}
