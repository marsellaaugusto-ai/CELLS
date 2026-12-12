import { useState } from 'react';
import { rectLabel, type Rect } from '../model/address';
import type { Sheet } from '../model/types';
import type { Edit } from '../state/workbook';
import { defaultSpot, rangeRect, sparkCells, SPARK_COLORS, type SparkGroup, type SparkType } from '../model/sparklines';
import { afterRelease } from './afterRelease';
import { Card, Toggle } from './ui';

// Gráficos → Minigráficos: a small chart in each cell beside the data (one per row), like
// Excel's sparklines. They follow the data as it changes and go to Excel as sparklines.

const TYPES: { id: SparkType; label: string }[] = [
  { id: 'line', label: 'Línea' },
  { id: 'column', label: 'Columnas' },
  { id: 'winloss', label: 'Ganancia/pérdida' },
];
const MARKS: { id: keyof NonNullable<SparkGroup['marks']>; label: string }[] = [
  { id: 'high', label: 'Máximo' },
  { id: 'low', label: 'Mínimo' },
  { id: 'first', label: 'Primero' },
  { id: 'last', label: 'Último' },
  { id: 'negative', label: 'Negativos' },
];

export function SparklinesCard({ sheet, rect, activeKey, edit }: { sheet: Sheet; rect: Rect; activeKey: string; edit(e: Edit): void }) {
  const groups = sheet.layout?.sparklines ?? [];
  const save = (next: SparkGroup[]) => edit({ type: 'layout', sheetId: sheet.id, patch: { sparklines: next } });
  const [picked, setPicked] = useState<string | null>(null);
  const here = groups.find((g) => sparkCells(g).some((c) => c.key === activeKey));
  const active = here ?? groups.find((g) => g.id === picked) ?? groups[groups.length - 1];
  const change = (patch: Partial<SparkGroup>) => active && save(groups.map((g) => (g.id === active.id ? { ...g, ...patch } : g)));
  const many = rect.r0 !== rect.r1 || rect.c0 !== rect.c1;

  const insert = () => {
    const g: SparkGroup = { id: Math.random().toString(36).slice(2, 10), type: 'line', data: rectLabel(rect), at: defaultSpot(rect), marks: { high: true, low: true } };
    save([...groups, g]);
    setPicked(g.id);
  };

  return (
    <Card title="Minigráficos">
      <p>Un gráfico chiquito en cada celda al lado de los datos, uno por fila, para ver la tendencia de un vistazo.</p>
      <button type="button" className="btn-primary" disabled={!many} onClick={insert}>
        {many ? `Minigráficos de ${rectLabel(rect)} en ${defaultSpot(rect)}` : 'Seleccioná los números (una fila o una tabla)'}
      </button>
      {active && (
        <div className="list" aria-label="Minigráfico elegido">
          {groups.length > 1 && (
            <div className="row" role="radiogroup" aria-label="Grupos de minigráficos">
              {groups.map((g) => (
                <button key={g.id} type="button" className="pill" aria-pressed={g.id === active.id} onClick={() => setPicked(g.id)}>
                  {g.at}
                </button>
              ))}
            </div>
          )}
          <div className="row" role="radiogroup" aria-label="Tipo de minigráfico">
            {TYPES.map((t) => (
              <button key={t.id} type="button" className="pill" aria-pressed={active.type === t.id} onClick={() => change({ type: t.id })}>
                {t.label}
              </button>
            ))}
          </div>
          <RangeField label="Datos" value={active.data} onChange={(data) => change({ data })} />
          <RangeField label="Ubicación" value={active.at} onChange={(at) => change({ at })} />
          {!sparkCells(active).length && <p className="bad">La ubicación tiene que ser una celda, o una fila o columna de celdas, una por cada fila (o columna) de los datos.</p>}
          <div className="swatches" role="radiogroup" aria-label="Color">
            {SPARK_COLORS.map((c) => (
              <button key={c} type="button" className="swatch" aria-pressed={(active.color ?? SPARK_COLORS[0]) === c} aria-label={`Color ${c}`} style={{ background: c }} onClick={() => change({ color: c })} />
            ))}
          </div>
          <div className="spark-marks">
            {MARKS.map((m) => (
              <Toggle key={m.id} on={!!active.marks?.[m.id]} onChange={(v) => change({ marks: { ...active.marks, [m.id]: v } })}>
                {m.label}
              </Toggle>
            ))}
          </div>
          <button type="button" className="pill danger" onClick={() => save(groups.filter((g) => g.id !== active.id))}>
            Quitar estos minigráficos
          </button>
        </div>
      )}
    </Card>
  );
}

function RangeField({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="spark-range">
      <span>{label}</span>
      <input
        className="field mono"
        aria-label={label}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        onBlur={() => {
          const v = draft?.toUpperCase().replace(/\$/g, '').trim();
          if (v && v !== value && rangeRect(v)) afterRelease(() => onChange(v));
          setDraft(null);
        }}
      />
    </label>
  );
}

