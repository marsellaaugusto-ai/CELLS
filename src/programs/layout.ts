import { portsOf, type Port } from './ports';
import type { ProgramNode } from './types';
import { isFrame } from './types';

// Where things are on the editor's canvas. Ports sit in rows at the top of each node, at fixed
// places worked out from the model alone, so wires are drawn without measuring the page.

export const HEAD = 30;
export const ROW = 22;
export const FRAME_HEAD = 104;
/** How far inside the border a frame's inner ports are. */
export const INNER = 14;

/** Entrada, Valor and Salida are chips this tall, with their one port in the middle of a side. */
export const CHIP = 40;
/** A frame's state rows are a little taller: their labels are written as math (nₖ, nₖ₊₁). */
export const STATE_ROW = 28;

const WIDTH: Record<string, number> = { input: 210, value: 230, output: 210, formula: 250, cases: 330, stop: 210 };

/** Nodes drawn as chips, with one port on a side. */
export const headPorts = (n: ProgramNode) => n.kind === 'input' || n.kind === 'value' || n.kind === 'output';

export function nodeWidth(n: ProgramNode): number {
  return isFrame(n) ? n.w : WIDTH[n.kind];
}

/** About how tall a node is drawn (its fields make the exact height), for finding free room. */
export function nodeHeight(n: ProgramNode): number {
  if (isFrame(n)) return n.h;
  if (n.kind === 'cases') return HEAD + portsOf(n).ins.length * ROW + 40 + (n.cases.length + 1) * 40;
  if (n.kind === 'formula' || n.kind === 'stop') return HEAD + Math.max(1, portsOf(n).ins.length) * ROW + 62;
  return CHIP;
}

export interface PortSpot {
  x: number;
  y: number;
  /** out: wires leave to the right; in: they arrive from the left. */
  dir: 'in' | 'out';
  /** A frame's port on the inside of its border. */
  inner: boolean;
}

/** The rows of ports a node shows, in order, with where each sits. */
export function portSpots(n: ProgramNode): { port: Port; spot: PortSpot }[] {
  const p = portsOf(n);
  const out: { port: Port; spot: PortSpot }[] = [];
  if (!isFrame(n)) {
    // Entrada, Valor and Salida have one port, in the middle of their side.
    const top = headPorts(n) ? n.y + CHIP / 2 : n.y + HEAD + ROW / 2 + 4;
    const w = nodeWidth(n);
    p.ins.forEach((port, i) => out.push({ port, spot: { x: n.x, y: top + i * ROW, dir: 'in', inner: false } }));
    p.outs.forEach((port, i) => out.push({ port, spot: { x: n.x + w, y: top + i * ROW, dir: 'out', inner: false } }));
    return out;
  }
  const top = n.y + FRAME_HEAD + ROW / 2 + 6;
  if (n.kind === 'iterate') {
    // One row per state: n₀ comes in and nₖ goes out on the left, nₖ₊₁ comes in and the final
    // value goes out on the right. Then k on the left, and the history, steps and reason on the right.
    const S = n.states.length;
    n.states.forEach((s, i) => {
      const y = top + i * STATE_ROW;
      const at = (id: string) => [...p.ins, ...p.outs, ...(p.innerOuts ?? []), ...(p.innerIns ?? [])].find((q) => q.id === id)!;
      out.push({ port: at(`in:${s}`), spot: { x: n.x, y, dir: 'in', inner: false } });
      out.push({ port: at(`cur:${s}`), spot: { x: n.x + INNER, y, dir: 'out', inner: true } });
      out.push({ port: at(`next:${s}`), spot: { x: n.x + n.w - INNER, y, dir: 'in', inner: true } });
    });
    const below = top + S * STATE_ROW;
    out.push({ port: p.innerOuts!.find((q) => q.id === 'cur:k')!, spot: { x: n.x + INNER, y: below, dir: 'out', inner: true } });
    // The results leave on the right, under the round's row: the final values, the history, the steps, the reason.
    p.outs.forEach((port, i) => out.push({ port, spot: { x: n.x + n.w, y: below + i * ROW, dir: 'out', inner: false } }));
    return out;
  }
  p.ins.forEach((port, i) => out.push({ port, spot: { x: n.x, y: top + i * ROW, dir: 'in', inner: false } }));
  const innerTop = top + p.ins.length * ROW + 16;
  (p.innerOuts ?? []).forEach((port, i) => out.push({ port, spot: { x: n.x + INNER, y: innerTop + i * ROW, dir: 'out', inner: true } }));
  p.outs.forEach((port, i) => out.push({ port, spot: { x: n.x + n.w, y: top + i * ROW, dir: 'out', inner: false } }));
  const innerRight = top + p.outs.length * ROW + 16;
  (p.innerIns ?? []).forEach((port, i) => out.push({ port, spot: { x: n.x + n.w - INNER, y: innerRight + i * ROW, dir: 'in', inner: true } }));
  return out;
}

/** Where a port of a node sits; null if the node has no such port now. */
export function portSpot(n: ProgramNode, port: string, side: 'from' | 'to'): PortSpot | null {
  const all = portSpots(n);
  // A port id can be on both sides only for frames (never): pick by the wire's direction.
  const want = side === 'from' ? 'out' : 'in';
  return all.find((s) => s.port.id === port && s.spot.dir === want)?.spot ?? null;
}

/** The smallest a frame can be and still show its ports. */
export function frameMin(n: ProgramNode): { w: number; h: number } {
  const p = portsOf(n);
  if (n.kind === 'iterate') return { w: 300, h: FRAME_HEAD + n.states.length * STATE_ROW + p.outs.length * ROW + 60 };
  const left = p.ins.length + (p.innerOuts?.length ?? 0);
  const right = p.outs.length + (p.innerIns?.length ?? 0);
  return { w: 300, h: FRAME_HEAD + Math.max(left, right) * ROW + 60 };
}

/** A wire as an S-shaped curve from an output to an input. */
export function wirePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const dx = Math.max(40, Math.abs(b.x - a.x) / 2);
  return `M${a.x} ${a.y} C${a.x + dx} ${a.y} ${b.x - dx} ${b.y} ${b.x} ${b.y}`;
}

/**
 * The round of an Iterar frame, drawn over its border as in a loop diagram: from where a state's
 * new value comes in (right), up and across the top, down to where its current value goes out (left).
 */
export function loopPath(n: ProgramNode, state: string): string | null {
  if (n.kind !== 'iterate') return null;
  const i = n.states.indexOf(state);
  if (i < 0) return null;
  const y = n.y + FRAME_HEAD + ROW / 2 + 6 + i * STATE_ROW;
  const r = 14, L = n.x, R = n.x + n.w, T = n.y;
  return `M${R} ${y - 8} V${T + r} Q${R} ${T} ${R - r} ${T} H${L + r} Q${L} ${T} ${L} ${T + r} V${y - 9}`;
}
