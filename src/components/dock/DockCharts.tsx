import { useEffect, useMemo, useRef } from 'react';
import { ToSheetButton } from '../images/placeContext';
import type { Sheet, Value } from '../../model/types';
import { chartData, parseRange, type ChartSpec } from '../../model/charts';
import { Plot } from '../Plot';
import { notifyRemoved } from '../Notices';

// Dock → 2D: the sheet's charts, one under the other. Each one says what to do with it: edit it
// in the Gráficos panel, place it in the sheet as a picture, or delete it.

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  focus?: string | null;
  edit(id: string): void;
  remove(id: string): void;
}

export const chartTitle = (spec: ChartSpec, index: number) => spec.title || `Gráfico ${index + 1}`;

export function DockCharts({ sheet, values, focus, edit, remove }: Props) {
  const charts = sheet.layout?.charts ?? [];
  if (!charts.length)
    return (
      <p className="dock-empty">
        Esta hoja no tiene gráficos. Seleccioná los datos con sus encabezados y tocá «Insertar gráfico» en el panel Gráficos
        de la izquierda.
      </p>
    );
  return (
    <>
      {charts.map((spec, i) => (
        <ChartCard key={spec.id} spec={spec} title={chartTitle(spec, i)} values={values} focused={spec.id === focus} edit={() => edit(spec.id)} remove={() => {
            remove(spec.id);
            notifyRemoved(`Se borró «${chartTitle(spec, i)}».`);
          }} />
      ))}
    </>
  );
}

function ChartCard({ spec, title, values, focused, edit, remove }: { spec: ChartSpec; title: string; values: Record<string, Value>; focused: boolean; edit(): void; remove(): void }) {
  const rect = parseRange(spec.range);
  const data = useMemo(() => (rect ? chartData(values, rect, spec) : null), [spec, rect?.r0, rect?.c0, rect?.r1, rect?.c1, values]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused) box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [focused]);
  return (
    <section ref={box} className={`dock-card${focused ? ' focused' : ''}`} aria-label={title} data-chart-id={spec.id}>
      <div className="cv-head">
        <span className="cv-title">{title}</span>
        <span className="cv-head-tools">
          <ToSheetButton kind="chart" id={spec.id} title={title} />
          <button type="button" className="pill" title="Cambiar el tipo, los datos o el título (panel Gráficos)" onClick={edit}>
            Editar
          </button>
          <button type="button" className="icon-btn" aria-label={`Borrar ${title}`} title="Borrar el gráfico" onClick={remove}>
            ×
          </button>
        </span>
      </div>
      <div className="dock-plot">
        {data ? <Plot kind={spec.type} data={data} stacked={spec.stacked} height={240} /> : <p className="empty">El rango {spec.range} no es válido.</p>}
      </div>
    </section>
  );
}
