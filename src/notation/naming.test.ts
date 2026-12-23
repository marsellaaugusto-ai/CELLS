import { describe, expect, it } from 'vitest';
import { proposeFromHeader, withIndex } from './naming';

describe('withIndex', () => {
  it('adds the index after the subscript the name already has', () => {
    expect(withIndex('K_{z}', 'i')).toBe('K_{z,i}');
    expect(withIndex('T', 'i,j')).toBe('{T}_{i,j}');
  });
  it('takes the index once when the header already carries it (Wi, Qi)', () => {
    expect(withIndex('W_{i}', 'i')).toBe('W_{i}');
    expect(withIndex('Q_{i}', 'i-1')).toBe('Q_{i-1}');
  });
});

describe('proposeFromHeader', () => {
  it('a unit names nothing', () => {
    expect(proposeFromHeader('ton/m2')).toBeNull();
    expect(proposeFromHeader('b (m)')).toBe('b');
  });
});
