// The book's what-if setup and the helpers the cards use to read and change it.
import { useMemo } from 'react';
import type { Sheet, Value, Workbook } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { labelOf } from '../../whatif/labels';
import type { WhatIf } from '../../whatif/model';

export function useWhatIf(wb: Workbook, sheet: Sheet, values: Record<string, Value>, edit: (e: Edit) => void) {
  const setup = wb.whatif;
  const home = setup ? wb.sheets.find((s) => s.id === setup.sheetId) ?? null : null;
  const onThisSheet = !!setup && setup.sheetId === sheet.id;
  const labels = useMemo(() => {
    const out: Record<string, string> = {};
    if (setup && home) for (const k of [...setup.inputs, ...setup.outputs]) out[k] = labelOf(home, home.id === sheet.id ? values : {}, k);
    return out;
  }, [setup, home, sheet.id, values]);
  const save = (next: WhatIf | null) => edit({ type: 'whatif', value: next });
  const patch = (p: Partial<WhatIf>) => setup && save({ ...setup, ...p });
  return { setup, home, onThisSheet, labels, save, patch };
}

export type WhatIfApi = ReturnType<typeof useWhatIf>;
