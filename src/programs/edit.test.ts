import { describe, expect, it } from 'vitest';
import { addNode, connect, deleteNode, freeSpot, moveNode, newNode, updateNode } from './edit';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import type { IterateNode, Program } from './types';

const collatz = (): Program => programFrom(PROGRAM_TEMPLATES.find((t) => t.id === 'collatz')!, []);
const frameOf = (p: Program) => p.nodes.find((n): n is IterateNode => n.kind === 'iterate')!;

describe('editar programas', () => {
  it('un nodo soltado dentro de un marco queda adentro; sacado, queda afuera', () => {
    const p = collatz();
    const f = frameOf(p);
    const n = newNode('formula', 20, 400, p);
    let q = addNode(p, n);
    expect(q.nodes.find((m) => m.id === n.id)!.parent).toBeUndefined();
    q = moveNode(q, n.id, f.x + 60 - 20, f.y + 120 - 400);
    expect(q.nodes.find((m) => m.id === n.id)!.parent).toBe(f.id);
    q = moveNode(q, n.id, 0, 600);
    expect(q.nodes.find((m) => m.id === n.id)!.parent).toBeUndefined();
  });

  it('mover un marco mueve lo que tiene adentro', () => {
    const p = collatz();
    const f = frameOf(p);
    const inner = p.nodes.find((n) => n.parent === f.id)!;
    const q = moveNode(p, f.id, 30, 10);
    expect(q.nodes.find((n) => n.id === inner.id)).toMatchObject({ x: inner.x + 30, y: inner.y + 10, parent: f.id });
  });

  it('una entrada recibe un solo cable: el nuevo reemplaza al anterior', () => {
    const p = collatz();
    const f = frameOf(p);
    const c = p.nodes.find((n) => n.kind === 'cases')!;
    const q = connect(p, { node: f.id, port: 'cur:k' }, { node: c.id, port: 'n' });
    const into = q.wires.filter((w) => w.to.node === c.id && w.to.port === 'n');
    expect(into).toHaveLength(1);
    expect(into[0].from.port).toBe('cur:k');
  });

  it('borrar un marco deja lo de adentro en su lugar y quita sus cables', () => {
    const p = collatz();
    const f = frameOf(p);
    const q = deleteNode(p, f.id);
    expect(q.nodes.find((n) => n.kind === 'cases')!.parent).toBeUndefined();
    expect(q.wires.some((w) => w.from.node === f.id || w.to.node === f.id)).toBe(false);
  });

  it('renombrar un estado conserva sus cables', () => {
    const p = collatz();
    const f = frameOf(p);
    const q = updateNode(p, f.id, { states: ['m'], stop: 'm=1' } as Partial<IterateNode>);
    const ports = q.wires.flatMap((w) => [w.from, w.to]).filter((r) => r.node === f.id).map((r) => r.port).sort();
    expect(ports).toEqual(['cur:m', 'hist:m', 'in:m', 'motivo', 'next:m', 'pasos']);
  });

  it('una fórmula que deja de leer una variable pierde ese cable, pero no mientras está a medio escribir', () => {
    const p = collatz();
    const c = p.nodes.find((n) => n.kind === 'cases')!;
    const half = updateNode(p, c.id, { otherwise: '3*(' } as never);
    expect(half.wires).toHaveLength(p.wires.length);
    const q = updateNode(p, c.id, { cases: [{ when: 'VERDADERO', then: '1' }], otherwise: '2' } as never);
    expect(q.wires.some((w) => w.to.node === c.id)).toBe(false);
  });

  it('un nodo nuevo no tapa a otro', () => {
    const p = collatz();
    const c = p.nodes.find((n) => n.kind === 'cases')!;
    const n = newNode('output', c.x, c.y, p);
    const spot = freeSpot(p, n);
    expect(spot).not.toEqual({ x: c.x, y: c.y });
  });
});
