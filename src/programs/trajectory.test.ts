import { describe, expect, it } from 'vitest';
import { markScale, niceTicks, panBy, plotView, trajectoryOf, zoomAt } from './trajectory';

const view = plotView;

describe('recorrido de un Iterar', () => {
  it('lee el historial: complejos en el plano, reales por vuelta', () => {
    const t = trajectoryOf([['7+4i'], ['8+4i'], ['6-2i'], [{ error: '#VALUE!' }]])!;
    expect(t.complex).toBe(true);
    expect(t.points).toEqual([{ re: 7, im: 4 }, { re: 8, im: 4 }, { re: 6, im: -2 }]);
    expect(t.skipped).toBe(1);
    expect(trajectoryOf([[7], [22], [11]])!.complex).toBe(false);
    expect(trajectoryOf(5)).toBeNull();
    expect(trajectoryOf(undefined)).toBeNull();
  });

  it('marcas redondas en los ejes', () => {
    expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceTicks(-0.3, 0.3, 3)).toEqual([-0.2, 0, 0.2]);
  });

  it('en el plano, una unidad mide lo mismo en los dos ejes y el origen se ve', () => {
    const v = plotView([[5, 1], [6, 2]], 360, 320, 30, true);
    expect(v.px(1) - v.px(0)).toBeCloseTo(v.py(0) - v.py(1), 6);
    expect(v.x[0]).toBeLessThanOrEqual(0);
    expect(v.y[0]).toBeLessThanOrEqual(0);
  });

  it('acercar deja quieto el punto bajo el mouse', () => {
    const v = plotView([[0, 0], [10, 10]], 360, 320, 30, true);
    const px = v.px(3), py = v.py(4);
    const z = plotView([], 360, 320, 30, true, zoomAt(v, px, py, 0.5, 360, 320, 30));
    expect(z.px(3)).toBeCloseTo(px, 6);
    expect(z.py(4)).toBeCloseTo(py, 6);
    expect(z.x[1] - z.x[0]).toBeCloseTo((v.x[1] - v.x[0]) / 2, 6);
  });
});

describe('moving and zooming the Gráfico', () => {
  it('pans by pixels and grows the marks with the zoom, up to 3 times', () => {
    const all = view([[0, 0], [10, 10]], 220, 220, 10, false);
    const moved = panBy(all, 20, 0, 220, 220, 10);
    expect(moved.x[0]).toBeLessThan(all.x[0]);
    expect(markScale(all, all)).toBe(1);
    const close = view([], 220, 220, 10, false, { x: [0, 1], y: [0, 1] });
    expect(markScale(all, close)).toBeGreaterThan(2);
    expect(markScale(all, view([], 220, 220, 10, false, { x: [0, 0.001], y: [0, 0.001] }))).toBe(3);
  });
});
