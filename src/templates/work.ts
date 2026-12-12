import type { Workbook } from '../model/types';
import { SheetDraft, workbook } from '../examples/draft';
import { bar, DATE, heads, HEAD, INPUT, MONEY, PCT, redToGreen, TIME, TOTAL } from './look';

// Plantillas para el trabajo: un presupuesto o factura, el inventario, una lista de tareas y el
// registro de horas trabajadas.

export function invoice(): Workbook {
  const s = new SheetDraft('Factura');
  s.set('A1', 'Tu negocio', { bold: true, fontSize: 18 });
  s.set('A2', 'Dirección · teléfono · correo', { color: '#8a8f98' });
  s.set('D1', 'PRESUPUESTO', { bold: true, fontSize: 18, align: 'right' }).wide('D1', 2);
  s.set('D3', 'Número').set('E3', 1, { ...INPUT, align: 'right' });
  s.set('D4', 'Fecha').set('E4', '=HOY()', { ...INPUT, numFmtCode: DATE });
  s.set('D5', 'Válido hasta').set('E5', '=E4+15', { numFmtCode: DATE });

  s.set('A4', 'Para', HEAD);
  s.set('A5', 'Nombre del cliente', INPUT).set('A6', 'CUIT o DNI', INPUT).set('A7', 'Dirección', INPUT);

  heads(s, 9, 'A', ['Descripción', 'Cantidad', 'Precio unitario', 'Descuento', 'Importe']);
  const items: [string, number, number, number][] = [['Instalación eléctrica', 1, 180000, 0], ['Cable 2,5 mm (metro)', 40, 950, 0.1], ['Tomacorrientes', 6, 4200, 0]];
  for (let i = 0; i < 10; i++) {
    const r = 10 + i, it = items[i];
    if (it) s.set(`A${r}`, it[0]).set(`B${r}`, it[1]).set(`C${r}`, it[2]).set(`D${r}`, it[3]);
    s.style(`A${r}:D${r}`, INPUT).style(`C${r}`, { numFmtCode: MONEY }).style(`D${r}`, { numFmtCode: PCT });
    s.set(`E${r}`, `=SI(A${r}="";"";B${r}*C${r}*(1-D${r}))`, { numFmtCode: MONEY });
  }
  s.set('D21', 'Subtotal').set('E21', '=SUMA(E10:E19)', { numFmtCode: MONEY });
  s.set('C22', 'IVA').set('D22', 0.21, { ...INPUT, numFmtCode: PCT }).set('E22', '=E21*D22', { numFmtCode: MONEY });
  s.set('D23', 'Total', { ...TOTAL, fontSize: 13 }).set('E23', '=E21+E22', { ...TOTAL, fontSize: 13, numFmtCode: MONEY });
  s.note('A25', 'Forma de pago: transferencia o efectivo. Gracias por tu confianza.', { italic: true });
  s.width('A', 'A', 260).width('B', 'B', 80).width('C', 'C', 120).width('D', 'D', 100).width('E', 'E', 130);
  return workbook('Presupuesto o factura', s);
}

export function inventory(): Workbook {
  const s = new SheetDraft('Inventario');
  s.title('A1', 'Inventario');
  s.note('A2', 'Cargá cada producto con su stock y el mínimo que querés tener. «Reponer» aparece cuando el stock llega al mínimo; filtrá por esa columna para armar el pedido.');
  heads(s, 4, 'A', ['Código', 'Producto', 'Categoría', 'Stock', 'Mínimo', 'Costo', 'Valor', 'Estado']);
  const items: [string, string, string, number, number, number][] = [
    ['A-001', 'Yerba 1 kg', 'Almacén', 24, 10, 4200],
    ['A-002', 'Azúcar 1 kg', 'Almacén', 8, 10, 1300],
    ['A-003', 'Fideos 500 g', 'Almacén', 40, 15, 1100],
    ['B-001', 'Agua 2 l', 'Bebidas', 12, 12, 900],
    ['B-002', 'Gaseosa 1,5 l', 'Bebidas', 30, 12, 2100],
    ['L-001', 'Lavandina 1 l', 'Limpieza', 5, 6, 1000],
    ['L-002', 'Detergente', 'Limpieza', 18, 6, 1600],
  ];
  for (let i = 0; i < 30; i++) {
    const r = 5 + i, it = items[i];
    if (it) it.forEach((v, c) => s.set(`${'ABCDEF'[c]}${r}`, v));
    s.style(`F${r}`, { numFmtCode: MONEY });
    s.set(`G${r}`, `=SI(B${r}="";"";D${r}*F${r})`, { numFmtCode: MONEY });
    s.set(`H${r}`, `=SI(B${r}="";"";SI(D${r}<=E${r};"Reponer";"OK"))`);
  }
  s.choices('C5:C200', ['Almacén', 'Bebidas', 'Limpieza', 'Perfumería', 'Otros']);
  s.filter('A4:H11').freeze(4);
  bar(s, 'D5:D34', 'FF2E9E6B');

  heads(s, 4, 'J', ['Resumen', '']);
  s.set('J5', 'Productos').set('K5', '=CONTARA(B5:B200)');
  s.set('J6', 'A reponer').set('K6', '=CONTAR.SI(H5:H200;"Reponer")', { bold: true });
  s.set('J7', 'Valor del stock').set('K7', '=SUMA(G5:G200)', { numFmtCode: MONEY, bold: true });
  s.width('A', 'A', 80).width('B', 'B', 170).width('C', 'C', 110).width('D', 'E', 80).width('F', 'G', 110).width('H', 'H', 90).width('I', 'I', 24).width('J', 'J', 130).width('K', 'K', 120);
  return workbook('Inventario', s);
}

