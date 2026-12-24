import { describe, expect, it } from 'vitest';
import { shortValue } from './sample';

describe('shortValue', () => {
  it('shows a complex number with both parts and a decimal comma', () => {
    expect(shortValue('0.2626953125+0.474609375i')).toBe('0,262695+0,474609i');
    expect(shortValue('2.5-1i')).toBe('2,5−i');
  });
  it('leaves real numbers and texts as they were', () => {
    expect(shortValue(0.5)).toBe('0,5');
    expect(shortValue('hola')).toBe('hola');
  });
});
