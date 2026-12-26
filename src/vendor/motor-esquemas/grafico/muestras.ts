// Los valores de la función de un gráfico, listos para el núcleo en Python: una función no pasa a JSON, así
// que para exportar el esquema a SVG con sus curvas van los puntos ya calculados (`muestras`).
//
//   conMuestras(datos, ejes) ─► JSON.stringify ─► exportar_svg (python/motor_esquemas/muestreo.py)
import { ejesValidos, valoresCurvas, type DatosGrafico, type Ejes } from './grafico';
import { valoresX } from './muestreo';

/** Los puntos de cada curva: `xs`, los valores de la variable; `ys`, una lista por curva (null: sin valor). */
export interface MuestrasGrafico {
  xs: number[];
  ys: (number | null)[][];
}

/** El gráfico con los ejes elegidos y los valores de su función en 241 puntos (uno por entero, si la variable es entera). */
export function conMuestras(d: DatosGrafico, ejes: Partial<Ejes> = d.ejes ?? {}): DatosGrafico & { ejes: Ejes; muestras: MuestrasGrafico } {
  const e = ejesValidos(d, ejes);
  const v = d.variables.find((x) => x.id === e.variable)!;
  const f = d.salidas.find((s) => s.id === e.salida)!.f;
  const vc = d.variables.find((x) => x.id === e.curvas);
  const base = Object.fromEntries(d.variables.map((x) => [x.id, x.valor]));
  const xs = valoresX(v.desde, v.hasta, 241, e.logVariable, v.entera);
  const evaluar = (args: Record<string, number>): number | null => {
    try {
      const y = f(args);
      return Number.isFinite(y) ? y : null;
    } catch {
      return null;
    }
  };
  const familia = vc ? valoresCurvas(vc).map((c) => ({ [vc.id]: c })) : [{}];
  return { ...d, ejes: e, muestras: { xs, ys: familia.map((c) => xs.map((x) => evaluar({ ...base, ...c, [v.id]: x }))) } };
}
