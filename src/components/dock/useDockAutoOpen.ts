import { useEffect, useRef } from 'react';
import type { Sheet, Workbook } from '../../model/types';
import { dockCounts } from './RightDock';
import { DOCK_TABS, type DockState, type DockTab } from './dockState';

/**
 * Opens the right dock where something new shows: a chart, canvas or 3D view just made on this
 * sheet, or a book (an example) that comes with them. Going to another sheet while the dock is
 * open moves it to a tab that has something there.
 */
export function useDockAutoOpen(wb: Workbook, sheet: Sheet, dock: DockState, setDock: (s: DockState) => void) {
  const last = useRef<{ wb: string; sheet: string; counts: Record<DockTab, number> } | null>(null);
  const counts = dockCounts(sheet, wb.programs?.length ?? 0);
  const sig = DOCK_TABS.map((t) => counts[t.id]).join(',');
  useEffect(() => {
    const prev = last.current;
    last.current = { wb: wb.id, sheet: sheet.id, counts };
    if (!prev) return;
    const filled = DOCK_TABS.find((t) => counts[t.id] > 0)?.id;
    if (prev.wb !== wb.id) {
      if (filled) setDock({ open: true, tab: filled, focus: null });
      return;
    }
    if (prev.sheet !== sheet.id) {
      if (dock.open && !counts[dock.tab] && filled) setDock({ ...dock, tab: filled, focus: null });
      return;
    }
    const grown = DOCK_TABS.find((t) => counts[t.id] > prev.counts[t.id])?.id;
    if (grown) setDock({ open: true, tab: grown, focus: newest(sheet, grown) });
  }, [wb.id, sheet.id, sig]); // eslint-disable-line react-hooks/exhaustive-deps
}

function newest(sheet: Sheet, tab: DockTab): string | null {
  if (tab === 'programas') return null;
  const list = tab === 'graficos' ? sheet.layout?.charts : tab === 'lienzos' ? sheet.layout?.canvases : sheet.layout?.views3d;
  return list?.[list.length - 1]?.id ?? null;
}
