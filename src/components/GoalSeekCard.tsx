import { useState } from 'react';
import { goalSeek } from '../engine/goalSeek';
import { parseLiteral } from '../engine/evaluate';
import type { Sheet, Workbook } from '../model/types';
import type { Edit } from '../state/workbook';
import { notify } from './Notices';
import { Card } from './ui';

// Explorar → Buscar objetivo: "that this cell is worth this, changing that cell", as Excel's goal
// seek. The answer is written into the changing cell in one step (Ctrl+Z undoes it).

/** "B3" on the current sheet or "Hoja 2!B3" / "'Hoja 2'!B3" on another. */
function cellRef(wb: Workbook, current: Sheet, text: string): { sheet: Sheet; key: string } | null {
  const m = /^\s*(?:'?([^'!]+)'?!)?\$?([A-Za-z]{1,3})\$?(\d+)\s*$/.exec(text);
  if (!m) return null;
  const sheet = m[1] ? wb.sheets.find((s) => s.name.toLowerCase() === m[1].toLowerCase()) : current;
  return sheet ? { sheet, key: `${m[2].toUpperCase()}${m[3]}` } : null;
}

export function GoalSeekCard({ wb, sheet, activeKey, edit }: { wb: Workbook; sheet: Sheet; activeKey: string; edit(e: Edit): void }) {
  const [target, setTarget] = useState('');
  const [goal, setGoal] = useState('');
  const [changing, setChanging] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const run = () => {
    const t = cellRef(wb, sheet, target || activeKey);
    const c = cellRef(wb, sheet, changing);
    const g = parseLiteral(goal);
    if (!t) return notify('Elegí la celda con la fórmula (por ejemplo B5).');
    if (!t.sheet.cells[t.key]?.raw.startsWith('=')) return notify(`${t.key} no tiene una fórmula: buscar objetivo cambia un dato para que una fórmula llegue a un valor.`);
    if (typeof g !== 'number') return notify('Escribí el valor al que tiene que llegar (un número).');
    if (!c) return notify('Escribí qué celda puede cambiar (por ejemplo B2).');
    if (c.sheet.cells[c.key]?.raw.startsWith('=')) return notify(`${c.key} tiene una fórmula: la celda que cambia tiene que ser un dato.`);
    const r = goalSeek(wb, { sheetId: t.sheet.id, key: t.key }, g, { sheetId: c.sheet.id, key: c.key });
    const show = (x: number) => String(+x.toPrecision(10)).replace('.', ',');
    if (!r.ok) {
      setResult(`No encontré un valor de ${c.key} que haga que ${t.key} valga ${show(g)} (lo más cerca: ${show(r.value)}). Puede que no exista o que esté lejos del valor actual.`);
      return;
    }
    edit({ type: 'setCell', sheetId: c.sheet.id, key: c.key, raw: String(+r.x.toPrecision(12)) });
    setResult(`Listo: con ${c.key} = ${show(r.x)}, ${t.key} vale ${show(r.value)} (${r.tries} recálculos). Ctrl+Z vuelve al valor anterior.`);
  };
  return (
    <Card title="Buscar objetivo">
      <p>Qué valor tiene que tener un dato para que una fórmula dé lo que necesitás: la altura de una viga para una tensión, la tasa de una cuota.</p>
      <div className="seek-grid">
        <label>
          Que la celda
          <input className="field" placeholder={activeKey} aria-label="Celda con la fórmula" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <label>
          valga
          <input className="field" placeholder="4000" aria-label="Valor buscado" value={goal} onChange={(e) => setGoal(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} />
        </label>
        <label>
          cambiando la celda
          <input className="field" placeholder="B2" aria-label="Celda que cambia" value={changing} onChange={(e) => setChanging(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} />
        </label>
      </div>
      <button type="button" className="pill" style={{ alignSelf: 'flex-start' }} onClick={run}>
        Buscar
      </button>
      {result && <p role="status">{result}</p>}
    </Card>
  );
}
