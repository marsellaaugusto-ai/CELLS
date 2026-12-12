import { memo } from 'react';
import { MARK_COLOR, NEGATIVE_COLOR, sparkShape, type SparkGroup } from '../model/sparklines';

// A minigráfico inside a cell. Drawn with percentages so it fills the cell at any width, height
// or zoom; the line keeps 1.5 px and the points 2 px whatever the size.

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

function SparklineView({ xs, group, label }: { xs: (number | null)[]; group: SparkGroup; label: string }) {
  const shape = sparkShape(xs, group.type, group.marks);
  const color = group.color ?? 'var(--accent)';
  const nums = xs.filter((v): v is number => v !== null);
  const tip = nums.length ? `${label}: ${nums.length} valores, de ${fmt(Math.min(...nums))} a ${fmt(Math.max(...nums))}; el último, ${fmt(nums[nums.length - 1])}` : `${label}: sin números`;
  return (
    <svg className="sparkline" role="img" aria-label={tip} data-spark={group.type}>
      <title>{tip}</title>
      {shape.zero !== null && group.type !== 'line' && <line className="spark-zero" x1="0" x2="100%" y1={pct(shape.zero)} y2={pct(shape.zero)} />}
      {shape.lines.map((piece, k) =>
        piece.length === 1 ? (
          <circle key={k} cx={pct(piece[0].x)} cy={pct(piece[0].y)} r="1.5" fill={color} />
        ) : (
          piece.slice(1).map((p, i) => <line key={`${k}-${i}`} className="spark-line" x1={pct(piece[i].x)} y1={pct(piece[i].y)} x2={pct(p.x)} y2={pct(p.y)} stroke={color} />)
        ),
      )}
      {shape.bars.map((b) => (
        <rect
          key={b.i}
          x={pct(b.x + b.w * 0.12)}
          y={pct(b.y)}
          width={pct(b.w * 0.76)}
          height={pct(Math.max(b.h, 0.02))}
          rx="1"
          fill={b.negative && (group.marks?.negative || group.type === 'winloss') ? NEGATIVE_COLOR : color}
        />
      ))}
      {shape.dots.map((d) => (
        <circle key={`${d.kind}-${d.i}`} cx={pct(d.x)} cy={pct(d.y)} r="2" fill={d.kind === 'negative' ? NEGATIVE_COLOR : d.kind === 'high' || d.kind === 'low' ? MARK_COLOR : color} />
      ))}
    </svg>
  );
}

const fmt = (v: number) => v.toLocaleString('es-AR', { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 });

export const Sparkline = memo(SparklineView);
