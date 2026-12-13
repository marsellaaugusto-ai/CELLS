import { useState } from 'react';
import { rectLabel, type Rect } from '../model/address';
import type { CellFormat } from '../model/types';
import { parseUnit } from '../units/units';
import { notify } from './Notices';
import { Card } from './ui';

// Formato → Unidad: gives the selected cells a unit of measure ("kN", "m/s²"). Values can also be
// typed with it ("12 kN"); formulas get theirs worked out, and this checks it.

const COMMON = ['m', 'cm', 'mm', 'm²', 'm³', 'kg', 's', 'N', 'kN', 'kN·m', 'MPa', 'kPa', 'm/s', 'kg/m³', '°C', 'W', 'kWh', '$'];

export function UnitCard({ rect, unit, apply }: { rect: Rect; unit: string | undefined; apply(patch: CellFormat): void }) {
  const [text, setText] = useState('');
  const set = (u: string) => {
    if (u && !parseUnit(u)) return notify(`«${u}» no es una unidad que Cells conozca. Probá con símbolos como kN, m/s^2, kg/(m·s), °C.`);
    apply({ unit: u ? parseUnit(u)!.label : undefined });
    setText('');
  };
  return (
    <Card title={`Unidad · ${rectLabel(rect)}`}>
      <p>
        La unidad se muestra después del número y Cells la sigue en las fórmulas: kN por m da kN·m, y avisa (▲ naranja) si sumás
        magnitudes distintas o la misma en otra escala (m con cm). También podés escribir el valor con su unidad: «12 kN».
      </p>
      <div className="row">
        <input
          className="field"
          aria-label="Unidad"
          placeholder={unit ?? 'kN, m/s^2, kg/(m·s)…'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && set(text.trim())}
        />
        <button type="button" className="pill" disabled={!text.trim()} onClick={() => set(text.trim())}>
          Poner
        </button>
        {unit && (
          <button type="button" className="pill" onClick={() => set('')}>
            Quitar {unit}
          </button>
        )}
      </div>
      <div className="row unit-chips">
        {COMMON.map((u) => (
          <button key={u} type="button" className="pill" aria-pressed={unit === u} title={`Las celdas elegidas pasan a medirse en ${u}`} onClick={() => set(u)}>
            {u}
          </button>
        ))}
      </div>
    </Card>
  );
}
