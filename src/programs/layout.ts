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

const WIDTH: Record<string, number> = { input: 180, value: 180, output: 180, formula: 230, cases: 280 };

/** Nodes whose only port sits on the header. */
export const headPorts = (n: ProgramNode) => n.kind === 'input' || n.kind === 'value' || n.kind === 'output';

export function nodeWidth(n: ProgramNode): number {
  return isFrame(n) ? n.w : WIDTH[n.kind];
}

/** About how tall a node is drawn (its fields make the exact height), for finding free room. */
export function nodeHeight(n: ProgramNode): number {
  if (isFrame(n)) return n.h;
  if (n.kind === 'cases') return HEAD + portsOf(n).ins.length * ROW + 40 + (n.cases.length + 1) * 32;
  if (n.kind === 'formula') return HEAD + Math.max(1, portsOf(n).ins.length) * ROW + 86;
  return n.kind === 'input' ? 104 : 96;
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
    // Entrada, Valor and Salida have one port, on their header.
    const top = headPorts(n) ? n.y + HEAD / 2 : n.y + HEAD + ROW / 2 + 4;
    const w = nodeWidth(n);
    p.ins.forEach((port, i) => out.push({ port, spot: { x: n.x, y: top + i * ROW, dir: 'in', inner: false } }));
    p.outs.forEach((port, i) => out.push({ port, spot: { x: n.x + w, y: top + i * ROW, dir: 'out', inner: false } }));
    return out;
  }
  const top = n.y + FRAME_HEAD + ROW / 2 + 6;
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
  const left = p.ins.length + (p.innerOuts?.length ?? 0);
  const right = p.outs.length + (p.innerIns?.length ?? 0);
  return { w: 300, h: FRAME_HEAD + Math.max(left, right) * ROW + 60 };
}

/** A wire as an S-shaped curve from an output to an input. */
export function wirePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const dx = Math.max(40, Math.abs(b.x - a.x) / 2);
  return `M${a.x} ${a.y} C${a.x + dx} ${a.y} ${b.x - dx} ${b.y} ${b.x} ${b.y}`;
}
