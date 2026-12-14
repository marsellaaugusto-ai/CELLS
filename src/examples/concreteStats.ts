import type { Workbook } from '../model/types';
import { rng } from '../stats/random';
import { normInv } from '../stats/special';
import { SheetDraft, at, workbook } from './draft';

// Statistics on a lab's data: the strength of concrete test cylinders from three plants (are their
// means the same?), strength against curing days (which curve?), the type of failure by plant
// (a table of counts), and a simulation with a seed. The data are made here from a fixed seed, so
// they are the same every time the example opens.

/** Normal data, rounded to one decimal, from a fixed seed. */
function normals(n: number, mean: number, sd: number, seed: number): number[] {
  const next = rng(seed);
  return Array.from({ length: n }, () => Math.round((mean + sd * normInv(next())) * 10) / 10);
}

export const PLANTS = [
  { name: 'Planta Norte', mean: 30, sd: 2.4, seed: 11 },
  { name: 'Planta Sur', mean: 32.6, sd: 2.6, seed: 12 },
  { name: 'Planta Este', mean: 30.4, sd: 3.1, seed: 13 },
];
export const SAMPLES = 24;

export function concreteStats(): Workbook {
  const s = new SheetDraft('Probetas');
  s.title('A1', 'Probetas de hormigón · estadística de laboratorio');
  s.note('A2', 'Resistencia a compresión (MPa) de probetas de tres plantas, la resistencia según los días de curado y el tipo de falla de cada probeta.');
  s.note('A3', 'Consigna: seleccioná B5:D29 y abrí Datos → Estadística: ¿las tres plantas tienen la misma media? ¿Los datos son normales? Después seleccioná F5:G25 y elegí la curva que mejor sigue al curado. Las fórmulas de abajo calculan lo mismo en la hoja.');

  // Three plants, one column each.
  PLANTS.forEach((p, j) => {
    s.set(at(4, 1 + j), p.name, { bold: true, align: 'center' });
    normals(SAMPLES, p.mean, p.sd, p.seed).forEach((v, i) => s.set(at(5 + i, 1 + j), v, { numFmtCode: '0.0', align: 'center' }));
  });
  s.set('A5', 'Probeta', { bold: true });
  for (let i = 0; i < SAMPLES; i++) s.set(at(5 + i, 0), i + 1, { align: 'center' });

  // Curing days and strength: f = 40·(1 − e^(−0,12·días)) with a little scatter.
  s.set('F5', 'Días de curado', { bold: true, align: 'center' }).set('G5', 'Resistencia (MPa)', { bold: true, align: 'center' });
  const days = [1, 2, 3, 3, 5, 7, 7, 7, 10, 14, 14, 14, 21, 21, 28, 28, 28, 35, 42, 56];
  const scatter = normals(days.length, 0, 1.2, 21);
  days.forEach((d, i) => {
    s.set(at(5 + i, 5), d, { align: 'center' });
    s.set(at(5 + i, 6), Math.round((40 * (1 - Math.exp(-0.12 * d)) + scatter[i]) * 10) / 10, { numFmtCode: '0.0', align: 'center' });
  });

  // The type of failure by plant: a table of counts.
  s.set('I5', 'Tipo de falla', { bold: true }).set('J5', 'Cono', { bold: true, align: 'center' }).set('K5', 'Corte', { bold: true, align: 'center' }).set('L5', 'Columnar', { bold: true, align: 'center' });
  const failures = [[14, 6, 4], [9, 5, 10], [7, 12, 5]];
  failures.forEach((row, i) => {
    s.set(at(5 + i, 8), PLANTS[i].name);
    row.forEach((v, j) => s.set(at(5 + i, 9 + j), v, { align: 'center' }));
  });

  // The same questions as formulas.
  const r0 = 31;
  const rows: [string, string, string?][] = [
    ['¿Planta Norte es normal? (p de Shapiro–Wilk)', '=SHAPIRO.WILK(B6:B29)', '0.000'],
    ['¿Misma media en las tres? (p del ANOVA)', '=ANOVA.UN.FACTOR(B6:D29)', '0.0000'],
    ['¿La falla depende de la planta? (p de χ²)', '=PRUEBA.CHI.INDEPENDENCIA(J6:L8)', '0.000'],
    ['Curado y resistencia (ρ de Spearman)', '=SPEARMAN(F6:F25;G6:G25)', '0.000'],
    ['Mediana de Planta Sur: IC 95 % (bootstrap)', '=BOOTSTRAP.IC(C6:C29;"mediana")', '0.0'],
  ];
  rows.forEach(([label, f, code], i) => {
    s.set(at(r0 + i, 0), label).set(at(r0 + i, 4), f, { bold: true, numFmtCode: code, align: 'right' });
  });
  s.set(at(r0 + 6, 0), 'Distribuciones para Planta Sur (AJUSTAR.DISTRIBUCION), la de menor AIC primero', { bold: true });
  s.set(at(r0 + 7, 0), '=AJUSTAR.DISTRIBUCION(C6:C29)');
  s.style(`${at(r0 + 8, 1)}:${at(r0 + 13, 3)}`, { numFmtCode: '0.00' });

  // A simulation that repeats: the seed is a cell.
  s.set('N4', 'Semilla').set('O4', 7, { tint: 'teal', bold: true });
  s.variable('O4', 'semilla', 'Semilla de la simulación');
  s.set('N5', 'Simulada (lognormal)', { bold: true });
  s.set('N6', '=ALEATORIO.SEMILLA(200;O4;"lognormal";LN(31);0,08)', { numFmtCode: '0.0' });
  s.style('N7:N205', { numFmtCode: '0.0' });
  s.set('P5', 'Hipercubo latino (10 puntos, 2 variables)', { bold: true });
  s.set('P6', '=HIPERCUBO.LATINO(10;2;O4)', { numFmtCode: '0.000' });
  s.style('P7:Q15', { numFmtCode: '0.000' });

  s.width('A', 'A', 300).width('B', 'D', 96).width('E', 'E', 290).width('F', 'G', 110).width('I', 'I', 100).width('N', 'N', 140).width('P', 'Q', 90);
  return workbook('Probetas de hormigón', s);
}
