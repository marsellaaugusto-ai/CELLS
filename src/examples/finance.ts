import type { Workbook } from '../model/types';
import { SheetDraft, workbook } from './draft';

// Finance: evaluating a project (NPV, IRR, MIRR, payback, profitability index, real rate) with
// its cash-flow and waterfall charts and a sensitivity table to fill; a French-system loan
// schedule; and a bond with its price, yield and duration.

const IN = { tint: 'teal' as const, bold: true };
const HEAD = { bold: true, tint: 'blue' as const };
const MONEY = '$ #,##0';
const PCT = '0.00%';

function project(): SheetDraft {
  const s = new SheetDraft('Proyecto');
  s.title('A1', 'Evaluación de un proyecto de inversión');
  s.note('A2', 'Los flujos crecen a una tasa fija desde el año 1. Cambiá la inversión, la tasa de descuento o el crecimiento y mirá cómo se mueven el VAN, la TIR y el recupero.');
  s.set('A4', 'Inversión inicial').set('C4', -100000, { ...IN, numFmtCode: MONEY });
  s.set('A5', 'Flujo del año 1').set('C5', 25000, { ...IN, numFmtCode: MONEY });
  s.set('A6', 'Crecimiento anual').set('C6', 0.05, { ...IN, numFmtCode: PCT });
  s.set('A7', 'Tasa de descuento').set('C7', 0.12, { ...IN, numFmtCode: PCT });
  s.set('A8', 'Inflación anual').set('C8', 0.04, { ...IN, numFmtCode: PCT });

  ['Período', 'Flujo', 'Valor presente', 'Acumulado descontado'].forEach((h, c) => s.set(`${'ABCD'[c]}10`, h, HEAD));
  for (let n = 0; n <= 6; n++) {
    const r = 11 + n;
    s.set(`A${r}`, `Año ${n}`);
    s.set(`B${r}`, n === 0 ? '=C4' : `=$C$5*(1+$C$6)^${n - 1}`, { numFmtCode: MONEY });
    s.set(`C${r}`, `=B${r}/(1+$C$7)^${n}`, { numFmtCode: MONEY });
    s.set(`D${r}`, n === 0 ? `=C${r}` : `=D${r - 1}+C${r}`, { numFmtCode: MONEY });
  }

  s.set('F10', 'Resultado', HEAD).set('G10', 'Valor', HEAD);
  const results: [string, string, string][] = [
    ['VAN', '=B11+NPV(C7,B12:B17)', MONEY],
    ['TIR', '=IRR(B11:B17)', PCT],
    ['TIRM (reinvierte a la tasa)', '=MIRR(B11:B17,C7,C7)', PCT],
    ['TIR real (Fisher)', '=REALRATE(G12,C8)', PCT],
    ['Recupero (años)', '=PAYBACK(B11:B17)', '0.00'],
    ['Recupero descontado (años)', '=DPAYBACK(C7,B11:B17)', '0.00'],
    ['Índice de rentabilidad', '=PROFITINDEX(C7,B11:B17)', '0.00'],
    ['Tasa mensual equivalente', '=EQRATE(C7,1,12)', '0.000%'],
  ];
  results.forEach(([label, f, fmt], i) => s.set(`F${11 + i}`, label).set(`G${11 + i}`, f, { numFmtCode: fmt, bold: i === 0 }));
  s.conditional('D11:D17', { type: 'dataBar', gradient: true, cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FF2E9E6B' } });

  // The waterfall reads labels and values from a block of its own; its total bar is the NPV.
  s.set('A20', 'Del flujo al VAN', HEAD).set('B20', 'Valor presente', HEAD);
  for (let n = 0; n <= 6; n++) s.set(`A${21 + n}`, n === 0 ? 'Inversión' : `Año ${n}`).set(`B${21 + n}`, `=C${11 + n}`, { numFmtCode: MONEY });

  s.set('D20', 'Tabla de sensibilidad del VAN', HEAD);
  s.note('D21', 'Seleccioná F23:K28 y en Explorar → Tabla de sensibilidad elegí C7 para los valores de arriba (tasa) y C6 para los de la izquierda (crecimiento).');
  s.set('F23', '=G11', { numFmtCode: MONEY, bold: true });
  [0.08, 0.1, 0.12, 0.14, 0.16].forEach((t, i) => s.set(`${'GHIJK'[i]}23`, t, { ...HEAD, numFmtCode: '0%' }));
  [0, 0.02, 0.04, 0.06, 0.08].forEach((g, i) => s.set(`F${24 + i}`, g, { ...HEAD, numFmtCode: '0%' }));
  s.style('G24:K28', { numFmtCode: MONEY });

  s.width('A', 'A', 150);
  s.width('B', 'C', 120);
  s.width('D', 'D', 190); // «Acumulado descontado» and «Tabla de sensibilidad del VAN» fit whole
  s.width('F', 'F', 190);
  s.width('G', 'K', 100);
  s.layout.charts = [
    { id: `${s.id}-flujo`, type: 'cashflow', range: 'A10:B17', title: 'Flujo de fondos del proyecto' },
    { id: `${s.id}-cascada`, type: 'waterfall', range: 'A20:B27', title: 'Cómo se llega al VAN' },
  ];
  return s;
}

function loan(): SheetDraft {
  const s = new SheetDraft('Préstamo');
  s.title('A1', 'Préstamo en sistema francés');
  s.note('A2', 'Cuota fija: al principio se paga sobre todo interés y al final sobre todo capital. Probá cambiar la tasa o el plazo.');
  s.set('A4', 'Monto').set('C4', 1000000, { ...IN, numFmtCode: MONEY });
  s.set('A5', 'Tasa nominal anual (TNA)').set('C5', 0.36, { ...IN, numFmtCode: PCT });
  s.set('A6', 'Cuotas mensuales').set('C6', 12, IN);
  s.set('E4', 'Cuota').set('F4', '=PMT(C5/12,C6,-C4)', { numFmtCode: MONEY, bold: true });
  s.set('E5', 'Tasa efectiva anual (TEA)').set('F5', '=EFFECT(C5,12)', { numFmtCode: PCT });
  s.set('E6', 'Intereses totales').set('F6', '=-CUMIPMT(C5/12,C6,C4,1,C6,0)', { numFmtCode: MONEY });

  ['Cuota n°', 'Interés', 'Amortización', 'Cuota', 'Saldo'].forEach((h, c) => s.set(`${'ABCDE'[c]}9`, h, HEAD));
  for (let k = 1; k <= 24; k++) {
    const r = 9 + k;
    const on = `$A${r}<=$C$6`;
    s.set(`A${r}`, k);
    s.set(`B${r}`, `=IF(${on},IPMT($C$5/12,A${r},$C$6,-$C$4),"")`, { numFmtCode: MONEY });
    s.set(`C${r}`, `=IF(${on},PPMT($C$5/12,A${r},$C$6,-$C$4),"")`, { numFmtCode: MONEY });
    s.set(`D${r}`, `=IF(${on},B${r}+C${r},"")`, { numFmtCode: MONEY });
    s.set(`E${r}`, `=IF(${on},${k === 1 ? '$C$4' : `E${r - 1}`}-C${r},"")`, { numFmtCode: MONEY });
  }
  s.width('A', 'A', 170);
  s.width('B', 'F', 120);
  s.layout.charts = [{ id: `${s.id}-cuotas`, type: 'column', range: 'A9:C33', title: 'Interés y amortización de cada cuota', stacked: true }];
  return s;
}

function bond(): SheetDraft {
  const s = new SheetDraft('Bono');
  s.title('A1', 'Un bono: precio, rendimiento y duración');
  s.note('A2', 'Bono con cupón semestral. El precio y el rendimiento son inversos: si subís el rendimiento el precio baja, y la duración dice cuánto.');
  s.set('A4', 'Liquidación').set('C4', '=DATE(2026,2,15)', { ...IN, numFmtCode: 'dd/mm/yyyy' });
  s.set('A5', 'Vencimiento').set('C5', '=DATE(2031,11,15)', { ...IN, numFmtCode: 'dd/mm/yyyy' });
  s.set('A6', 'Cupón anual').set('C6', 0.0575, { ...IN, numFmtCode: PCT });
  s.set('A7', 'Rendimiento anual').set('C7', 0.065, { ...IN, numFmtCode: PCT });
  s.set('A8', 'Pagos por año').set('C8', 2, IN);

  s.set('A10', 'Resultado', HEAD).set('C10', 'Valor', HEAD);
  const rows: [string, string, string][] = [
    ['Precio (cada 100)', '=PRICE(C4,C5,C6,C7,100,C8,1)', '0.000'],
    ['Rendimiento a ese precio', '=YIELD(C4,C5,C6,C11,100,C8,1)', PCT],
    ['Interés corrido (cada 100)', '=ACCRINT(COUPPCD(C4,C5,C8,1),COUPNCD(C4,C5,C8,1),C4,C6,100,C8,1)', '0.000'],
    ['Duración de Macaulay (años)', '=DURATION(C4,C5,C6,C7,C8,1)', '0.00'],
    ['Duración modificada', '=MDURATION(C4,C5,C6,C7,C8,1)', '0.00'],
    ['Cupones que faltan', '=COUPNUM(C4,C5,C8,1)', '0'],
    ['Próximo cupón', '=COUPNCD(C4,C5,C8,1)', 'dd/mm/yyyy'],
    ['Si el rendimiento sube 1 %, el precio cambia ≈', '=-C15*0.01', PCT],
  ];
  rows.forEach(([label, f, fmt], i) => s.set(`A${11 + i}`, label).set(`C${11 + i}`, f, { numFmtCode: fmt, bold: i === 0 }));
  s.width('A', 'A', 300);
  s.width('B', 'C', 120);
  return s;
}

export function finance(): Workbook {
  return workbook('Finanzas', project(), loan(), bond());
}
