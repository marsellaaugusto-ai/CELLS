import { useMemo } from 'react';
import type { Sheet, Value } from '../model/types';
import { chartData, parseRange } from '../model/charts';
import { Plot } from './Plot';

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  chartId: string | null;
  setChartId(id: string | null): void;
  onClose(): void;
}

/** The sheet's charts, under the grid: one at a time, with a tab for each. */
export function SheetChart({ sheet, values, chartId, setChartId, onClose }: Props) {
  const charts = sheet.layout?.charts ?? [];
  const spec = charts.find((c) => c.id === chartId) ?? charts[0];
  const rect = spec ? parseRange(spec.range) : null;
  const data = useMemo(() => (spec && rect ? chartData(values, rect, spec) : null), [spec, rect?.r0, rect?.c0, rect?.r1, rect?.c1, values]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="display" aria-label="Gráfico">
      <div className="display-strip">
        <span className="chart-tabs">
          {charts.length ? (
            charts.map((c, i) => (
              <button key={c.id} type="button" className="pill" aria-pressed={c.id === spec?.id} onClick={() => setChartId(c.id)}>
                {c.title || `Gráfico ${i + 1}`}
              </button>
            ))
          ) : (
            <span>Gráficos de {sheet.name}</span>
          )}
        </span>
        <button type="button" className="icon-btn" style={{ minHeight: 20 }} aria-label="Cerrar gráfico" onClick={onClose}>
          ×
        </button>
      </div>
      {!spec || !data ? (
        <p className="empty">Seleccioná los datos (con sus encabezados) y tocá «Insertar gráfico» en el panel Gráficos.</p>
      ) : (
        <>
          {spec.title && <h3 className="plot-title">{spec.title}</h3>}
          <Plot kind={spec.type} data={data} stacked={spec.stacked} height={250} />
        </>
      )}
    </section>
  );
}