export function taskList(): Workbook {
  const s = new SheetDraft('Tareas');
  s.title('A1', 'Lista de tareas');
  s.note('A2', 'Una tarea por fila. La prioridad y el estado se eligen de una lista; los días que faltan se cuentan desde hoy. Filtrá por responsable o por estado con los ▾.');
  heads(s, 4, 'A', ['Tarea', 'Responsable', 'Prioridad', 'Vence', 'Estado', 'Faltan (días)']);
  const tasks: [string, string, string, string, string][] = [
    ['Definir el alcance', 'Ana', 'Alta', '=HOY()-3', 'Hecha'],
    ['Pedir presupuestos', 'Bruno', 'Alta', '=HOY()+2', 'En curso'],
    ['Armar el cronograma', 'Ana', 'Media', '=HOY()+5', 'Pendiente'],
    ['Comprar materiales', 'Carla', 'Media', '=HOY()+9', 'Pendiente'],
    ['Revisión final', 'Bruno', 'Baja', '=HOY()+20', 'Pendiente'],
  ];
  for (let i = 0; i < 40; i++) {
    const r = 5 + i, t = tasks[i];
    if (t) t.forEach((v, c) => s.set(`${'ABCDE'[c]}${r}`, v));
    s.style(`D${r}`, { numFmtCode: DATE });
    s.set(`F${r}`, `=SI(O(A${r}="";E${r}="Hecha";D${r}="");"";D${r}-HOY())`);
  }
  s.choices('C5:C44', ['Alta', 'Media', 'Baja']).choices('E5:E44', ['Pendiente', 'En curso', 'Hecha']);
  s.filter('A4:F9').freeze(4);
  redToGreen(s, 'F5:F44');

  heads(s, 4, 'H', ['Avance', '']);
  s.set('H5', 'Tareas').set('I5', '=CONTARA(A5:A44)');
  s.set('H6', 'Hechas').set('I6', '=CONTAR.SI(E5:E44;"Hecha")');
  s.set('H7', 'Vencidas').set('I7', '=CONTAR.SI(F5:F44;"<0")', { color: '#c4610f', bold: true });
  s.set('H8', 'Avance').set('I8', '=SI.ERROR(I6/I5;0)', { numFmtCode: PCT, bold: true });
  bar(s, 'I8');
  s.width('A', 'A', 220).width('B', 'B', 120).width('C', 'C', 90).width('D', 'D', 100).width('E', 'E', 100).width('F', 'F', 100).width('G', 'G', 24).width('H', 'H', 100).width('I', 'I', 80);
  return workbook('Lista de tareas', s);
}

export function timesheet(): Workbook {
  const s = new SheetDraft('Horas');
  s.title('A1', 'Registro de horas');
  s.note('A2', 'Anotá la entrada y la salida (como 8:30) y los minutos de descanso. Las horas del día, el total y lo que se cobra se calculan solos.');
  s.set('A4', 'Valor de la hora').set('B4', 9500, { ...INPUT, numFmtCode: MONEY });
  heads(s, 6, 'A', ['Fecha', 'Entrada', 'Salida', 'Descanso (min)', 'Horas']);
  const days: [string, string, string, number][] = [
    ['05/01/2026', '08:30', '17:00', 30],
    ['06/01/2026', '09:00', '18:15', 45],
    ['07/01/2026', '08:45', '16:30', 30],
  ];
  for (let i = 0; i < 31; i++) {
    const r = 7 + i, d = days[i];
    if (d) s.set(`A${r}`, d[0]).set(`B${r}`, d[1]).set(`C${r}`, d[2]).set(`D${r}`, d[3]);
    s.style(`A${r}`, { numFmtCode: DATE }).style(`B${r}:C${r}`, { numFmtCode: TIME });
    s.set(`E${r}`, `=SI(O(B${r}="";C${r}="");"";REDONDEAR((C${r}-B${r})*24-D${r}/60;2))`, { numFmtCode: '0.00' });
  }
  s.set('A39', 'Total', TOTAL).set('E39', '=SUMA(E7:E37)', { ...TOTAL, numFmtCode: '0.00' });
  s.set('A40', 'A cobrar', TOTAL).set('E40', '=E39*B4', { ...TOTAL, numFmtCode: MONEY });
  s.freeze(6);
  bar(s, 'E7:E37');
  s.width('A', 'A', 110).width('B', 'C', 90).width('D', 'D', 120).width('E', 'E', 90);
  return workbook('Registro de horas', s);
}
