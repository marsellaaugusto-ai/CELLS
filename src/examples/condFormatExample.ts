import { STYLES, addRules, bandRules, kindRule, paletteNamed, rectsOf, scaleRule } from '../model/condFormat';
import type { Workbook } from '../model/types';
import type { View3DSpec } from '../view3d/types';
import { SheetDraft, at, col, workbook } from './draft';

// Conditional formatting that says something: temperature anomalies painted with a diverging
// palette centered on 0 (warm and cold apart, the same colors in the 3D view), and a quality
// control of concrete batches with bands, thresholds read from cells, repeated ids and failures.

/** Where the anomaly grid sits (0-based): years down, months across. */
export const ANOM = { r0: 5, c0: 1, years: 16, from: 2010 } as const;

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/** A warming trend with a yearly wobble and a fixed pseudo-random noise (same every time). */
const anomaly = (y: number, m: number) =>
  +(-0.55 + 0.075 * y + 0.25 * Math.sin((2 * Math.PI * y) / 5.3 + 1) + 0.35 * Math.sin(12.9898 * (y * 12 + m) + 4.1) * Math.sin(78.233 * (m + 1))).toFixed(2);

function anomalies(): SheetDraft {
  const s = new SheetDraft('Anomalías');
  s.title('A1', 'Anomalías de temperatura (°C respecto de 1991–2020)');
  s.note('A2', 'Datos de práctica. La escala divergente deja el 0 en gris: rojo es más cálido que lo normal, azul más frío. Con una escala de un solo color el 0 no se vería.');
  s.note('A3', 'Consigna: en Formato → Formato condicional, cambiá el centro a =PROMEDIO($B$6:$M$21) y compará. La vista 3D usa los mismos colores que la hoja.');
  const { r0, c0, years, from } = ANOM;
  s.set(at(r0 - 1, c0 - 1), 'Año', { bold: true, align: 'center' });
  MONTHS.forEach((m, j) => s.set(at(r0 - 1, c0 + j), m, { bold: true, align: 'center' }));
  s.set(at(r0 - 1, c0 + 12), 'Media', { bold: true, align: 'center' });
  for (let y = 0; y < years; y++) {
    const r = r0 + y;
    s.set(at(r, c0 - 1), from + y, { bold: true, align: 'center', numFmtCode: '0' });
    for (let m = 0; m < 12; m++) s.set(at(r, c0 + m), anomaly(y, m), { numFmtCode: '0.00', align: 'center' });
    s.set(at(r, c0 + 12), `=PROMEDIO(${at(r, c0)}:${at(r, c0 + 11)})`, { numFmtCode: '0.00', align: 'center', bold: true });
  }
  const grid = `${at(r0, c0)}:${at(r0 + years - 1, c0 + 11)}`;
  const means = `${at(r0, c0 + 12)}:${at(r0 + years - 1, c0 + 12)}`;
  const div = paletteNamed('Azul ↔ rojo')!;
  let cond = addRules([], rectsOf(grid)[0], [scaleRule(div, { kind: 'min' }, { kind: 'max' }, { kind: 'num', value: 0 })]);
  // The yearly means: the three warmest in bold, over a sequential palette.
  cond = addRules(cond, rectsOf(means)[0], [{ type: 'top10', rank: 3, style: { font: { bold: true, color: { argb: 'FF7F0000' } } } }]);
  cond = addRules(cond, rectsOf(means)[0], [scaleRule(paletteNamed('Magma')!, { kind: 'min' }, { kind: 'max' })]);
  s.layout.conditional = cond;
  s.width(col(c0), col(c0 + 12), 52);
  s.width('A', 'A', 64);
  const views: View3DSpec[] = [{ id: `${s.id}-anom`, kind: 'bars', title: 'Anomalías por año y mes', range: grid, heat: true }];
  s.layout.views3d = views;
  return s;
}

/** The batches table (0-based): header row and first data row. */
export const LOTS = { head: 6, n: 18 } as const;

function batches(): SheetDraft {
  const s = new SheetDraft('Lotes');
  s.title('A1', 'Control de lotes de hormigón');
  s.note('A2', 'Cada regla mira algo distinto: menos que lo pedido (celda E3) en rojo, bandas de resistencia en azules, lotes repetidos, observaciones con «falla», y una fórmula propia que marca la fila entera cuando el asentamiento se sale del rango.');
  s.set('A3', 'Resistencia pedida (MPa)').set('E3', 25, { bold: true, tint: 'teal' });
  s.set('A4', 'Asentamiento (cm) entre').set('E4', 8, { bold: true, tint: 'teal' }).set('F4', 14, { bold: true, tint: 'teal' });
  const { head, n } = LOTS;
  ['Lote', 'Fecha', 'Planta', 'Asentamiento (cm)', 'Resistencia (MPa)', 'Observaciones'].forEach((h, j) => s.set(at(head, j), h, { bold: true }));
  const notes = ['', '', 'falla en esquina', '', '', 'curado corto', '', '', '', 'falla por compresión', '', '', '', '', '', '', 'reensayo', ''];
  for (let i = 0; i < n; i++) {
    const r = head + 1 + i;
    const id = `L-${String(101 + (i === 11 ? 7 : i)).padStart(3, '0')}`; // L-108 appears twice
    const res = +(27 + 4.5 * Math.sin(1.7 * i + 0.4) + 2 * Math.sin(5.1 * i)).toFixed(1);
    const slump = +(11 + 3.2 * Math.sin(2.3 * i + 1)).toFixed(1);
    s.set(at(r, 0), id).set(at(r, 1), `2026-03-${String(2 + i).padStart(2, '0')}`, { numFmtCode: 'dd/mm/yyyy' }).set(at(r, 2), ['Norte', 'Sur', 'Este'][i % 3]);
    s.set(at(r, 3), slump, { numFmtCode: '0.0' }).set(at(r, 4), res, { numFmtCode: '0.0' });
    if (notes[i]) s.set(at(r, 5), notes[i]);
  }
  const r1 = head + n;
  const R = (c0: number, c1 = c0) => ({ r0: head + 1, c0, r1, c1 });
  let cond: unknown[] = [];
  cond = addRules(cond, R(4), [{ type: 'cellIs', operator: 'lessThan', formulae: ['$E$3'], style: { ...STYLES[0].style, font: { color: { argb: 'FF9C0006' }, bold: true } } }]);
  // The whole row when the slump is out of range (a formula with $ on the column).
  cond = addRules(cond, R(0, 5), [{ type: 'expression', formulae: [`OR($D${head + 2}<$E$4,$D${head + 2}>$F$4)`], style: { font: { color: { argb: 'FF9C5700' }, italic: true } }, cellsText: `O($D${head + 2}<$E$4;$D${head + 2}>$F$4)` }]);
  cond = addRules(cond, R(4), bandRules([25, 28, 31], paletteNamed('Azules')!.colors.slice(1), 'lotes-res'));
  cond = addRules(cond, R(0), [kindRule('duplicados', R(0), STYLES[1].style)]);
  cond = addRules(cond, R(5), [kindRule('texto', R(5), STYLES[0].style, 'falla')]);
  s.layout.conditional = cond;
  s.width('A', 'A', 170).width('B', 'B', 96).width('D', 'E', 128).width('F', 'F', 180);
  return s;
}

export function condFormatExample(): Workbook {
  return workbook('Formato condicional', anomalies(), batches());
}
