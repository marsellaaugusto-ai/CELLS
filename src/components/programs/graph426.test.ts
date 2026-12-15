import { describe, expect, it } from 'vitest';
import { MAX_COMPARE, startsIn } from './TrajectoryPanel';
import { plotView } from '../../programs/trajectory';
import { exactComplexText, exactText } from '../../engine/exact';

describe('starting values written in the box', () => {
  it('reads one or several, separated by ; or spaces', () => {
    expect(startsIn('1+2i')).toEqual(['1+2i']);
    expect(startsIn('1+2i; 6+4i 5')).toEqual(['1+2i', '6+4i', '5']);
  });
  it('reads a run of whole numbers', () => {
    expect(startsIn('1..5')).toEqual(['1', '2', '3', '4', '5']);
    expect(startsIn('3..1')).toEqual(['3', '2', '1']);
    expect(startsIn('1..500')!.length).toBe(MAX_COMPARE);
  });
  it('says when one is not a number', () => {
    expect(startsIn('1+2i; hola')).toBeNull();
  });
});

describe('the complex plane keeps its scale', () => {
  it('a wider drawing shows more of Re, with the same unit across and up', () => {
    const range = { x: [-10, 10] as [number, number], y: [-5, 5] as [number, number] };
    for (const w of [400, 900]) {
      const v = plotView([], w, 300, 20, true, range);
      const across = (v.px(1) - v.px(0));
      const up = (v.py(0) - v.py(1));
      expect(across).toBeCloseTo(up, 6);
    }
    const wide = plotView([], 900, 300, 20, true, range);
    expect(wide.x[1] - wide.x[0]).toBeGreaterThan(20);
  });
});

describe('numbers next to 0 are not √0', () => {
  it('leaves what rounding leaves in decimal', () => {
    expect(exactText(6e-10)).toBeNull();
    expect(exactComplexText({ re: 0.9999999994, im: 6e-10 })).toBeNull();
    expect(exactComplexText({ re: 37 / 16, im: 27 / 16 })).toBe('(37/16)+(27/16)i');
  });
});
