import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { continuousBeam } from '../examples/beam';
import { bookHierarchy, sheetHierarchy } from './hierarchy';
import { bookLevel, sheetLevel, zoneLevel } from './levels';

describe('levels of the continuous beam', () => {
  const wb = continuousBeam();
  const ev = evaluateWorkbook(wb);
  const h = sheetHierarchy(wb, ev.values, wb.sheets[0]);
  const name = (_: string, proposed: string) => proposed;

  it('the book has one card, the sheet a card per zone', () => {
    expect(bookLevel(wb, bookHierarchy(wb, { [h.sheetId]: h })).cards).toHaveLength(1);
    const s = sheetLevel(wb, ev.values, h, name);
    expect(s.cards.length).toBe(h.zones.length);
    expect(s.cards.every((c) => c.target.level === 'zona')).toBe(true);
  });

  it('a zone draws its formulas with their equations, and touching one goes to its cell', () => {
    const z = h.zones.find((x) => x.units.some((id) => id.endsWith('K29:K31') || id.endsWith('!K29')))!;
    const m = zoneLevel(wb, ev.values, h, z.id, name);
    const theta = m.cards.find((c) => c.code.startsWith('K29'))!;
    expect(theta.tex).toMatch(/\^\{-1\}/);
    expect(theta.target).toMatchObject({ level: 'celda', key: 'K29' });
    // every pill is read by some card
    const used = new Set(m.cards.flatMap((c) => c.inputs.map((x) => x.id)));
    expect(m.pills.every((p) => used.has(p.id))).toBe(true);
  });
});
