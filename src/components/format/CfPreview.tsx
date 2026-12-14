import { useMemo } from 'react';
import { inRect, parseKey, rectLabel, type Rect } from '../../model/address';
import { conditionalLooks, type CfRule } from '../../model/condFormat';
import type { Value } from '../../model/types';

// A preview for a scale or bands before adding it: the histogram of the selection's numbers,
// each bar split by the color its cells would get, with the band cuts drawn on top. So the
// cuts can be put where the data is, and a scale's center checked against it.

const W = 260, H = 92, PAD = 4, AXIS = 14, TOP = 13;
/** Above this many numbers the preview reads a regular sample: the shape is the same. */
const MAX_CELLS = 4000;

interface Props {
  rect: Rect;
  values: Record<string, Value>;
  rules: Omit<CfRule, 'priority'>[];
  cuts?: number[];
}

export function CfPreview({ rect, values, rules, cuts = [] }: Props) {
  const data = useMemo(() => {
    let keys = Object.keys(values).filter((k) => {
      const { r, c } = parseKey(k);
      return inRect(rect, r, c) && typeof values[k] === 'number' && Number.isFinite(values[k] as number);
    });
    if (keys.length > MAX_CELLS) {
      const step = keys.length / MAX_CELLS;
      keys = Array.from({ length: MAX_CELLS }, (_, i) => keys[Math.floor(i * step)]);
    }
    if (keys.length < 2) return null;
    const mine: Record<string, Value> = Object.fromEntries(keys.map((k) => [k, values[k]]));
    const looks = conditionalLooks([{ ref: rectLabel(rect), rules: rules.map((r, i) => ({ ...r, priority: i + 1 })) }], mine);
    const xs = keys.map((k) => values[k] as number);
    let lo = Math.min(...xs), hi = Math.max(...xs);
    for (const c of cuts) (lo = Math.min(lo, c)), (hi = Math.max(hi, c));
    if (hi === lo) (lo -= 0.5), (hi += 0.5);
    const n = Math.min(24, Math.max(6, Math.ceil(Math.sqrt(keys.length))));
    const bins = Array.from({ length: n }, () => new Map<string, number>());
    keys.forEach((k, i) => {
      const b = Math.min(n - 1, Math.floor(((xs[i] - lo) / (hi - lo)) * n));
      const color = looks.get(k)?.background ?? 'var(--line)';
      bins[b].set(color, (bins[b].get(color) ?? 0) + 1);
    });
    const tallest = Math.max(...bins.map((m) => [...m.values()].reduce((s, v) => s + v, 0)));
    return { bins, lo, hi, tallest, count: keys.length };
  }, [rect, values, rules, cuts]);

  if (!data) return null;
  const { bins, lo, hi, tallest } = data;
  const bw = (W - 2 * PAD) / bins.length;
  const xOf = (v: number) => PAD + ((v - lo) / (hi - lo)) * (W - 2 * PAD);
  const yScale = (H - AXIS - TOP) / tallest;
  const label = (v: number) => (+v.toPrecision(3)).toLocaleString('es');
  return (
    <svg className="cf-preview" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Vista previa: histograma de ${data.count} números con los colores de la regla`}>
      {bins.map((m, i) => {
        let y = H - AXIS;
        return [...m.entries()].map(([color, count]) => {
          const h = count * yScale;
          y -= h;
          return <rect key={`${i}-${color}`} x={PAD + i * bw + 1} y={y} width={Math.max(1, bw - 2)} height={h} fill={color} rx={1} />;
        });
      })}
      {cuts.map((c) => (
        <g key={c} className="cf-preview-cut">
          <line x1={xOf(c)} x2={xOf(c)} y1={TOP - 2} y2={H - AXIS} />
          <text x={xOf(c)} y={TOP - 4} textAnchor="middle">{label(c)}</text>
        </g>
      ))}
      <line className="cf-preview-axis" x1={PAD} x2={W - PAD} y1={H - AXIS} y2={H - AXIS} />
      <text className="cf-preview-tick" x={PAD} y={H - 3}>{label(lo)}</text>
      <text className="cf-preview-tick" x={W - PAD} y={H - 3} textAnchor="end">{label(hi)}</text>
    </svg>
  );
}
