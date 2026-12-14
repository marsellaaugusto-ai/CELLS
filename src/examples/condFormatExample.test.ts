import { expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { conditionalLooks } from '../model/condFormat';
import { condFormatExample } from './condFormatExample';

it('el ejemplo de formato condicional pinta lo que dice', () => {
  const wb = condFormatExample();
  const ev = evaluateWorkbook(wb);
  const [anom, lots] = wb.sheets;
  const a = conditionalLooks(anom.layout?.conditional, ev.values[anom.id], ev.cond?.[anom.id]);
  // Every month of the grid is painted, and the yearly means too.
  expect(a.size).toBeGreaterThanOrEqual(16 * 13);
  const l = conditionalLooks(lots.layout?.conditional, ev.values[lots.id], ev.cond?.[lots.id]);
  const v = ev.values[lots.id];
  // The repeated batch (L-108) and the observations with «falla».
  const ids = Object.keys(v).filter((k) => /^A\d+$/.test(k) && v[k] === 'L-108');
  expect(ids).toHaveLength(2);
  ids.forEach((k) => expect(l.get(k)?.background).toBe('#FFEB9C'));
  expect(Object.keys(v).filter((k) => /^F\d+$/.test(k) && /falla/.test(String(v[k]))).every((k) => l.get(k)?.background === '#FFC7CE')).toBe(true);
  // Under 25 MPa: red bold text over its band.
  const weak = Object.keys(v).filter((k) => /^E([89]|1\d|2[0-5])$/.test(k) && typeof v[k] === 'number' && (v[k] as number) < 25);
  expect(weak.length).toBeGreaterThan(0);
  weak.forEach((k) => expect(l.get(k)).toMatchObject({ bold: true, color: '#9C0006', background: '#FFC7CE' }));
  // A slump out of 8–14 cm makes the whole row italic.
  const out = Object.keys(v).filter((k) => /^D([89]|1\d|2[0-5])$/.test(k) && ((v[k] as number) < 8 || (v[k] as number) > 14));
  expect(out.length).toBeGreaterThan(0);
  out.forEach((k) => expect(l.get(k.replace('D', 'B'))?.italic).toBe(true));
});
