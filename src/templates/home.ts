import type { Workbook } from '../model/types';
import { SheetDraft, workbook } from '../examples/draft';
import { bar, DATE, heads, HEAD, INPUT, MONEY, MONEY0, PCT, TOTAL } from './look';

// Plantillas para la casa: el presupuesto del mes, el registro de gastos y los gastos
// compartidos de un viaje o una casa.

export function monthlyBudget(): Workbook {
  const s = new SheetDraft('Presupuesto');
  s.title('A1', 'Presupuesto mensual');
  s.note('A2', 'Escribí lo que pensás cobrar y gastar (celdas verdes) y, a medida que pasa el mes, lo real. La diferencia y el porcentaje usado se calculan solos.');

  heads(s, 4, 'A', ['Ingresos', 'Presupuesto', 'Real', 'Diferencia']);
  const income: [string, number, number][] = [['Sueldo', 950000, 950000], ['Trabajos extra', 120000, 80000], ['Otros', 30000, 0]];
  income.forEach(([name, plan, real], i) => {
    const r = 5 + i;
    s.set(`A${r}`, name).set(`B${r}`, plan, { ...INPUT, numFmtCode: MONEY0 }).set(`C${r}`, real, { ...INPUT, numFmtCode: MONEY0 });
    s.set(`D${r}`, `=C${r}-B${r}`, { numFmtCode: MONEY0 });
  });
  s.set('A8', 'Total ingresos', TOTAL);
  for (const c of 'BCD') s.set(`${c}8`, `=SUMA(${c}5:${c}7)`, { ...TOTAL, numFmtCode: MONEY0 });

  heads(s, 10, 'A', ['Gastos', 'Presupuesto', 'Real', 'Disponible', '% usado']);
  const spend: [string, number, number][] = [
    ['Alquiler o cuota', 350000, 350000],
    ['Expensas', 60000, 62000],
    ['Luz, gas, agua e internet', 70000, 81000],
    ['Supermercado', 220000, 190000],
    ['Transporte', 60000, 45000],
    ['Salud', 50000, 50000],
    ['Educación', 40000, 40000],
    ['Salidas', 50000, 64000],
    ['Ropa', 30000, 0],
    ['Otros', 30000, 12000],
  ];
  spend.forEach(([name, plan, real], i) => {
    const r = 11 + i;
    s.set(`A${r}`, name).set(`B${r}`, plan, { ...INPUT, numFmtCode: MONEY0 }).set(`C${r}`, real, { ...INPUT, numFmtCode: MONEY0 });
    s.set(`D${r}`, `=B${r}-C${r}`, { numFmtCode: MONEY0 });
    s.set(`E${r}`, `=SI.ERROR(C${r}/B${r};0)`, { numFmtCode: PCT });
  });
  s.set('A21', 'Total gastos', TOTAL);
  for (const c of 'BCD') s.set(`${c}21`, `=SUMA(${c}11:${c}20)`, { ...TOTAL, numFmtCode: MONEY0 });
  s.set('E21', '=SI.ERROR(C21/B21;0)', { ...TOTAL, numFmtCode: PCT });
  bar(s, 'E11:E20', 'FFC4610F');

  s.set('A23', 'Ahorro del mes', HEAD).set('B23', 'Presupuesto', HEAD).set('C23', 'Real', HEAD);
  s.set('A24', 'Ingresos − gastos').set('B24', '=B8-B21', { bold: true, numFmtCode: MONEY0 }).set('C24', '=C8-C21', { bold: true, numFmtCode: MONEY0 });
  s.set('A25', 'Parte de los ingresos').set('B25', '=SI.ERROR(B24/B8;0)', { numFmtCode: PCT }).set('C25', '=SI.ERROR(C24/C8;0)', { numFmtCode: PCT });

  s.width('A', 'A', 210).width('B', 'D', 120).width('E', 'E', 90);
  s.layout.charts = [{ id: `${s.id}-gastos`, type: 'bar', range: 'A10:C20', title: 'Gastos: presupuesto y real' }];
  return workbook('Presupuesto mensual', s);
}

const CATEGORIES = ['Supermercado', 'Servicios', 'Transporte', 'Salud', 'Salidas', 'Hogar', 'Educación', 'Otros'];

