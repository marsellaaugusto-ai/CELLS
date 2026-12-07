import { describe, expect, it } from 'vitest';
import { COLOR_SCALES, addColorScale, colorScales, removeColorScales } from './colorScales';

describe('color scales', () => {
  const rect = { r0: 0, c0: 0, r1: 2, c1: 0 }; // A1:A3
  const values = { A1: 0, A2: 50, A3: 100, B1: 7 };

  it('paints the smallest, middle and largest numbers with the three colors', () => {
    const cf = addColorScale(undefined, rect, COLOR_SCALES[0]);
    const out = colorScales(cf, values);
    expect(out.get('A1')!.background).toBe('rgb(44,123,182)');
    expect(out.get('A2')!.background).toBe('rgb(255,255,191)');
    expect(out.get('A3')!.background).toBe('rgb(215,25,28)');
    expect(out.has('B1')).toBe(false);
    expect(out.get('A2')!.color).toBe('#1b1b1b'); // dark text on a light color
  });

  it('removes only the scales of the selection', () => {
    const cf = addColorScale(undefined, rect, COLOR_SCALES[1]);
    expect(removeColorScales(cf, { r0: 5, c0: 5, r1: 5, c1: 5 })).toHaveLength(1);
    expect(removeColorScales(cf, rect)).toHaveLength(0);
  });
});
