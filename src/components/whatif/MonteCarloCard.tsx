import { useEffect, useMemo, useRef, useState } from 'react';
import type { Sheet, Value, Workbook } from '../../model/types';
import { defaultDist, distProblem, rng, runChunk, summarize } from '../../whatif/montecarlo';
import { latinHypercube } from '../../stats/random';
import { DEFAULT_RUNS, type Dist, type SimSettings } from '../../whatif/model';
import { asNumber } from '../../whatif/recalc';
import { Card } from '../ui';
import { Histogram } from './Histogram';
import { readNumber, shown } from './shared';
import type { WhatIfApi } from './useWhatIf';

// Explorar → Monte Carlo: each uncertain datum gets a distribution; the book is calculated many
// times with random draws, in short chunks, so the bar fills and the histogram grows while it runs.

const RUNS = [500, 1000, 5000, 10000];
const BUDGET_MS = 40;
type Kind = Dist['kind'] | 'fixed';
const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'fixed', label: 'Fijo' },
  { kind: 'uniform', label: 'Uniforme' },
  { kind: 'triangular', label: 'Triangular' },
  { kind: 'normal', label: 'Normal' },
];
const FIELDS: Record<Dist['kind'], { f: string; label: string }[]> = {
  uniform: [{ f: 'min', label: 'mín.' }, { f: 'max', label: 'máx.' }],
  triangular: [{ f: 'min', label: 'mín.' }, { f: 'mode', label: 'más probable' }, { f: 'max', label: 'máx.' }],
  normal: [{ f: 'mean', label: 'media' }, { f: 'sd', label: 'desvío' }],
};

function convert(kind: Dist['kind'], value: number): Dist {
  const t = defaultDist(value) as Extract<Dist, { kind: 'triangular' }>;
  if (kind === 'uniform') return { kind, min: t.min, max: t.max };
  if (kind === 'normal') return { kind, mean: value, sd: Math.abs(value) * 0.1 };
  return t;
}

interface Run {
  total: number;
  results: (number | null)[];
  seed: number;
  output: string;
  running: boolean;
}

