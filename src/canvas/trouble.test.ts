import { expect, it } from 'vitest';
import { troubleSpots } from './trouble';

it('finds asymptotes, jumps and corners, and says what they are', () => {
  expect(troubleSpots((x) => 1 / (x - 1), -3, 4)[0]).toMatch(/x = 1 es una asíntota/);
  expect(troubleSpots((x) => Math.abs(x - 2), -1, 5)[0]).toMatch(/pico en x = 2/);
  expect(troubleSpots((x) => (x < 0.5 ? 0 : 1), -2, 3)[0]).toMatch(/salta en x = 0,5/);
  expect(troubleSpots(Math.sin, -5, 5)).toEqual([]);
  expect(troubleSpots((x) => x * Math.sin(x), -5, 5)).toEqual([]);
  expect(troubleSpots(Math.tan, -2, 2)[0]).toMatch(/asíntota/);
});
