import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import type { PortSpot } from '../../programs/layout';
import { varTex } from '../../programs/tex';
import { MathTex } from '../MathTex';

/** Starting or ending a wire: the editor listens to these on every port. */
export interface WireStart {
  node: string;
  port: string;
  dir: 'in' | 'out';
  x: number;
  y: number;
}

/**
 * A port: a dot on the border that wires start from or end at, with its name and (for outputs)
 * its value. Positions are in canvas pixels, relative to `origin` (the node's corner).
 */
export function PortDot({
  node,
  id,
  label,
  sub,
  spot,
  origin,
  color,
  value,
  full,
  wired,
  onStart,
  name,
}: {
  node: string;
  id: string;
  label: string;
  /** A subscript, written as math: n with k is nₖ. */
  sub?: string;
  spot: PortSpot;
  origin: { x: number; y: number };
  /** The color of the wires that leave it (outputs). */
  color?: string;
  value?: string;
  /** The whole value, shown on hover when `value` is shortened. */
  full?: string;
  wired: boolean;
  onStart(s: WireStart, e: ReactPointerEvent): void;
  /** What it is read as when the dot shows no label (a chip's only output: its node's name). */
  name?: string;
}) {
  const said = label || name || '';
  const left = spot.x - origin.x;
  const top = spot.y - origin.y;
  // Labels sit on the side away from the wire: inside the node for outer ports, past the dot for inner ones.
  const labelRight = spot.dir === 'in' ? !spot.inner : spot.inner;
  return (
    <div
      className={`pg-port pg-port-${spot.dir}${spot.inner ? ' pg-port-inner' : ''}${labelRight ? ' pg-label-right' : ' pg-label-left'}`}
      style={{ left, top }}
    >
      <button
        type="button"
        className={`pg-dot${wired ? ' pg-dot-wired' : ''}`}
        style={color ? ({ '--pg-tint': color } as CSSProperties) : undefined}
        data-pg-node={node}
        data-pg-port={id}
        data-pg-dir={spot.dir}
        aria-label={`${spot.dir === 'in' ? 'Entrada' : 'Salida'}${said ? ` ${said}` : ''}${sub ? ` ${sub}` : ''}: arrastrá para conectar`}
        title={spot.dir === 'in' ? `${said ? `${said}: a` : 'A'}rrastrá desde una salida hasta acá` : `${said ? `${said}: a` : 'A'}rrastrá hasta una entrada`}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onStart({ node, port: id, dir: spot.dir, x: spot.x, y: spot.y }, e);
        }}
      />
      <span className="pg-port-label">
        {sub ? <MathTex tex={varTex(label, sub)} display={false} className="pg-port-tex" /> : label}
        {value !== undefined && value !== '' && <b className="pg-port-value" title={full && full !== value ? full : undefined}>{value}</b>}
      </span>
    </div>
  );
}
