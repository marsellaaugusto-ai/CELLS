import { describe, expect, it } from 'vitest';
import { convert, describeDim, over, parseUnit, plainer, power, sameDim, times, valueWithUnit } from './units';

const u = (s: string) => {
  const x = parseUnit(s);
  if (!x) throw new Error(`no unit: ${s}`);
  return x;
};

describe('reading units', () => {
  it('symbols, prefixes, products, quotients, powers and parentheses', () => {
    expect(u('kN').scale).toBe(1000);
    expect(u('MPa').scale).toBe(1e6);
    expect(sameDim(u('kN·m').dim, u('J').dim)).toBe(true);
    expect(sameDim(u('kN*m').dim, u('N m').dim)).toBe(true);
    expect(sameDim(u('m/s^2').dim, u('m/s²').dim)).toBe(true);
    expect(sameDim(u('kg/(m·s)').dim, u('Pa·s').dim)).toBe(true);
    expect(u('1/s').dim).toEqual(u('Hz').dim);
    expect(u('cm²').scale).toBeCloseTo(1e-4, 12);
    expect(u('km/h').scale).toBeCloseTo(1000 / 3600, 12);
    expect(u('m/s^2').label).toBe('m/s²');
    expect(u('kN*m').label).toBe('kN·m');
  });

  it('is not fooled by text', () => {
    expect(parseUnit('hola')).toBeNull();
    expect(parseUnit('kN·')).toBeNull();
    expect(parseUnit('')).toBeNull();
    expect(parseUnit('m/(s')).toBeNull();
  });
});

describe('working with units', () => {
  it('multiplies, divides and raises, keeping a readable label', () => {
    expect(times(u('kN'), u('m')).label).toBe('kN·m');
    expect(over(u('m'), u('s')).label).toBe('m/s');
    expect(over(u('kN·m'), u('m²')).label).toBe('kN·m/m²');
    expect(power(u('m'), 2).label).toBe('m²');
    expect(sameDim(over(times(u('kN'), u('m')), u('m³')).dim, u('kPa').dim)).toBe(true);
    expect(describeDim(u('N').dim)).toBe('L·M·T⁻²');
  });

  it('converts between units of one quantity, temperatures too', () => {
    expect(convert(1, u('km'), u('m'))).toBe(1000);
    expect(convert(72, u('km/h'), u('m/s'))).toBeCloseTo(20, 12);
    expect(convert(1, u('kgf'), u('N'))).toBeCloseTo(9.80665, 10);
    expect(convert(100, u('°C'), u('K'))).toBeCloseTo(373.15, 10);
    expect(convert(212, u('°F'), u('°C'))).toBeCloseTo(100, 10);
    expect(convert(1, u('m'), u('s'))).toBeNull();
  });

  it('reads a value with its unit, and leaves percentages and text alone', () => {
    expect(valueWithUnit('12 kN')).toMatchObject({ value: 12, unit: { label: 'kN' } });
    expect(valueWithUnit('2,5 m/s²')).toMatchObject({ value: 2.5, unit: { label: 'm/s²' } });
    expect(valueWithUnit('-3e-2 kg')?.value).toBe(-0.03);
    expect(valueWithUnit('12 %')).toBeNull();
    expect(valueWithUnit('12 manzanas')).toBeNull();
    expect(valueWithUnit('Tornillo M8')).toBeNull();
  });

  it('reads a compound result in the SI unit of its quantity', () => {
    expect(plainer(0.054, u('kN·m/cm³'))).toBe('54 MPa');
    expect(plainer(13.5, u('kN·m'))).toBe('13,5 kJ');
    expect(plainer(3, u('m'))).toBeNull();
    expect(plainer(20, u('°C'))).toBeNull();
  });
});

describe('units for physics and chemistry', () => {
  it('reads the newer units with their prefixes', () => {
    expect(parseUnit('cP')!.scale).toBeCloseTo(1e-3);
    expect(parseUnit('mM')!.scale).toBeCloseTo(1);
    expect(sameDim(parseUnit('µS')!.dim, parseUnit('A/V')!.dim)).toBe(true);
    expect(parseUnit('Å')!.scale).toBe(1e-10);
    expect(convert(1, parseUnit('ksi')!, parseUnit('MPa')!)).toBeCloseTo(6.894757, 5);
    expect(convert(60, parseUnit('rpm')!, parseUnit('Hz')!)).toBeCloseTo(1);
    expect(convert(491.67, parseUnit('°R')!, parseUnit('K')!)).toBeCloseTo(273.15, 2);
  });

  it('does not read ambiguous symbols from typed text', () => {
    expect(valueWithUnit('5 M')).toBeNull();
    expect(valueWithUnit('3 u')).toBeNull();
    expect(valueWithUnit('12 ppm')?.unit.label).toBe('ppm');
    expect(valueWithUnit('0,5 mM')?.value).toBe(0.5);
  });
});
