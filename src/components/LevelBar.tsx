import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import type { Level } from '../equations/levels';
import { zoneOfCell } from '../equations/hierarchy';
import { zoneName } from '../equations/zoneSettings';
import { useHierarchies } from './useHierarchies';

const LEVELS: { id: Level; label: string; title: string }[] = [
  { id: 'celda', label: 'Celda', title: 'La celda elegida y las fórmulas que la alimentan' },
  { id: 'zona', label: 'Zona', title: 'La zona de la celda: un esquema por bloque de fórmulas copiadas, con sus datos' },
  { id: 'hoja', label: 'Hoja', title: 'La hoja entera: una tarjeta por zona y cómo se alimentan' },
  { id: 'libro', label: 'Libro', title: 'El libro: una tarjeta por hoja y qué hoja lee a cuál' },
];

/**
 * The level of the diagram, from the particular to the general (Celda · Zona · Hoja · Libro),
 * and the path to where it stands (Libro › hoja › zona › celda): each step goes up to it.
 */
export function LevelBar({ wb, evaluation, sheetId, activeKey, level, zoneId, setLevel }: {
  wb: Workbook;
  evaluation: Evaluation;
  sheetId: string;
  activeKey: string;
  level: Level;
  zoneId: string | null;
  setLevel(level: Level, zoneId?: string | null): void;
}) {
  const hs = useHierarchies(wb, evaluation);
  const h = hs[sheetId];
  const zone = (zoneId && h?.zones.find((z) => z.id === zoneId)) || (h ? zoneOfCell(h, activeKey) : null);
  const sheetName = wb.sheets.find((s) => s.id === sheetId)?.name ?? '';
  const steps: { level: Level; text: string }[] = [{ level: 'libro', text: 'Libro' }];
  if (level !== 'libro') steps.push({ level: 'hoja', text: sheetName });
  if ((level === 'zona' || level === 'celda') && zone) steps.push({ level: 'zona', text: zoneName(wb.name, zone.id, zone.name) });
  if (level === 'celda') steps.push({ level: 'celda', text: activeKey });
  return (
    <span className="level-bar">
      <span className="level-seg" role="group" aria-label="Nivel del esquema">
        {LEVELS.map((l) => (
          <button key={l.id} type="button" className="pill" aria-pressed={level === l.id} title={l.title} onClick={() => setLevel(l.id, l.id === 'zona' ? zone?.id ?? null : undefined)}>
            {l.label}
          </button>
        ))}
      </span>
      <nav className="level-path" aria-label="Ruta del esquema">
        {steps.map((s, i) => (
          <span key={s.level}>
            {i > 0 && <span className="level-sep" aria-hidden="true">›</span>}
            {i === steps.length - 1 ? (
              <b aria-current="location">{s.text}</b>
            ) : (
              <button type="button" className="level-step" onClick={() => setLevel(s.level, s.level === 'zona' ? zone?.id ?? null : undefined)}>
                {s.text}
              </button>
            )}
          </span>
        ))}
      </nav>
    </span>
  );
}