export function MonteCarloCard({ api, wb, sheet, values }: { api: WhatIfApi; wb: Workbook; sheet: Sheet; values: Record<string, Value> }) {
  const { setup, onThisSheet, labels } = api;
  const [run, setRun] = useState<Run | null>(null);
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  const numberOf = (k: string) => asNumber(values[k] ?? null);
  const sim: SimSettings | null = useMemo(() => {
    if (!setup) return null;
    if (setup.sim) return setup.sim;
    const dists: Record<string, Dist> = {};
    for (const k of setup.inputs) {
      const v = asNumber(values[k] ?? null);
      if (v !== null && v !== 0) dists[k] = defaultDist(v);
    }
    return { dists, runs: DEFAULT_RUNS, threshold: 0 };
  }, [setup, values]);
  const summary = useMemo(() => (run && sim ? summarize(run.results, sim.threshold) : null), [run, sim]);

  if (!setup || !onThisSheet || !sim || !setup.inputs.length || !setup.outputs.length) return null;
  const output = sim.output && setup.outputs.includes(sim.output) ? sim.output : setup.outputs[0];
  const set = (p: Partial<SimSettings>) => api.patch({ sim: { ...sim, ...p } });
  const setDist = (k: string, d: Dist | null) => {
    const dists = { ...sim.dists };
    if (d) dists[k] = d;
    else delete dists[k];
    set({ dists });
  };
  const problems = Object.entries(sim.dists)
    .filter(([k]) => setup.inputs.includes(k))
    .map(([k, d]) => [k, distProblem(d)] as const)
    .filter(([, p]) => p);
  const active = Object.fromEntries(Object.entries(sim.dists).filter(([k]) => setup.inputs.includes(k)));
  const canRun = !problems.length && Object.keys(active).length > 0;

  const start = () => {
    stop.current();
    const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;
    const next = rng(seed);
    const book = wb, sheetId = setup.sheetId, total = sim.runs;
    const results: (number | null)[] = [];
    const strata = sim.sampling === 'lhs' ? latinHypercube(total, Object.keys(active).length, next) : undefined;
    let timer = 0, cancelled = false;
    setRun({ total, results: [], seed, output, running: true });
    const step = () => {
      if (cancelled) return;
      const t0 = performance.now();
      while (results.length < total && performance.now() - t0 < BUDGET_MS) {
        const k = Math.min(5, total - results.length);
        results.push(...runChunk(book, sheetId, active, output, k, next, strata?.slice(results.length, results.length + k)));
      }
      const done = results.length >= total;
      setRun({ total, results: results.slice(), seed, output, running: !done });
      if (!done) timer = window.setTimeout(step, 0);
    };
    stop.current = () => {
      cancelled = true;
      clearTimeout(timer);
      setRun((r) => (r && r.running ? { ...r, running: false } : r));
    };
    timer = window.setTimeout(step, 0);
  };

  const fmt = (v: number) => shown(sheet, output, v);
  const pct = (x: number) => `${(x * 100).toLocaleString('es', { maximumFractionDigits: 1 })} %`;

  return (
    <Card title="Monte Carlo">
      <p>A cada dato incierto dale un rango; el libro se calcula muchas veces con valores al azar y se ve cómo se reparte el resultado.</p>
      <div className="mc-dists">
        {setup.inputs.map((k) => {
          const d = active[k];
          const base = numberOf(k);
          return (
            <div key={k} className="mc-dist">
              <span className="mc-name" title={k}>{labels[k]}</span>
              <select
                className="field"
                aria-label={`Distribución de ${labels[k]}`}
                value={d?.kind ?? 'fixed'}
                onChange={(e) => {
                  const kind = e.target.value as Kind;
                  setDist(k, kind === 'fixed' ? null : convert(kind, base ?? 0));
                }}
              >
                {KINDS.map((o) => (
                  <option key={o.kind} value={o.kind}>
                    {o.label}
                  </option>
                ))}
              </select>
              {d ? (
                FIELDS[d.kind].map(({ f, label }) => {
                  const v = (d as unknown as Record<string, number>)[f];
                  return (
                    <label key={f} className="mc-field">
                      <small>{label}</small>
                      <input
                        className="field"
                        aria-label={`${labels[k]}: ${label}`}
                        inputMode="decimal"
                        defaultValue={Number.isFinite(v) ? String(+v.toPrecision(6)) : ''}
                        key={`${d.kind}:${v}`}
                        onBlur={(e) => {
                          const n = readNumber(e.target.value);
                          if (n !== v) setDist(k, { ...d, [f]: n } as Dist);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                      />
                    </label>
                  );
                })
              ) : (
                <span className="muted">{base === null ? '—' : shown(sheet, k, base)}</span>
              )}
            </div>
          );
        })}
      </div>
      {problems.map(([k, p]) => (
        <p key={k} role="alert" className="mc-problem">
          {labels[k]}: {p}
        </p>
      ))}
      <div className="whatif-row">
        {setup.outputs.length > 1 && (
          <select className="field" aria-label="Resultado simulado" value={output} onChange={(e) => set({ output: e.target.value })}>
            {setup.outputs.map((k) => (
              <option key={k} value={k}>
                {labels[k]}
              </option>
            ))}
          </select>
        )}
        <select className="field" aria-label="Muestreo" title="El hipercubo latino reparte las corridas parejo por todo el rango de cada dato: con menos corridas se llega al mismo resultado." value={sim.sampling ?? 'random'} onChange={(e) => set({ sampling: e.target.value as SimSettings['sampling'] })}>
          <option value="random">Al azar</option>
          <option value="lhs">Hipercubo latino</option>
        </select>
        <select className="field" aria-label="Corridas" value={sim.runs} onChange={(e) => set({ runs: Number(e.target.value) })}>
          {[...new Set([...RUNS, sim.runs])].sort((a, b) => a - b).map((n) => (
            <option key={n} value={n}>
              {n.toLocaleString('es')} corridas
            </option>
          ))}
        </select>
      </div>
      <label className="mc-threshold">
        <span>Probabilidad de que {labels[output]} sea menor que</span>
        <input
          className="field"
          aria-label="Umbral"
          inputMode="decimal"
          defaultValue={String(sim.threshold)}
          key={sim.threshold}
          onBlur={(e) => {
            const n = readNumber(e.target.value);
            if (Number.isFinite(n) && n !== sim.threshold) set({ threshold: n });
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </label>
      <div className="whatif-row">
        {run?.running ? (
          <button type="button" className="pill" onClick={() => stop.current()}>
            Detener
          </button>
        ) : (
          <button type="button" className="btn-primary" disabled={!canRun} onClick={start}>
            Simular
          </button>
        )}
      </div>
      {run && (
        <>
          <div className="mc-progress" role="progressbar" aria-label="Avance de la simulación" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.results.length}>
            <span style={{ width: `${(run.results.length / run.total) * 100}%` }} />
          </div>
          <p className="muted" role="status">
            {run.results.length.toLocaleString('es')} de {run.total.toLocaleString('es')} corridas{run.running ? '…' : !run.running && run.results.length < run.total ? ' (detenida)' : ''}
          </p>
        </>
      )}
      {run && summary && run.output === output && (
        <>
          <dl className="mc-stats" aria-label="Resumen de la simulación">
            <div><dt>Media</dt><dd>{fmt(summary.mean)}</dd></div>
            <div><dt>P5</dt><dd>{fmt(summary.p5)}</dd></div>
            <div><dt>P50</dt><dd>{fmt(summary.p50)}</dd></div>
            <div><dt>P95</dt><dd>{fmt(summary.p95)}</dd></div>
            <div className="wide"><dt>Menor que {fmt(sim.threshold)}</dt><dd>{pct(summary.below)}</dd></div>
          </dl>
          <Histogram summary={summary} threshold={sim.threshold} fmt={fmt} />
          <p className="muted mc-note">
            Simulado: {summary.n.toLocaleString('es')} corridas, semilla {run.seed}.{summary.errors > 0 && ` ${summary.errors} dieron error y no cuentan.`}
          </p>
        </>
      )}
      {run && !summary && run.results.length > 0 && <p role="alert">{labels[output]} no dio un número en ninguna corrida.</p>}
    </Card>
  );
}
