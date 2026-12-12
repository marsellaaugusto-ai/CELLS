import { useMemo, useState } from 'react';
import type { Sheet, Workbook } from '../../model/types';
import { tornado, type TornadoResult } from '../../whatif/tornado';
import { Card } from '../ui';
import { shown } from './shared';
import type { WhatIfApi } from './useWhatIf';

// Explorar → Tornado: each datum down and up by the same share, one at a time; the bars show how
// far the result goes each way, from the datum that moves it most. It's recalculated as the
// book changes.

const SHARES = [0.05, 0.1, 0.2, 0.3];
const pct = (s: number) => `${Math.round(s * 100)} %`;

export function TornadoCard({ api, wb, sheet }: { api: WhatIfApi; wb: Workbook; sheet: Sheet }) {
  const { setup, onThisSheet, labels } = api;
  const [share, setShare] = useState(0.1);
  const [pick, setPick] = useState<string | null>(null);
  const output = setup && (pick && setup.outputs.includes(pick) ? pick : setup.outputs[0]);
  const result = useMemo(() => (setup && onThisSheet && output && setup.inputs.length ? tornado(wb, setup.sheetId, setup.inputs, output, share) : null), [wb, setup, onThisSheet, output, share]);
  if (!setup || !onThisSheet || !setup.inputs.length || !output || !result) return null;
  return (
    <Card title="Tornado">
      <p>Cuánto se mueve el resultado si cada dato baja o sube un {pct(share)}, de a uno. Arriba, el dato que más pesa.</p>
      <div className="whatif-row">
        {setup.outputs.length > 1 && (
          <select className="field" aria-label="Resultado del tornado" value={output} onChange={(e) => setPick(e.target.value)}>
            {setup.outputs.map((k) => (
              <option key={k} value={k}>
                {labels[k]}
              </option>
            ))}
          </select>
        )}
        <select className="field" aria-label="Cuánto cambia cada dato" value={share} onChange={(e) => setShare(Number(e.target.value))}>
          {SHARES.map((s) => (
            <option key={s} value={s}>
              ± {pct(s)}
            </option>
          ))}
        </select>
      </div>
      <TornadoChart result={result} sheet={sheet} output={output} labels={labels} share={share} />
    </Card>
  );
}

function TornadoChart({ result, sheet, output, labels, share }: { result: TornadoResult; sheet: Sheet; output: string; labels: Record<string, string>; share: number }) {
  const { base, bars, skipped } = result;
  if (base === null) return <p role="status">{labels[output]} no da un número ahora: revisá la fórmula.</p>;
  const ends = bars.flatMap((b) => [b.atLow, b.atHigh]).filter((x): x is number => x !== null);
  const lo = Math.min(base, ...ends), hi = Math.max(base, ...ends);
  const span = hi - lo || 1;
  const x = (v: number) => ((v - lo) / span) * 100;
  const show = (v: number | null) => (v === null ? '—' : shown(sheet, output, v));
  return (
    <figure className="tornado" aria-label={`Tornado de ${labels[output]}`}>
      <div className="chart-legend">
        <span><i className="sw low" /> dato −{Math.round(share * 100)} %</span>
        <span><i className="sw high" /> dato +{Math.round(share * 100)} %</span>
        <span className="muted">base {show(base)}</span>
      </div>
      <ol className="tornado-rows">
        {bars.map((b) => {
          const seg = (v: number | null, kind: 'low' | 'high') => {
            if (v === null) return null;
            const a = Math.min(x(v), x(base)), w = Math.abs(x(v) - x(base));
            return (
              <span
                className={`t-seg ${kind}${v < base ? ' left' : ' right'}`}
                style={{ left: `${a}%`, width: `max(${w}%, 2px)` }}
                title={`${labels[b.key]} ${kind === 'low' ? 'baja' : 'sube'} a ${shown(sheet, b.key, kind === 'low' ? b.low : b.high)}: ${labels[output]} = ${show(v)}`}
              />
            );
          };
          return (
            <li key={b.key}>
              <div className="t-label">
                <span>{labels[b.key]}</span>
                <small>{show(Math.min(b.atLow ?? base, b.atHigh ?? base))} a {show(Math.max(b.atLow ?? base, b.atHigh ?? base))}</small>
              </div>
              <div className="t-track">
                <span className="t-base" style={{ left: `${x(base)}%` }} />
                {seg(b.atLow, 'low')}
                {seg(b.atHigh, 'high')}
              </div>
            </li>
          );
        })}
      </ol>
      {skipped.length > 0 && <figcaption className="muted">Sin barra: {skipped.map((k) => labels[k] ?? k).join(', ')} (no es un número distinto de 0).</figcaption>}
    </figure>
  );
}
