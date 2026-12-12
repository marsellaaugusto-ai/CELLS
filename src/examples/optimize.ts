import type { Workbook } from '../model/types';
import type { SolverSpec } from '../solver/model';
import { SheetDraft, workbook } from './draft';

// Optimization with Explorar → Solver: a furniture shop's production mix (linear, with whole
// numbers: solved exactly by the simplex method) and the can that uses the least tin for its
// volume (not linear: a numeric search). The first one comes with the Solver already set up.

const IN = { tint: 'teal' as const, bold: true };
const HEAD = { bold: true, tint: 'blue' as const };
const MONEY = '$ #,##0';

function production(): SheetDraft {
  const s = new SheetDraft('Producción');
  s.title('A1', 'Mezcla de producción de una carpintería');
  s.note('A2', 'Cuántas mesas, sillas y estantes hacer para ganar lo más posible con la madera y las horas de taller que hay. Abrí Explorar → Solver y tocá Resolver: ya está armado.');
  ['Producto', 'Mesas', 'Sillas', 'Estantes'].forEach((h, c) => s.set(`${'ABCD'[c]}4`, h, HEAD));
  s.set('A5', 'Cantidad a hacer').set('B5', 0, IN).set('C5', 0, IN).set('D5', 0, IN);
  s.set('A6', 'Ganancia por unidad').set('B6', 160, { numFmtCode: MONEY }).set('C6', 40, { numFmtCode: MONEY }).set('D6', 90, { numFmtCode: MONEY });

  ['Recurso', 'Mesas', 'Sillas', 'Estantes', 'Usado', 'Disponible'].forEach((h, c) => s.set(`${'ABCDEF'[c]}8`, h, HEAD));
  const resources: [string, number[], number][] = [
    ['Madera (m²)', [4, 1, 3], 130],
    ['Carpintería (h)', [3, 1, 2], 95],
    ['Pintura (h)', [2, 1, 1], 50],
  ];
  resources.forEach(([name, use, have], i) => {
    const r = 9 + i;
    s.set(`A${r}`, name);
    use.forEach((u, c) => s.set(`${'BCD'[c]}${r}`, u));
    s.set(`E${r}`, `=SUMAPRODUCTO($B$5:$D$5;B${r}:D${r})`).set(`F${r}`, have, IN);
  });
  s.set('A13', 'Sillas que piden las mesas').set('B13', 2, IN).set('C13', '=B13*B5');
  s.note('D13', 'Cada mesa sale con al menos 2 sillas.');
  s.set('A15', 'Ganancia total', { bold: true }).set('B15', '=SUMAPRODUCTO(B5:D5;B6:D6)', { bold: true, numFmtCode: MONEY });
  s.width('A', 'A', 190);
  s.width('B', 'F', 90);
  return s;
}

function can(): SheetDraft {
  const s = new SheetDraft('Lata');
  s.title('A1', 'La lata que usa menos chapa');
  s.note('A2', 'Para guardar 1 litro, ¿qué radio gasta menos chapa? No es lineal: en Solver elegí B8 como objetivo, Mínimo, cambiando B5. La respuesta: la altura igual al diámetro.');
  s.set('A4', 'Volumen (cm³)').set('B4', 1000, IN);
  s.set('A5', 'Radio (cm)').set('B5', 3, { ...IN, numFmtCode: '0.000' });
  s.set('A6', 'Altura (cm)').set('B6', '=B4/(PI()*B5^2)', { numFmtCode: '0.000' });
  s.set('A7', 'Diámetro (cm)').set('B7', '=2*B5', { numFmtCode: '0.000' });
  s.set('A8', 'Chapa (cm²)', { bold: true }).set('B8', '=2*PI()*B5^2+2*PI()*B5*B6', { bold: true, numFmtCode: '0.0' });
  s.width('A', 'A', 150);
  s.width('B', 'B', 100);
  return s;
}

export function optimization(): Workbook {
  const wb = workbook('Optimización', production(), can());
  const solver: SolverSpec = {
    sheetId: wb.sheets[0].id,
    objective: 'B15',
    sense: 'max',
    vars: 'B5:D5',
    constraints: [
      { left: 'E9:E11', op: '<=', right: 'F9:F11' },
      { left: 'C5', op: '>=', right: 'C13' },
      { left: 'B5:D5', op: 'int', right: '' },
    ],
    nonNegative: true,
  };
  return { ...wb, solver };
}
