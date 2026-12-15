import type { CSSProperties, ReactNode, SVGProps } from 'react';
import { CELL_KINDS, type CellKind } from '../model/cellKind';
import { BADGE_TIP_MS } from './hoverTips';

/** How the active cell's outline tells what the cell holds (Vista → Contorno de la celda activa). */
export type OutlineStyle = 'combinada' | 'trazo' | 'insignia';

export const OUTLINE_STYLES: { id: OutlineStyle; label: string; help: string }[] = [
  {
    id: 'combinada',
    label: 'Combinada',
    help: 'Cada tipo de celda con su color. Lo que escribiste va con línea llena y lo calculado (fórmula, matriz, dato externo) con línea segmentada. Las celdas protegidas, las matrices, los datos externos y los errores llevan además una etiqueta.',
  },
  {
    id: 'trazo',
    label: 'Trazo',
    help: 'Todo en azul; el tipo de línea dice qué es: llena para lo escrito, segmentada para una fórmula, raya y punto para una fecha, punteada si está vacía, doble si está protegida, corchetes en una matriz. El error, en rojo.',
  },
  {
    id: 'insignia',
    label: 'Insignia',
    help: 'El mismo contorno azul en todas, con una etiqueta chica arriba que dice el tipo: #, Aa, ƒx, d/m, ∅, !, { }, candado o ↻.',
  },
];

const LOCK = (
  <svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true">
    <rect x="1.5" y="4.3" width="7" height="5" rx="1.2" fill="currentColor" />
    <path d="M3.2 4.5V3.2a1.8 1.8 0 0 1 3.6 0v1.3" stroke="currentColor" strokeWidth="1.3" fill="none" />
  </svg>
);
const GLYPH: Record<CellKind, ReactNode> = { num: '#', txt: 'Aa', fx: 'ƒx', date: 'd/m', empty: '∅', err: '!', spill: '{ }', lock: LOCK, ext: '↻' };
/** Badges the Combinada style shows: only where the cell can't simply be typed over. */
const COMBINED_BADGES = new Set<CellKind>(['lock', 'spill', 'ext', 'err']);
const CALCULATED = new Set<CellKind>(['fx', 'spill', 'ext']);
const RX = 5;
/** What each badge means, said when the mouse rests on it. */
const BADGE_TIP: Partial<Record<CellKind, string>> = {
  lock: 'Celda de un grupo protegido: doble clic en el grupo para editarlo.',
  spill: 'Parte de una matriz que escribió una fórmula: se cambia desde su primera celda.',
  ext: 'Dato externo (COTIZACION o ENLACE): se actualiza solo.',
  err: 'Error: la barra de fórmulas dice qué falló.',
};
const badgeTip = (k: CellKind) => `${CELL_KINDS.find((x) => x.id === k)?.label ?? ''}${BADGE_TIP[k] ? `. ${BADGE_TIP[k]}` : ''}`;
const color = (k: CellKind) => `var(--k-${k})`;

/** A rounded rectangle inset from the cell's edge. */
function Box({ w, h, inset = 1, rx = RX, ...line }: { w: number; h: number; inset?: number; rx?: number } & SVGProps<SVGRectElement>) {
  return <rect x={inset} y={inset} width={Math.max(0, w - 2 * inset)} height={Math.max(0, h - 2 * inset)} rx={rx} fill="none" {...line} />;
}

/** Brackets on the left and right sides, as a matrix written on paper. */
function Brackets({ w, h, ...line }: { w: number; h: number } & SVGProps<SVGPathElement>) {
  const x0 = 1, y0 = 1, x1 = w - 1, y1 = h - 1, a = Math.min(9, w / 3), r = 5;
  const d =
    `M${x0 + a} ${y0}H${x0 + r}A${r} ${r} 0 0 0 ${x0} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 0 ${x0 + r} ${y1}H${x0 + a}` +
    `M${x1 - a} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}H${x1 - a}`;
  return <path d={d} fill="none" strokeLinecap="round" {...line} />;
}

function lines(style: OutlineStyle, k: CellKind, w: number, h: number): ReactNode {
  if (style === 'insignia') return <Box w={w} h={h} stroke={k === 'err' ? color('err') : 'var(--k-num)'} strokeWidth={2} />;
  if (style === 'trazo') {
    const b = 'var(--k-num)';
    switch (k) {
      case 'txt': return <Box w={w} h={h} stroke={b} strokeWidth={1.5} />;
      case 'fx': return <Box w={w} h={h} stroke={b} strokeWidth={2} strokeDasharray="8 4" />;
      case 'date': return <Box w={w} h={h} stroke={b} strokeWidth={2} strokeDasharray="8 3 2 3" />;
      case 'empty': return <Box w={w} h={h} stroke={b} strokeWidth={2.4} strokeDasharray="0.1 5" strokeLinecap="round" />;
      case 'err': return <Box w={w} h={h} stroke={color('err')} strokeWidth={2} />;
      case 'spill': return <Brackets w={w} h={h} stroke={b} strokeWidth={2} />;
      case 'lock': return (<><Box w={w} h={h} stroke={b} strokeWidth={1.2} /><Box w={w} h={h} inset={4} rx={RX - 2} stroke={b} strokeWidth={1.2} /></>);
      case 'ext': return <Box w={w} h={h} stroke={b} strokeWidth={2} strokeDasharray="4 3" className="ao-march" />;
      default: return <Box w={w} h={h} stroke={b} strokeWidth={2} />;
    }
  }
  // Combinada: colour per kind, solid for what was typed, segmented for what is calculated.
  const c = color(k);
  if (k === 'spill') return <Brackets w={w} h={h} stroke={c} strokeWidth={2} strokeDasharray="6 3" />;
  if (k === 'empty') return <Box w={w} h={h} stroke={c} strokeWidth={2.2} strokeDasharray="0.1 5" strokeLinecap="round" />;
  return <Box w={w} h={h} stroke={c} strokeWidth={2} strokeDasharray={CALCULATED.has(k) ? '7 4' : undefined} className={k === 'ext' ? 'ao-march' : undefined} />;
}

/**
 * The active cell's outline, drawn over it (it doesn't take clicks): its line and colour say what the
 * cell holds, and in some styles a small badge at its top-left corner says it in words.
 */
export function ActiveOutline({ kind, style, w, h, place }: { kind: CellKind; style: OutlineStyle; w: number; h: number; place: CSSProperties }) {
  const badge = style === 'insignia' || (style === 'combinada' && COMBINED_BADGES.has(kind));
  const tint = style === 'combinada';
  return (
    <div className={`active-outline ao-${style} ao-${kind}`} aria-hidden="true" style={place}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        {tint && <rect x="1" y="1" width={Math.max(0, w - 2)} height={Math.max(0, h - 2)} rx={RX} fill={color(kind)} fillOpacity={0.1} />}
        {lines(style, kind, w, h)}
      </svg>
      {badge && (
        <span className="ao-badge" data-tip={badgeTip(kind)} data-tip-delay={BADGE_TIP_MS} style={{ background: style === 'insignia' && kind !== 'err' ? 'var(--k-num)' : color(kind) }}>
          {GLYPH[kind]}
        </span>
      )}
    </div>
  );
}
