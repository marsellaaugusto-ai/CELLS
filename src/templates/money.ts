import type { Workbook } from '../model/types';
import { SheetDraft, workbook } from '../examples/draft';
import { HEAD, INPUT, MONEY0, TOTAL } from './look';

// Plantilla de finanzas: el flujo de caja de un año, mes a mes, con el saldo que queda.

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const COLS = 'BCDEFGHIJKLM';

export function cashFlow(): Workbook {
  const s = new SheetDraft('Flujo de caja');
  s.title('A1', 'Flujo de caja del año');
  s.note('A2', 'Escribí lo que entra y lo que sale cada mes (celdas verdes). El neto, el saldo y el total del año se calculan solos; la columna Tendencia dibuja cada fila.');
  s.set('A4', 'Saldo al empezar').set('B4', 500000, { ...INPUT, numFmtCode: MONEY0 });

  s.set('A6', 'Concepto', HEAD);
  MONTHS.forEach((m, i) => s.set(`${COLS[i]}6`, m, { ...HEAD, align: 'right' }));
  s.set('N6', 'Total', { ...HEAD, align: 'right' }).set('O6', 'Tendencia', HEAD);

  const block = (title: string, first: number, rows: [string, number, number][]) => {
    s.set(`A${first}`, title, { bold: true });
    rows.forEach(([name, base, growth], k) => {
      const r = first + 1 + k;
      s.set(`A${r}`, name);
      COLS.split('').forEach((c, i) => s.set(`${c}${r}`, Math.round(base * (1 + growth) ** i / 1000) * 1000, { ...INPUT, numFmtCode: MONEY0 }));
      s.set(`N${r}`, `=SUMA(B${r}:M${r})`, { bold: true, numFmtCode: MONEY0 });
    });
    const tot = first + 1 + rows.length;
    s.set(`A${tot}`, `Total ${title.toLowerCase()}`, TOTAL);
    for (const c of `${COLS}N`) s.set(`${c}${tot}`, `=SUMA(${c}${first + 1}:${c}${tot - 1})`, { ...TOTAL, numFmtCode: MONEY0 });
    return tot;
  };
  const inTot = block('Ingresos', 7, [['Ventas', 1200000, 0.03], ['Servicios', 300000, 0.02], ['Otros ingresos', 50000, 0]]);
  const outTot = block('Egresos', inTot + 2, [['Sueldos', 650000, 0.025], ['Alquiler', 250000, 0.02], ['Proveedores', 380000, 0.03], ['Impuestos', 160000, 0.03], ['Otros gastos', 90000, 0.01]]);

  const net = outTot + 2, bal = net + 1;
  s.set(`A${net}`, 'Neto del mes', { bold: true });
  s.set(`A${bal}`, 'Saldo al final del mes', { bold: true });
  COLS.split('').forEach((c, i) => {
    s.set(`${c}${net}`, `=${c}${inTot}-${c}${outTot}`, { bold: true, numFmtCode: MONEY0 });
    s.set(`${c}${bal}`, i === 0 ? `=$B$4+B${net}` : `=${COLS[i - 1]}${bal}+${c}${net}`, { numFmtCode: MONEY0 });
  });
  s.set(`N${net}`, `=SUMA(B${net}:M${net})`, { bold: true, numFmtCode: MONEY0 });
  s.set(`N${bal}`, `=M${bal}`, { bold: true, numFmtCode: MONEY0 });

  // A sparkline for every row with numbers.
  const groups = [[8, inTot], [inTot + 3, outTot], [net, bal]].map(([a, b], i) => ({
    id: `${s.id}-t${i}`, type: 'line' as const, data: `B${a}:M${b}`, at: `O${a}:O${b}`, marks: { high: true, low: true },
  }));
  s.layout.sparklines = groups;
  s.freeze(6, 1);
  s.width('A', 'A', 190).width('B', 'N', 105).width('O', 'O', 110);
  s.layout.charts = [{ id: `${s.id}-saldo`, type: 'line', range: `A${bal}:M${bal}`, title: 'Saldo al final de cada mes', byRow: true }];
  return workbook('Flujo de caja', s);
}
