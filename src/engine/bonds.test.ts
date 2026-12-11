import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from './evaluate';
import { newWorkbook } from '../model/types';
import { fromSerial } from './dayCount';

// Values from Excel's own help examples.
function calc(formulas: string[], cells: Record<string, string> = {}) {
  const wb = newWorkbook();
  for (const [k, raw] of Object.entries(cells)) wb.sheets[0].cells[k] = { raw };
  formulas.forEach((f, i) => (wb.sheets[0].cells[`A${i + 1}`] = { raw: `=${f}` }));
  const v = evaluateWorkbook(wb).values[wb.sheets[0].id];
  return formulas.map((_, i) => v[`A${i + 1}`] as number);
}
const near = (got: number, want: number, digits = 5) => expect(got).toBeCloseTo(want, digits);

describe('bonds and bills', () => {
  it('coupon dates and days', () => {
    const [bs, days, nc, ncd, num, pcd] = calc([
      'CUPON.DIAS.L1(FECHA(2011;1;25);FECHA(2011;11;15);2;1)',
      'CUPON.DIAS(FECHA(2011;1;25);FECHA(2011;11;15);2;1)',
      'CUPON.DIAS.L2(FECHA(2011;1;25);FECHA(2011;11;15);2;1)',
      'CUPON.FECHA.L2(FECHA(2011;1;25);FECHA(2011;11;15);2;1)',
      'CUPON.NUM(FECHA(2007;1;25);FECHA(2008;11;15);2;1)',
      'CUPON.FECHA.L1(FECHA(2011;1;25);FECHA(2011;11;15);2;1)',
    ]);
    expect([bs, days, nc, num]).toEqual([71, 181, 110, 4]);
    expect(fromSerial(ncd)).toEqual({ y: 2011, m: 5, d: 15 });
    expect(fromSerial(pcd)).toEqual({ y: 2010, m: 11, d: 15 });
  });

  it('price, yield and duration', () => {
    const [price, yld, dur, mdur] = calc([
      'PRECIO(FECHA(2008;2;15);FECHA(2017;11;15);0,0575;0,065;100;2;0)',
      'RENDTO(FECHA(2008;2;15);FECHA(2016;11;15);0,0575;95,04287;100;2;0)',
      'DURACION(FECHA(2018;7;1);FECHA(2048;1;1);0,08;0,09;2;1)',
      'DURACION.MODIF(FECHA(2008;1;1);FECHA(2016;1;1);0,08;0,09;2;1)',
    ]);
    near(price, 94.63436, 4);
    near(yld, 0.065, 5);
    near(dur, 10.9191453, 4);
    near(mdur, 5.73567, 4);
  });

  it('discounted securities and accrued interest', () => {
    const r = calc([
      'TASA.DESC(FECHA(2018;1;25);FECHA(2018;6;15);97,975;100;1)',
      'TASA.INT(FECHA(2008;2;15);FECHA(2008;5;15);1000000;1014420;2)',
      'PRECIO.DESCUENTO(FECHA(2008;2;16);FECHA(2008;3;1);0,0525;100;2)',
      'CANTIDAD.RECIBIDA(FECHA(2008;2;15);FECHA(2008;5;15);1000000;0,0575;2)',
      'RENDTO.DESC(FECHA(2008;2;16);FECHA(2008;3;1);99,795;100;2)',
      'PRECIO.VENCIMIENTO(FECHA(2008;2;15);FECHA(2008;4;13);FECHA(2007;11;11);0,061;0,061;0)',
      'RENDTO.VENCTO(FECHA(2008;3;15);FECHA(2008;11;3);FECHA(2007;11;8);0,0625;100,0123;0)',
      'INT.ACUM.V(FECHA(2008;4;1);FECHA(2008;6;15);0,1;1000;3)',
      'INT.ACUM(FECHA(2008;3;1);FECHA(2008;8;31);FECHA(2008;5;1);0,1;1000;2;0)',
    ]);
    near(r[0], 0.052420213, 6);
    near(r[1], 0.05768, 4);
    near(r[2], 99.79583, 4);
    near(r[3], 1014584.654, 2);
    near(r[4], 0.052823, 5);
    near(r[5], 99.98449888, 5);
    near(r[6], 0.060954, 5);
    near(r[7], 20.54794521, 5);
    near(r[8], 16.66666667, 5);
  });

  it('Treasury bills', () => {
    const [price, yld, eq] = calc([
      'LETRA.DE.TES.PRECIO(FECHA(2008;3;31);FECHA(2008;6;1);0,09)',
      'LETRA.DE.TES.RENDTO(FECHA(2008;3;31);FECHA(2008;6;1);98,45)',
      'LETRA.DE.TES.EQV.A.BONO(FECHA(2008;3;31);FECHA(2008;6;1);0,0914)',
    ]);
    near(price, 98.45, 6);
    near(yld, 0.091417, 5);
    near(eq, 0.094151, 5);
  });
});

describe('more financial functions', () => {
  it('match Excel', () => {
    const r = calc([
      'TIRM({-120000;39000;30000;21000;37000;46000};0,1;0,12)',
      'VF.PLAN(1;B1:B3)',
      'P.DURACION(0,025;2000;2200)',
      'RRI(96;10000;11000)',
      'DVS(2400;300;10*365;0;1)',
      'DVS(2400;300;10*12;0;1)',
      'DVS(2400;300;10;0;0,875;1,5)',
      'INT.PAGO.DIR(0,1/12;1;36;8000000)',
      'MONEDA.DEC(1,02;16)',
      'MONEDA.FRAC(1,125;16)',
    ], { B1: '0,09', B2: '0,11', B3: '0,1' });
    near(r[0], 0.126094, 5);
    near(r[1], 1.33089, 5);
    near(r[2], 3.86, 2);
    near(r[3], 0.0009933, 6);
    near(r[4], 1.32, 2);
    near(r[5], 40, 6);
    near(r[6], 315, 6);
    near(r[7], -64814.8148, 3);
    near(r[8], 1.125, 9);
    near(r[9], 1.02, 9);
  });

  it("Cells' project tools", () => {
    const [pb, dpb, pi, real, eq] = calc([
      'RECUPERO({-1000;300;400;500;600})',
      'RECUPERO.DESC(0,1;{-1000;300;400;500;600})',
      'INDICE.RENTABILIDAD(0,1;{-1000;300;400;500;600})',
      'TASA.REAL(0,12;0,05)',
      'TASA.EQUIV(0,02;12;1)',
    ]);
    near(pb, 2.6, 9); // 300 + 400 = 700, then 300 of 500
    // Discounted: 272.73, 330.58, 375.66 → 978.96; 21.04 of 409.81 more.
    near(dpb, 3 + (1000 - 300 / 1.1 - 400 / 1.21 - 500 / 1.331) / (600 / 1.4641), 9);
    near(pi, (300 / 1.1 + 400 / 1.21 + 500 / 1.331 + 600 / 1.4641) / 1000, 9);
    near(real, 1.12 / 1.05 - 1, 12);
    near(eq, 1.02 ** 12 - 1, 12);
  });
});
