import type { IterationReport } from '../engine/iterate';

const fmt = (x: number) => (x === Infinity ? '∞' : x < 0.001 ? x.toExponential(1) : x.toPrecision(2));

/**
 * Status-bar note for formulas that depend on themselves: how many cells are iterated and whether
 * they settled. When they didn't, a click goes on iterating from where they stopped (Excel's F9).
 */
export function IterationStatus({ report, running = false, step = null, recalc }: { report: IterationReport; running?: boolean; step?: number | null; recalc(): void }) {
  const cells = `${report.cells} ${report.cells === 1 ? 'celda' : 'celdas'}`;
  if (step !== null)
    return (
      <button type="button" className={`iter-status${report.converged ? ' ok' : ''}`} onClick={recalc} title="Paso a paso: F9 hace la pasada siguiente (Ctrl+Alt+F9 empieza de cero)">
        ⟳ {cells} en bucle · pasada {step}{report.converged ? ' · convergió' : ` (cambio ${fmt(report.change)})`} · F9: un paso más
      </button>
    );
  if (running && !report.converged)
    return (
      <span className="iter-status" role="status" title="Sigue iterando sola hasta converger">
        ⟳ {cells} en bucle · iterando… (cambio {fmt(report.change)})
      </span>
    );
  if (report.converged)
    return (
      <span className="iter-status ok" title="Fórmulas que dependen de sí mismas, resueltas iterando (Datos → Calcular)">
        ⟳ {cells} en bucle · convergió
      </span>
    );
  return (
    <button
      type="button"
      className="iter-status bad"
      onClick={recalc}
      title="Sigue iterando desde los valores actuales, como F9 en Excel"
    >
      ⟳ {cells} en bucle · sin converger (cambio {fmt(report.change)}) · Seguir iterando
    </button>
  );
}
