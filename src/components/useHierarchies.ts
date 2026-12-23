import { useMemo } from 'react';
import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { sheetHierarchy, type SheetHierarchy } from '../equations/hierarchy';
import { useZoneSettings } from './useZoneSettings';

/** The sheet hierarchies of a book, kept while the book and the zone options stay the same. */
export function useHierarchies(wb: Workbook, evaluation: Evaluation): Record<string, SheetHierarchy> {
  const { options } = useZoneSettings();
  return useMemo(
    () => Object.fromEntries(wb.sheets.map((s) => [s.id, sheetHierarchy(wb, evaluation.values, s, options)])),
    [wb, evaluation, options],
  );
}
