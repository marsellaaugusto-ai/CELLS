import type { Workbook } from '../model/types';
import { SheetDraft, workbook } from './draft';

// Newton's law of cooling, dT/dt = −k·(T − T_amb), stepped with Euler's method and compared
// with the exact solution. Also the rate of change (a finite difference) and the heat lost
// (an integral by trapezoids): three patterns the Matemática level recognizes.

export function coffeeCooling(): Workbook {
  const s = new SheetDraft('Enfriamiento');
  s.title('A1', 'Un café que se enfría · método de Euler');
  s.note('A2', 'Ley de enfriamiento de Newton: dT/dt = −k·(T − T_amb). Euler avanza de a un paso: T_i = T_(i−1) + Δt · (−k·(T_(i−1) − T_amb)).');
  s.note('A3', 'Consigna: compará Euler con la solución exacta. ¿Qué pasa con el error si achicás Δt a 0,5 o lo agrandás a 5? Probá el botón ∑ Notación en la columna B.');
  s.set('A5', 'k (1/min)').set('C5', 0.1, { tint: 'teal', bold: true });
  s.set('A6', 'T_amb (°C)').set('C6', 20, { tint: 'teal', bold: true });
  s.set('A7', 'T₀ (°C)').set('C7', 90, { tint: 'teal', bold: true });
  s.set('A8', 'Δt (min)').set('C8', 1, { tint: 'teal', bold: true });
  s.variable('C5', 'k', 'Constante de enfriamiento (1/min)');
  s.variable('C6', 'T_amb', 'Temperatura ambiente (°C)');
  s.variable('C7', 'T_0', 'Temperatura inicial (°C)');
  s.variable('C8', 'h', 'Paso de tiempo Δt (min)');

  const head = { bold: true, tint: 'blue' as const };
  ['t (min)', 'T Euler (°C)', 'T exacta (°C)', 'Error (°C)', 'dT/dt (°C/min)', 'Calor perdido (°C·min)'].forEach((h, c) => s.set(`${'ABCDEF'[c]}10`, h, head));
  s.variable('A11:A51', 't', 'Tiempo (min)');
  s.variable('B11:B51', 'T', 'Temperatura con Euler (°C)');
  s.variable('C11:C51', 'T_exacta', 'Temperatura exacta (°C)');
  s.variable('D11:D51', 'e', 'Error de Euler (°C)');
  s.variable('E12:E51', "T'", 'Rapidez de enfriamiento dT/dt (°C/min)');
  s.variable('F12:F51', 'Q', 'Calor perdido (°C·min)');
  const first = 11, last = 51;
  for (let r = first; r <= last; r++) {
    const prev = r - 1;
    s.set(`A${r}`, r === first ? 0 : `=A${prev}+$C$8`);
    s.set(`B${r}`, r === first ? '=$C$7' : `=B${prev}+$C$8*(-$C$5*(B${prev}-$C$6))`, { numFmtCode: '0.00' });
    s.set(`C${r}`, `=$C$6+($C$7-$C$6)*EXP(-$C$5*A${r})`, { numFmtCode: '0.00' });
    s.set(`D${r}`, `=B${r}-C${r}`, { numFmtCode: '0.000' });
    if (r > first) {
      s.set(`E${r}`, `=(B${r}-B${prev})/(A${r}-A${prev})`, { numFmtCode: '0.00' });
      s.set(`F${r}`, r === first + 1 ? `=(B${r}-$C$6+B${prev}-$C$6)/2*(A${r}-A${prev})` : `=F${prev}+(B${r}-$C$6+B${prev}-$C$6)/2*(A${r}-A${prev})`, { numFmtCode: '0.0' });
    }
  }
  s.conditional(`D${first}:D${last}`, { type: 'dataBar', gradient: true, cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FFFF555A' } });
  s.width('A', 'F', 110);
  return workbook('Enfriamiento (Euler)', s);
}
