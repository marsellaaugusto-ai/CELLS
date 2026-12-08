import { describe, expect, it } from 'vitest';
import { formulaRows, orderAndRoute } from './layout';

const crossingsOf = (names: string[], edges: [string, string][]) => orderAndRoute(names, formulaRows(names, edges), edges).crossings;

describe('orderAndRoute', () => {
  it('untangles a long row given in the worst order', () => {
    // Eight data formulas each feeding its own result; listed so every arrow crosses the others.
    const top = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'];
    const bottom = top.map((n) => n.replace('a', 'b')).reverse();
    const edges = top.map((n) => [n, n.replace('a', 'b')] as [string, string]);
    expect(crossingsOf([...top, ...bottom], edges)).toBe(0);
  });

  it('untangles arrows that skip rows', () => {
    const edges: [string, string][] = [['x', 'm'], ['y', 'n'], ['m', 'r'], ['n', 's'], ['x', 'r'], ['y', 's'], ['r', 'z'], ['s', 'z']];
    expect(crossingsOf(['y', 'x', 'n', 'm', 's', 'r', 'z'], edges)).toBe(0);
  });

  it('follows the order of the uses inside the target formula', () => {
    // z uses b first and a second: a and b should be placed b, a.
    const edges: [string, string][] = [['a', 'z'], ['b', 'z'], ['a', 'w'], ['b', 'w']];
    const names = ['a', 'b', 'z'];
    const { layers } = orderAndRoute(names, formulaRows(names, edges.slice(0, 2)), edges.slice(0, 2), { ports: { 'b>z': -0.25, 'a>z': 0.25 } });
    expect(layers[0]).toEqual(['b', 'a']);
  });

  it('places a medium diagram quickly', () => {
    const names = Array.from({ length: 30 }, (_, i) => `f${i}`);
    const edges: [string, string][] = [];
    for (let i = 6; i < 30; i++) edges.push([`f${(i * 7) % i}`, `f${i}`], [`f${(i * 3 + 1) % i}`, `f${i}`]);
    const t = performance.now();
    orderAndRoute(names, formulaRows(names, edges), edges);
    expect(performance.now() - t).toBeLessThan(1500);
  });
});

describe('rows of formulas in a loop', () => {
  it('a loop (a plate solved by iterating) gets rows instead of overflowing the stack (a bug the random clicks found)', () => {
    const names = ['a', 'b', 'c', 'd'];
    const edges: [string, string][] = [['a', 'b'], ['b', 'c'], ['c', 'a'], ['c', 'd']];
    const rows = formulaRows(names, edges);
    // The arrow that closes the loop is left out: b → c → a in a column, d below c.
    expect(rows).toEqual({ b: 0, c: 1, a: 2, d: 2 });
    expect(() => orderAndRoute(names, rows, edges)).not.toThrow();
  });
});
