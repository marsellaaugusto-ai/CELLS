import { useState } from 'react';
import { rectLabel, toKey, type Rect } from '../../model/address';
import type { Sheet } from '../../model/types';
import { notify } from '../Notices';
import { Card } from '../ui';
import { keysOfText, keysText, MAX_KEYS } from './shared';
import type { WhatIfApi } from './useWhatIf';

// Explorar → Escenarios y riesgo: which data change and which results are watched, chosen once
// for Escenarios, Tornado and Monte Carlo.

const keysOfRect = (r: Rect) => {
  const out: string[] = [];
  for (let rr = r.r0; rr <= r.r1 && out.length <= MAX_KEYS; rr++) for (let cc = r.c0; cc <= r.c1 && out.length <= MAX_KEYS; cc++) out.push(toKey(rr, cc));
  return out;
};

const same = (a: string[], b: string[]) => a.length === b.length && a.every((k, i) => k === b[i]);

export function WhatIfSetupCard({ api, sheet, rect, goTo }: { api: WhatIfApi; sheet: Sheet; rect: Rect; goTo(sheetId: string, key: string): void }) {
  const { setup, home, onThisSheet, labels } = api;
  const [inputs, setInputs] = useState(onThisSheet ? keysText(setup!.inputs) : '');
  const [outputs, setOutputs] = useState(onThisSheet ? keysText(setup!.outputs) : '');
  const [seen, setSeen] = useState(setup);
  if (seen !== setup) {
    setSeen(setup);
    if (setup && onThisSheet) {
      setInputs(keysText(setup.inputs));
      setOutputs(keysText(setup.outputs));
    }
  }

  const apply = (inText: string, outText: string) => {
    const ins = inText.trim() ? keysOfText(inText, sheet) : [];
    const outs = outText.trim() ? keysOfText(outText, sheet) : [];
    if (ins === null) return notify(`No entiendo «${inText}». Escribí celdas o rangos, como C4:C8.`);
    if (outs === null) return notify(`No entiendo «${outText}». Escribí celdas o rangos, como G11:G12.`);
    if (ins.length > MAX_KEYS || outs.length > MAX_KEYS) return notify(`Son demasiadas celdas (hasta ${MAX_KEYS}).`);
    const isFormula = (k: string) => (sheet.cells[k]?.raw ?? '').startsWith('=');
    const formulas = ins.filter(isFormula);
    const data = ins.filter((k) => !isFormula(k) && (sheet.cells[k]?.raw ?? '').trim() !== '');
    const results = outs.filter(isFormula);
    if (formulas.length) notify(`${keysText(formulas)} ${formulas.length === 1 ? 'tiene una fórmula: no la uso' : 'tienen fórmulas: no las uso'} como dato (los datos son valores escritos).`);
    if (outs.length && results.length < outs.length) notify('Los resultados tienen que ser fórmulas: dejé afuera las celdas que no lo son.');
    if (onThisSheet && setup && same(setup.inputs, data) && same(setup.outputs, results)) return;
    const keep = onThisSheet ? { scenarios: setup?.scenarios, sim: setup?.sim } : {};
    api.save({ sheetId: sheet.id, inputs: data, outputs: results, ...keep });
  };

  return (
    <Card title="Escenarios y riesgo">
      <p>
        Elegí los datos que pueden cambiar (la inversión, la tasa, las ventas) y los resultados que te importan (el VAN, la TIR). Con eso
        comparás escenarios, ves qué dato pesa más (tornado) y simulás la incertidumbre (Monte Carlo).
      </p>
      {setup && !onThisSheet && home && (
        <p className="whatif-elsewhere">
          Está armado en la hoja «{home.name}».{' '}
          <button type="button" className="pill" onClick={() => goTo(home.id, setup.inputs[0] ?? 'A1')}>
            Ir a «{home.name}»
          </button>
        </p>
      )}
      <div className="seek-grid whatif-grid">
        <label>
          Datos que cambian
          <span className="whatif-pick">
            <input className="field" placeholder="C4:C8" aria-label="Datos que cambian" value={inputs} onChange={(e) => setInputs(e.target.value)} onBlur={() => apply(inputs, outputs)} onKeyDown={(e) => e.key === 'Enter' && apply(inputs, outputs)} />
            <button type="button" className="pill" title="Usar las celdas seleccionadas" onClick={() => { const t = keysText(keysOfRect(rect)); setInputs(t); apply(t, outputs); }}>
              {rectLabel(rect)}
            </button>
          </span>
        </label>
        <label>
          Resultados
          <span className="whatif-pick">
            <input className="field" placeholder="G11:G12" aria-label="Resultados que se miran" value={outputs} onChange={(e) => setOutputs(e.target.value)} onBlur={() => apply(inputs, outputs)} onKeyDown={(e) => e.key === 'Enter' && apply(inputs, outputs)} />
            <button type="button" className="pill" title="Usar las celdas seleccionadas" onClick={() => { const t = keysText(keysOfRect(rect)); setOutputs(t); apply(inputs, t); }}>
              {rectLabel(rect)}
            </button>
          </span>
        </label>
      </div>
      {setup && onThisSheet && (setup.inputs.length > 0 || setup.outputs.length > 0) && (
        <ul className="whatif-chips" aria-label="Lo elegido">
          {setup.inputs.map((k) => (
            <li key={k} className="chip in" title={`Dato: ${k}`}>
              {labels[k]} <small>{k}</small>
            </li>
          ))}
          {setup.outputs.map((k) => (
            <li key={k} className="chip out" title={`Resultado: ${k}`}>
              {labels[k]} <small>{k}</small>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