export function expenseLog(): Workbook {
  const s = new SheetDraft('Gastos');
  s.title('A1', 'Control de gastos');
  s.note('A2', 'Anotá cada gasto en una fila nueva al final (la fecha como 15/01/2026). La categoría y el medio de pago se eligen de una lista. Con los ▾ de los títulos filtrás, y el resumen de la derecha se actualiza solo.');
  heads(s, 4, 'A', ['Fecha', 'Descripción', 'Categoría', 'Medio de pago', 'Monto']);
  const rows: [string, string, string, string, number][] = [
    ['02/01/2026', 'Compra del mes', 'Supermercado', 'Débito', 84500],
    ['03/01/2026', 'Carga SUBE', 'Transporte', 'Transferencia', 10000],
    ['05/01/2026', 'Luz', 'Servicios', 'Débito', 23400],
    ['07/01/2026', 'Farmacia', 'Salud', 'Crédito', 15800],
    ['10/01/2026', 'Cena con amigos', 'Salidas', 'Efectivo', 32000],
    ['12/01/2026', 'Verdulería', 'Supermercado', 'Efectivo', 12600],
    ['15/01/2026', 'Internet', 'Servicios', 'Débito', 19900],
    ['18/01/2026', 'Lamparitas', 'Hogar', 'Crédito', 8700],
  ];
  rows.forEach(([d, what, cat, pay, amount], i) => {
    const r = 5 + i;
    s.set(`A${r}`, d, { numFmtCode: DATE }).set(`B${r}`, what).set(`C${r}`, cat).set(`D${r}`, pay).set(`E${r}`, amount, { numFmtCode: MONEY });
  });
  s.choices('C5:C300', CATEGORIES).choices('D5:D300', ['Efectivo', 'Débito', 'Crédito', 'Transferencia', 'Billetera virtual']);
  s.style('A13:A300', { numFmtCode: DATE }).style('E13:E300', { numFmtCode: MONEY });
  s.filter('A4:E12').freeze(4);

  heads(s, 4, 'G', ['Categoría', 'Total', 'Parte']);
  CATEGORIES.forEach((cat, i) => {
    const r = 5 + i;
    s.set(`G${r}`, cat).set(`H${r}`, `=SUMAR.SI($C$5:$C$300;G${r};$E$5:$E$300)`, { numFmtCode: MONEY });
    s.set(`I${r}`, `=SI.ERROR(H${r}/$H$13;0)`, { numFmtCode: PCT });
  });
  s.set('G13', 'Total', TOTAL).set('H13', '=SUMA(H5:H12)', { ...TOTAL, numFmtCode: MONEY }).set('I13', '=SUMA(I5:I12)', { ...TOTAL, numFmtCode: PCT });
  s.set('G15', 'Gastos anotados').set('H15', '=CONTAR(E5:E300)');
  s.set('G16', 'Gasto más grande').set('H16', '=MAX(E5:E300)', { numFmtCode: MONEY });
  bar(s, 'H5:H12');

  s.width('A', 'A', 100).width('B', 'B', 190).width('C', 'D', 130).width('E', 'E', 110).width('F', 'F', 24).width('G', 'G', 150).width('H', 'H', 120).width('I', 'I', 70);
  s.layout.charts = [{ id: `${s.id}-torta`, type: 'pie', range: 'G4:H12', title: 'En qué se fue la plata' }];
  return workbook('Control de gastos', s);
}

export function sharedExpenses(): Workbook {
  const s = new SheetDraft('Gastos compartidos');
  s.title('A1', 'Gastos compartidos');
  s.note('A2', 'Para un viaje o una casa compartida: escribí quiénes participan y cada gasto con quién lo pagó. Abajo se ve cuánto puso cada uno y quién le debe a quién.');
  heads(s, 4, 'A', ['Participantes']);
  const people = ['Ana', 'Bruno', 'Carla', 'Diego'];
  people.forEach((p, i) => s.set(`A${5 + i}`, p, INPUT));
  s.style('A9:A10', INPUT);

  heads(s, 12, 'A', ['Gasto', 'Pagó', 'Monto']);
  const items: [string, string, number][] = [['Alojamiento', 'Ana', 240000], ['Nafta', 'Bruno', 65000], ['Supermercado', 'Carla', 58000], ['Excursión', 'Ana', 80000], ['Cena', 'Diego', 47000]];
  items.forEach(([what, who, amount], i) => s.set(`A${13 + i}`, what).set(`B${13 + i}`, who).set(`C${13 + i}`, amount, { numFmtCode: MONEY0 }));
  s.choices('B13:B60', [...people]);
  s.style('C18:C60', { numFmtCode: MONEY0 });

  heads(s, 4, 'E', ['Persona', 'Pagó', 'Le toca', 'Saldo', 'Qué hacer']);
  for (let i = 0; i < 6; i++) {
    const r = 5 + i, who = `$A${r}`;
    s.set(`E${r}`, `=SI(${who}="";"";${who})`);
    s.set(`F${r}`, `=SI(${who}="";"";SUMAR.SI($B$13:$B$60;${who};$C$13:$C$60))`, { numFmtCode: MONEY0 });
    s.set(`G${r}`, `=SI(${who}="";"";$F$12/$F$13)`, { numFmtCode: MONEY0 });
    s.set(`H${r}`, `=SI(${who}="";"";F${r}-G${r})`, { numFmtCode: MONEY0 });
    s.set(`I${r}`, `=SI(${who}="";"";SI(H${r}>0.5;"Le devuelven";SI(H${r}<-0.5;"Tiene que poner";"Está al día")))`);
  }
  s.set('E12', 'Total gastado', TOTAL).set('F12', '=SUMA(C13:C60)', { ...TOTAL, numFmtCode: MONEY0 });
  s.set('E13', 'Personas').set('F13', '=CONTARA(A5:A10)');
  bar(s, 'H5:H10', 'FF2E9E6B');

  s.width('A', 'A', 170).width('B', 'C', 110).width('D', 'D', 24).width('E', 'E', 110).width('F', 'H', 110).width('I', 'I', 170);
  return workbook('Gastos compartidos', s);
}
