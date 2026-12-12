import type { Workbook } from '../model/types';
import { SheetDraft, workbook } from '../examples/draft';
import { heads, INPUT, redToGreen } from './look';

// Plantilla para la escuela: las notas de un curso, con el promedio y la condición de cada alumno.

export function gradebook(): Workbook {
  const s = new SheetDraft('Notas');
  s.title('A1', 'Calificaciones del curso');
  s.note('A2', 'Escribí las notas de 1 a 10. El promedio pondera cada evaluación con su peso (fila 5) y la condición sale de las notas de corte. Filtrá por condición con el ▾.');
  s.set('A3', 'Promociona con').set('B3', 7, INPUT).set('C3', 'Regulariza con').set('D3', 4, INPUT);

  heads(s, 4, 'A', ['Alumno', 'Parcial 1', 'Parcial 2', 'Trabajo práctico', 'Promedio', 'Condición']);
  s.set('A5', 'Peso de cada nota', { italic: true, color: '#8a8f98' });
  [0.35, 0.35, 0.3].forEach((w, i) => s.set(`${'BCD'[i]}5`, w, { ...INPUT, numFmtCode: '0%' }));
  const kids: [string, number, number, number][] = [
    ['Acosta, Lucía', 8, 9, 10], ['Benítez, Tomás', 6, 5, 7], ['Castro, Valentina', 9, 7, 8], ['Díaz, Mateo', 3, 5, 6],
    ['Fernández, Sofía', 7, 8, 9], ['Gómez, Joaquín', 4, 3, 5], ['López, Martina', 10, 9, 9], ['Pérez, Benjamín', 6, 7, 6],
  ];
  for (let i = 0; i < 35; i++) {
    const r = 6 + i, k = kids[i];
    if (k) k.forEach((v, c) => s.set(`${'ABCD'[c]}${r}`, v));
    s.style(`B${r}:D${r}`, { align: 'center' });
    s.set(`E${r}`, `=SI(A${r}="";"";SUMAPRODUCTO(B${r}:D${r};$B$5:$D$5)/SUMA($B$5:$D$5))`, { numFmtCode: '0.00', bold: true, align: 'center' });
    s.set(`F${r}`, `=SI(A${r}="";"";SI(E${r}>=$B$3;"Promociona";SI(E${r}>=$D$3;"Regular";"Libre")))`);
  }
  s.filter('A4:F13').freeze(5, 1);
  redToGreen(s, 'E6:E40');

  heads(s, 4, 'H', ['Resumen', '']);
  s.set('H5', 'Alumnos').set('I5', '=CONTARA(A6:A40)');
  s.set('H6', 'Promocionan').set('I6', '=CONTAR.SI(F6:F40;"Promociona")');
  s.set('H7', 'Regulares').set('I7', '=CONTAR.SI(F6:F40;"Regular")');
  s.set('H8', 'Libres').set('I8', '=CONTAR.SI(F6:F40;"Libre")');
  s.set('H9', 'Promedio del curso').set('I9', '=SI.ERROR(PROMEDIO(E6:E40);0)', { numFmtCode: '0.00', bold: true });
  s.width('A', 'A', 190).width('B', 'E', 110).width('F', 'F', 110).width('G', 'G', 24).width('H', 'H', 150).width('I', 'I', 70);
  s.layout.charts = [{ id: `${s.id}-condicion`, type: 'pie', range: 'H6:I8', title: 'Condición de los alumnos' }];
  return workbook('Calificaciones', s);
}
