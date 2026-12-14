import type { Context, ContextLine } from '../../review/context';
import { useOnlyGrows } from '../useOnlyGrows';
import type { Flag } from '../../review/lineStats';

// The strip under the sheet while Análisis de contexto is on: for the column and the row of the
// active cell, how many numbers, the lowest, the typical and the highest, and each thing that
// stands out as a button that goes to its cell. The heat legend says which color is which.

const FLAG_LABEL: Record<Flag, string> = {
  outlier: 'fuera de rango',
  empty: 'vacía',
  text: 'texto',
  error: 'error',
  'unit-missing': 'sin unidad',
  'unit-other': 'otra magnitud',
  'unit-scale': 'otra escala',
};

const n = (x: number | undefined) => (x === undefined ? '—' : (+x.toPrecision(6)).toLocaleString('es-AR', { maximumFractionDigits: 4 }));

function Line({ line, go }: { line: ContextLine; go(key: string): void }) {
  const s = line.summary;
  return (
    <div className="ctx-line-sum">
      <b>{line.label}</b>
      {line.title && <span className="ctx-title">«{line.title}»</span>}
      {line.record ? (
        <span className="ctx-quiet">un registro: mezcla magnitudes distintas, no se comparan entre sí</span>
      ) : s.count ? (
        <span>
          {s.count} {s.count === 1 ? 'número' : 'números'} · mín. {n(s.min)} · típico {n(s.median)} · máx. {n(s.max)}
        </span>
      ) : (
        <span className="ctx-quiet">sin números</span>
      )}
      {s.flags.slice(0, 6).map((f) => (
        <button key={f.key + f.flag} type="button" className={`ctx-chip ctx-${f.flag}`} title={f.why} onClick={() => go(f.key)}>
          {f.key}: {FLAG_LABEL[f.flag]}
        </button>
      ))}
      {s.flags.length > 6 && <span className="ctx-quiet">y {s.flags.length - 6} más</span>}
      {s.count >= 3 && !s.flags.length && <span className="ctx-ok">nada fuera de lo común</span>}
    </div>
  );
}

export function ContextStrip({ ctx, go, close }: { ctx: Context; go(key: string): void; close(): void }) {
  // It follows the active cell: it only grows while open, so the sheet below doesn't jump.
  const box = useOnlyGrows<HTMLDivElement>();
  return (
    <div className="ctx-strip" role="status" aria-label="Análisis de contexto" ref={box.ref} style={box.style}>
      <div className="ctx-legend" title="Del valor más bajo (azul) al más alto (rojo) de su fila o columna">
        <span>alto</span>
        <i aria-hidden="true" />
        <span>bajo</span>
      </div>
      <div className="ctx-lines">
        <Line line={ctx.column} go={go} />
        <Line line={ctx.row} go={go} />
      </div>
      <button type="button" className="ctx-close" aria-label="Cerrar el análisis de contexto (Esc)" title="Cerrar (Esc)" onClick={close}>
        ×
      </button>
    </div>
  );
}
