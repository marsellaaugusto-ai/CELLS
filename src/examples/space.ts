import type { Workbook } from '../model/types';
import type { View3DSpec } from '../view3d/types';
import { SheetDraft, workbook } from './draft';

// Views in 3D that follow the sheet: a particle climbing a spiral, drawn with six variables
// (x, y, z, color, size and time, played by a slider), a surface that reads a cell, and bars.

export function space3d(): Workbook {
  const s = new SheetDraft('3D');
  s.title('A1', 'Vistas en 3D · seis variables, una superficie y barras');
  s.note('A2', 'Una partícula sube por una espiral. La nube de puntos usa seis columnas: x, y, z, la temperatura como color, la masa como tamaño y el tiempo.');
  s.note('A3', 'Consigna: reproducí el tiempo (B6) y mirá cómo avanza la partícula. En el panel 3D de la derecha está la superficie y movés su amplitud con el deslizador de B5; las barras muestran el bloque de ventas.');

  s.set('A5', 'Amplitud de la superficie').set('B5', 1, { tint: 'teal', bold: true });
  s.slider('B5', { min: 0.2, max: 2, step: 0.05, mode: 'pingpong', seconds: 6 });
  s.set('A6', 'Tiempo t (s)').set('B6', 6, { tint: 'teal', bold: true });
  s.slider('B6', { min: 0, max: 6, step: 0.1, mode: 'loop', seconds: 8 });
  s.variable('B5', 'a', 'Amplitud de la superficie');
  s.variable('B6', 't', 'Tiempo');

  // The particle: 61 instants, t = 0 … 6 s.
  const head = ['t (s)', 'x (m)', 'y (m)', 'z (m)', 'Temperatura (°C)', 'Masa (kg)'];
  head.forEach((h, i) => s.set(`${'BCDEFG'[i]}9`, h, { bold: true, align: 'center' }));
  for (let i = 0; i <= 60; i++) {
    const r = 10 + i;
    s.set(`B${r}`, i === 0 ? 0 : `=B${r - 1}+0.1`, { numFmtCode: '0.0' });
    s.set(`C${r}`, `=(1+0.25*B${r})*COS(2*B${r})`, { numFmtCode: '0.00' });
    s.set(`D${r}`, `=(1+0.25*B${r})*SENO(2*B${r})`, { numFmtCode: '0.00' });
    s.set(`E${r}`, `=0.5*B${r}`, { numFmtCode: '0.00' });
    s.set(`F${r}`, `=20+10*SENO(3*B${r})`, { numFmtCode: '0.0' });
    s.set(`G${r}`, `=1+B${r}/6`, { numFmtCode: '0.00' });
  }
  s.width('B', 'G', 96);

  // Sales by region and month: bars.
  s.set('I9', 'Ventas', { bold: true });
  ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun'].forEach((m, i) => s.set(`${'JKLMNO'[i]}9`, m, { bold: true, align: 'center' }));
  const sales = [
    [12, 15, 14, 18, 21, 25],
    [8, 9, 11, 10, 12, 14],
    [20, 18, 22, 24, 23, 27],
    [5, 7, 6, 9, 11, 10],
  ];
  ['Norte', 'Sur', 'Este', 'Oeste'].forEach((region, j) => {
    s.set(`I${10 + j}`, region);
    sales[j].forEach((v, i) => s.set(`${'JKLMNO'[i]}${10 + j}`, v));
  });
  s.width('J', 'O', 56);

  const views: View3DSpec[] = [
    { id: `${s.id}-nube`, kind: 'scatter', title: 'La partícula (6 variables)', cols: { x: 'C10:C70', y: 'D10:D70', z: 'E10:E70', color: 'F10:F70', size: 'G10:G70', time: 'B10:B70' }, timeCell: 'B6', equal: true },
    { id: `${s.id}-sup`, kind: 'surface', title: 'z = a·sen(x)·cos(y)', expr: '$B$5*sen(x)*cos(y)', x0: '-pi', x1: 'pi', y0: '-pi', y1: 'pi', n: 40, closed: true },
    { id: `${s.id}-barras`, kind: 'bars', title: 'Ventas por región y mes', range: 'J10:O13', heat: true, closed: true },
  ];
  s.layout.views3d = views;
  return workbook('Vistas en 3D', s);
}
