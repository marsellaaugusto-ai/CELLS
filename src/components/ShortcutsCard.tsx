import { Card } from './ui';

// Guía → Atajos de teclado: the keys that work in Cells, the ones every spreadsheet shares (which
// keys do what is common practice; the wording here is Cells' own).

const GROUPS: { title: string; keys: [string, string][] }[] = [
  {
    title: 'Elegir y moverse',
    keys: [
      ['Mayús + flechas', 'estirar la selección'],
      ['Ctrl + flechas', 'hasta el borde de los datos'],
      ['Ctrl + A', 'la región de datos, después toda la hoja'],
      ['Ctrl + clic', 'sumar otro bloque a la selección'],
      ['F8 / Mayús + F8', 'estirar o agregar bloques sin mantener teclas'],
      ['Esc', 'volver a la celda activa sola'],
      ['Ctrl + Re Pág / Av Pág', 'hoja anterior o siguiente'],
    ],
  },
  {
    title: 'Escribir',
    keys: [
      ['F2 o Enter', 'editar la celda'],
      ['Ctrl + Enter', 'lo escrito va a todas las celdas elegidas'],
      ['F4', 'al escribir una fórmula: A1 → $A$1 → A$1 → $A1'],
      ['Ctrl + D / Ctrl + R', 'rellenar hacia abajo o a la derecha'],
      ['Ctrl + ;', 'la fecha de hoy'],
      ['Ctrl + Mayús + ;', 'la hora'],
      ['Alt + =', 'autosuma'],
      ['Mayús + F3', 'insertar función'],
    ],
  },
  {
    title: 'Formato y vista',
    keys: [
      ['Ctrl + N / B, Ctrl + I, Ctrl + U', 'negrita, cursiva, subrayado'],
      ['Ctrl + `', 'mostrar las fórmulas en vez de los valores'],
      ['Ctrl + Mayús + V', 'pegar solo los valores'],
      ['Ctrl + Mayús + L', 'filtros en los encabezados'],
      ['Ctrl + rueda', 'zoom de la hoja'],
    ],
  },
  {
    title: 'Calcular y buscar',
    keys: [
      ['F9', 'recalcular (con «Paso a paso», una pasada de los bucles)'],
      ['Ctrl + Alt + F9', 'recalcular todo desde cero'],
      ['Ctrl + F / Ctrl + H', 'buscar / reemplazar'],
      ['Ctrl + K', 'buscar cualquier cosa de la app, o ir a una celda'],
      ['Alt + C', 'análisis de contexto'],
      ['Ctrl + P', 'imprimir o guardar como PDF'],
      ['Ctrl + Z / Ctrl + Y', 'deshacer / rehacer'],
    ],
  },
];

export function ShortcutsCard() {
  return (
    <Card title="Atajos de teclado">
      {GROUPS.map((g) => (
        <div key={g.title} className="shortcut-group">
          <h3>{g.title}</h3>
          <dl className="shortcuts">
            {g.keys.map(([k, what]) => (
              <div key={k}>
                <dt>
                  <kbd>{k}</kbd>
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </Card>
  );
}
