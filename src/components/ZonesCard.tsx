import { useEffect, useState } from 'react';
import type { Sheet, Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { zoneOfCell } from '../equations/hierarchy';
import { renameZone, setZoneOptions, zoneName } from '../equations/zoneSettings';
import { rectLabel } from '../model/address';
import { Card, Toggle } from './ui';
import { useZoneSettings } from './useZoneSettings';
import { useHierarchies } from './useHierarchies';

/**
 * Ecuación → Zonas: how the zones of the diagram are proposed (empty rows and columns, titles,
 * chains of calculation), and the name of the chosen cell's zone. Kept in this browser.
 */
export function ZonesCard({ wb, evaluation, sheet, activeKey }: { wb: Workbook; evaluation: Evaluation; sheet: Sheet; activeKey: string }) {
  const { options } = useZoneSettings();
  const hs = useHierarchies(wb, evaluation);
  const h = hs[sheet.id];
  const zone = h ? zoneOfCell(h, activeKey) : null;
  const current = zone ? zoneName(wb.name, zone.id, zone.name) : '';
  const [draft, setDraft] = useState(current);
  useEffect(() => setDraft(current), [current]);
  return (
    <Card title="Zonas" cell={zone ? rectLabel(zone.rect) : undefined}>
      <p>
        Los niveles Zona, Hoja y Libro agrupan la hoja en zonas. Se proponen solas; elegí con qué se separan
        {h ? <> (esta hoja tiene {h.zones.length} {h.zones.length === 1 ? 'zona' : 'zonas'})</> : null}.
      </p>
      <Toggle on={options.blankLines} onChange={(v) => setZoneOptions({ blankLines: v })}>Filas y columnas vacías</Toggle>
      <Toggle on={options.titles} onChange={(v) => setZoneOptions({ titles: v })}>Filas de título (un texto solo a la izquierda)</Toggle>
      <Toggle on={options.chains} onChange={(v) => setZoneOptions({ chains: v })}>Cadenas de cálculo (en una zona muy grande)</Toggle>
      {zone ? (
        <form
          className="list"
          onSubmit={(e) => {
            e.preventDefault();
            renameZone(wb.name, zone.id, draft);
          }}
        >
          <label htmlFor="zone-name" style={{ fontSize: 13 }}>Nombre de la zona de {activeKey}</label>
          <input id="zone-name" className="field" value={draft} placeholder={zone.name} onChange={(e) => setDraft(e.target.value)} />
          <div className="row">
            <button type="submit" className="btn-primary" disabled={draft.trim() === current}>Guardar nombre</button>
            {current !== zone.name && (
              <button type="button" className="pill" onClick={() => renameZone(wb.name, zone.id, '')}>Volver al propuesto</button>
            )}
          </div>
        </form>
      ) : (
        <p>La celda elegida no está en ninguna zona con fórmulas.</p>
      )}
      <p>Se guarda en este navegador, no en el libro.</p>
    </Card>
  );
}
