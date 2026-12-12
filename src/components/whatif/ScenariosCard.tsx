import { useMemo, useState } from 'react';
import type { Sheet, Workbook } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { compareScenarios, currentValues, nextName } from '../../whatif/scenarios';
import { Card } from '../ui';
import { shown } from './shared';
import type { WhatIfApi } from './useWhatIf';

// Explorar → Escenarios: named sets of values for the data (pesimista, base, optimista) and the
// results of each side by side. The values can be changed in the table; «Mostrar» writes a
// scenario into the sheet (Ctrl+Z goes back).

export function ScenariosCard({ api, wb, sheet, edit }: { api: WhatIfApi; wb: Workbook; sheet: Sheet; edit(e: Edit): void }) {
  const { setup, onThisSheet, labels } = api;
  const [name, setName] = useState('');
  const rows = useMemo(() => (setup && onThisSheet && setup.outputs.length ? compareScenarios(wb, setup) : []), [wb, setup, onThisSheet]);
  if (!setup || !onThisSheet || !setup.inputs.length) return null;
  const list = setup.scenarios ?? [];

  const add = () => {
    const n = name.trim() || nextName(list);
    const values = currentValues(wb, setup);
    const at = list.findIndex((s) => s.name.toLowerCase() === n.toLowerCase());
    api.patch({ scenarios: at >= 0 ? list.map((s, i) => (i === at ? { name: s.name, values } : s)) : [...list, { name: n, values }] });
    setName('');
  };
  const setValue = (i: number, key: string, raw: string) => {
    const sc = list[i];
    if ((sc.values[key] ?? '') === raw) return;
    api.patch({ scenarios: list.map((s, j) => (j === i ? { ...s, values: { ...s.values, [key]: raw } } : s)) });
  };
  const showIt = (i: number) => {
    for (const k of setup.inputs) {
      const raw = list[i].values[k];
      if (raw !== undefined && raw !== sheet.cells[k]?.raw) edit({ type: 'setCell', sheetId: sheet.id, key: k, raw });
    }
  };
  // The best scenario of each result is marked (the highest; a result can mean "less is better", so it's only a hint).
  const best = setup.outputs.map((_, o) => {
    const nums = rows.map((r) => r.outputs[o]).map((v) => (typeof v === 'number' ? v : -Infinity));
    const max = Math.max(...nums);
    return rows.length > 1 && Number.isFinite(max) ? nums.indexOf(max) : -1;
  });

  return (
    <Card title="Escenarios">
      <p>Guardá juegos de valores de los datos y mirá los resultados de cada uno, lado a lado. Los valores se cambian en la tabla.</p>
      <div className="whatif-add">
        <input className="field" aria-label="Nombre del escenario" placeholder={nextName(list)} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button type="button" className="pill" onClick={add}>
          Guardar los valores de ahora
        </button>
      </div>
      {list.length > 0 && (
        <div className="whatif-table-wrap">
          <table className="whatif-table" aria-label="Escenarios comparados">
            <thead>
              <tr>
                <th scope="col" />
                {rows.length ? rows.map((r) => <th key={r.name} scope="col">{r.name}</th>) : [<th key="a" scope="col">Actual</th>, ...list.map((s) => <th key={s.name} scope="col">{s.name}</th>)]}
              </tr>
            </thead>
            <tbody>
              {setup.inputs.map((k, ki) => (
                <tr key={k}>
                  <th scope="row" title={k}>{labels[k]}</th>
                  <td className="now">{shown(sheet, k, rows[0]?.inputs[ki] ?? sheet.cells[k]?.raw ?? '')}</td>
                  {list.map((s, i) => (
                    <td key={s.name}>
                      <input
                        className="field"
                        aria-label={`${labels[k]} en ${s.name}`}
                        defaultValue={s.values[k] ?? ''}
                        key={`${s.name}:${s.values[k] ?? ''}`}
                        onBlur={(e) => setValue(i, k, e.target.value.trim())}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              {setup.outputs.map((k, o) => (
                <tr key={k} className="result">
                  <th scope="row" title={k}>{labels[k]}</th>
                  {rows.map((r, i) => (
                    <td key={r.name} className={i === best[o] ? 'best' : undefined} title={i === best[o] ? 'El más alto' : undefined}>
                      {shown(sheet, k, r.outputs[o])}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="actions">
                <th scope="row" />
                <td />
                {list.map((s, i) => (
                  <td key={s.name}>
                    <button type="button" className="pill" onClick={() => showIt(i)} title={`Escribe los valores de «${s.name}» en la hoja (Ctrl+Z vuelve)`}>
                      Mostrar
                    </button>
                    <button type="button" className="pill danger" aria-label={`Quitar «${s.name}»`} onClick={() => api.patch({ scenarios: list.filter((_, j) => j !== i) })}>
                      ×
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {!setup.outputs.length && <p className="muted">Elegí también los resultados para compararlos.</p>}
    </Card>
  );
}
