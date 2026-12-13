import { addNode, connect, insertStep, newNode, updateNode } from './edit';
import { nodeWidth } from './layout';
import { isFunctionName } from './names';
import { portsOf, variableProblem } from './ports';
import type { NodeKind, PortRef, Program, ProgramNode } from './types';

// Making nodes by writing: what is typed in the quick box (a formula, a number, a function's
// name or a kind of node) becomes a node, wired to the port the wire was dragged from.

const KIND_WORDS: [RegExp, NodeKind][] = [
  [/^entrada$/, 'input'],
  [/^valor$/, 'value'],
  [/^formula$/, 'formula'],
  [/^(por )?tramos$|^casos$|^si$/, 'cases'],
  [/^alto$|^parar$/, 'stop'],
  [/^iterar$|^repetir$/, 'iterate'],
  [/^para cada$|^cada$/, 'each'],
  [/^salida$|^resultado$/, 'output'],
];

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** The kind of node a word names (entrada, valor, alto…), or null. */
export function kindOfWord(text: string): NodeKind | null {
  const t = plain(text);
  return KIND_WORDS.find(([re]) => re.test(t))?.[1] ?? null;
}

/** A number (2, -1,5, 3+4i, i) or a list ({1;2;3}): a Valor, not a formula. */
export function isLiteral(text: string): boolean {
  const t = text.trim().replace(/\s+/g, '');
  const num = '\\d+(?:[.,]\\d+)?';
  return new RegExp(`^[-+]?(?:${num}(?:[-+](?:${num})?[ij])?|(?:${num})?[ij])$`).test(t) || /^\{.*\}$/.test(t);
}

/**
 * The formula for what was typed: a function's name alone (IM.CONJUGADA, REDONDEAR) is applied
 * to the value that comes in, `name`; anything else is the formula as written.
 */
export function formulaFor(text: string, name: string, programs: string[] = []): string {
  const t = text.trim().replace(/^=/, '').replace(/\(\s*\)$/, '');
  if (!t) return name;
  if (/^[\p{L}_][\p{L}\d_]*(\.[\p{L}\d_]+)*$/u.test(t) && t.length > 1 && t.toLowerCase() !== name.toLowerCase() && (isFunctionName(t) || programs.includes(t.toUpperCase()))) return `${t.toUpperCase()}(${name})`;
  return text.trim().replace(/^=/, '');
}

/** The name the value coming out of a port has: an input's name, a frame's state, or x. */
export function nameOf(p: Program, from: PortRef): string {
  const n = p.nodes.find((m) => m.id === from.node);
  const state = /^(?:cur|out):(.+)$/.exec(from.port)?.[1];
  const each = n?.kind === 'each' ? (from.port === 'cur:item' ? n.item : from.port === 'cur:index' ? n.index : undefined) : undefined;
  const candidates = [each, state, n?.kind === 'input' ? n.name : undefined, n && 'label' in n ? n.label : undefined, 'x'];
  return candidates.find((c): c is string => !!c && !variableProblem(c))!;
}

export interface QuickFrom extends PortRef {
  dir: 'in' | 'out';
}

/**
 * A node made from what was typed, at (x, y): beside the port the wire came from, and wired to
 * it. Null when nothing can be made.
 */
export function quickNode(p: Program, text: string, at: { x: number; y: number }, from?: QuickFrom, programs: string[] = []): { program: Program; id: string } | null {
  const kind = kindOfWord(text) ?? (isLiteral(text) ? 'value' : 'formula');
  let node: ProgramNode = newNode(kind, Math.round(at.x), Math.round(at.y), p);
  const incoming = from?.dir === 'out' ? nameOf(p, from) : 'x';
  if (kind === 'value' && isLiteral(text)) node = { ...node, formula: text.trim() } as ProgramNode;
  if (kind === 'formula') node = { ...node, formula: formulaFor(text, incoming, programs), label: undefined } as ProgramNode;
  if (kind === 'stop' && from?.dir === 'out') node = { ...node, formula: `${incoming}=1` } as ProgramNode;
  // A node made from an input port is drawn to its left, so its wire goes forward.
  if (from?.dir === 'in') node = { ...node, x: Math.round(at.x - nodeWidth(node) - 30) } as ProgramNode;
  let program = addNode(p, node);
  if (from?.dir === 'out') {
    const ins = portsOf(node).ins;
    const port = ins.find((q) => q.id === incoming) ?? ins[0];
    if (port) program = connect(program, { node: from.node, port: from.port }, { node: node.id, port: port.id });
  } else if (from?.dir === 'in') {
    if (portsOf(node).outs.some((q) => q.id === 'out')) program = connect(program, { node: node.id, port: 'out' }, { node: from.node, port: from.port });
  }
  return { program, id: node.id };
}

/** A step put in the middle of a wire, with the formula typed (a function's name alone is applied to the value). */
export function quickStep(p: Program, wireId: string, text: string, programs: string[] = []): { program: Program; id: string } | null {
  const r = insertStep(p, wireId);
  if (!r) return null;
  const step = r.program.nodes.find((n) => n.id === r.id);
  if (!step || step.kind !== 'formula' || !text.trim()) return r;
  return { program: updateNode(r.program, r.id, { formula: formulaFor(text, step.formula, programs) } as Partial<ProgramNode>), id: r.id };
}
