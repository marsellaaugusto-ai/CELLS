import { useEffect, useMemo, useRef } from 'react';
import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { bookHierarchy } from '../equations/hierarchy';
import { bookLevel, sheetLevel, zoneLevel, type Level, type Target } from '../equations/levels';
import { mountLevel } from '../equations/levelMount';
import { readLook } from '../equations/motorMount';
import { zoneName } from '../equations/zoneSettings';
import { useTexStyle } from './NotationSwitch';
import { useZoneSettings } from './useZoneSettings';
import { useHierarchies } from './useHierarchies';
import { useScaledBox } from './scaledBox';

/**
 * The levels above the cell diagram: the book (a card per sheet), a sheet (a card per zone) or a
 * zone (a card per block, its data as pills). Touching a card opens the level below.
 */
export function LevelView({ wb, evaluation, level, sheetId, zoneId, onOpen, zoom = 1 }: {
  wb: Workbook;
  evaluation: Evaluation;
  level: Exclude<Level, 'celda'>;
  sheetId: string;
  zoneId: string | null;
  onOpen(t: Target): void;
  zoom?: number;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const settings = useZoneSettings();
  const style = useTexStyle();
  const hs = useHierarchies(wb, evaluation);
  const name = (id: string, proposed: string) => zoneName(wb.name, id, proposed);
  const model = useMemo(() => {
    const h = hs[sheetId];
    if (level === 'libro') return bookLevel(wb, bookHierarchy(wb, hs));
    if (!h) return null;
    if (level === 'hoja') return sheetLevel(wb, evaluation.values, h, name);
    const z = zoneId && h.zones.some((x) => x.id === zoneId) ? zoneId : h.zones[0]?.id;
    return z ? zoneLevel(wb, evaluation.values, h, z, name, style) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hs, level, sheetId, zoneId, settings.names, style]);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  // The drawing at 100 %, scaled; its box takes the scaled size.
  const scaled = useScaledBox(slot, zoom, model);
  useEffect(() => {
    const el = slot.current;
    if (!el || !model) return;
    const m = mountLevel(el, model, { look: readLook(), onOpen: (t) => onOpenRef.current(t) });
    return () => m.dispose();
  }, [model]);

  if (!model || (!model.cards.length && !model.pills.length))
    return <p className="empty eq-empty">{level === 'zona' ? 'Esta hoja no tiene fórmulas para armar zonas.' : 'No hay fórmulas para mostrar en este nivel.'}</p>;
  return (
    <div className="dag-zoom level-view" style={scaled.outer}>
      <div ref={slot} className="equation-dag" style={scaled.inner} />
    </div>
  );
}
