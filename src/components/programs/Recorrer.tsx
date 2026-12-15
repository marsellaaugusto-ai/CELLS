import { useEffect, useState } from 'react';
import type { FrameTrace } from '../../programs/run';
import type { FrameNode } from '../../programs/types';
import { PlayIcon } from '../ui';

export interface Scrub {
  frame: string;
  /** The round looked at, from 0. */
  k: number;
}

/**
 * Recorrer: goes through the rounds a frame did, one by one, with a slider. The program already
 * ran (it takes an instant); this shows what was on every wire at each round and which case was
 * chosen, forwards and backwards.
 */
export function Recorrer({ frames, traces, scrub, setScrub, start, onSample }: {
  frames: FrameNode[];
  traces: Map<string, FrameTrace>;
  scrub: Scrub | null;
  setScrub(s: Scrub | null): void;
  /** A compared starting value being gone through (chosen in the Gráfico), or null for the sample. */
  start?: string | null;
  /** Back to the sample's run. */
  onSample?(): void;
}) {
  const [playing, setPlaying] = useState(false);
  const frame = frames.find((f) => f.id === scrub?.frame) ?? frames[0];
  const trace = frame ? traces.get(frame.id) : undefined;
  const rounds = trace?.rounds.length ?? 0;
  const k = scrub && scrub.frame === frame?.id ? Math.min(scrub.k, rounds - 1) : null;

  useEffect(() => {
    if (!playing || !frame) return;
    const t = setInterval(() => {
      const next = (k ?? -1) + 1;
      if (next >= rounds) setPlaying(false);
      else setScrub({ frame: frame.id, k: next });
    }, 450);
    return () => clearInterval(t);
  }, [playing, k, rounds, frame, setScrub]);

  if (!frame || !trace) return null;
  const go = (n: number) => setScrub({ frame: frame.id, k: Math.max(0, Math.min(rounds - 1, n)) });
  return (
    <div className="pg-recorrer" role="group" aria-label="Recorrer las vueltas">
      <strong>Recorrer</strong>
      {start && (
        <span className="pg-walk" title="Las vueltas de este valor inicial (elegido en el Gráfico); el lienzo muestra sus valores">
          desde <b>{start}</b>
          {onSample && (
            <button type="button" className="pg-tool" aria-label="Volver al valor de prueba" title="Volver al valor de prueba" onClick={onSample}>
              ×
            </button>
          )}
        </span>
      )}
      {frames.length > 1 && (
        <select className="pg-select" aria-label="Marco" value={frame.id} onChange={(e) => setScrub({ frame: e.target.value, k: 0 })}>
          {frames.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label || (f.kind === 'iterate' ? 'Iterar' : 'Para cada')}
            </option>
          ))}
        </select>
      )}
      {rounds === 0 ? (
        <span className="pg-muted">No dio ninguna vuelta: {trace.message}.</span>
      ) : (
        <>
          <button type="button" className="pg-tool" aria-label="Vuelta anterior" disabled={k === null || k === 0} onClick={() => go((k ?? 1) - 1)}>
            ◀
          </button>
          <button type="button" className="pg-tool" aria-label={playing ? 'Pausar' : 'Reproducir'} title={playing ? 'Pausar' : 'Reproducir las vueltas'} onClick={() => {
            if (!playing && (k === null || k >= rounds - 1)) setScrub({ frame: frame.id, k: 0 });
            setPlaying(!playing);
          }}>
            {playing ? '❚❚' : <PlayIcon />}
          </button>
          <button type="button" className="pg-tool" aria-label="Vuelta siguiente" disabled={k !== null && k >= rounds - 1} onClick={() => go((k ?? -1) + 1)}>
            ▶
          </button>
          <input
            type="range"
            className="pg-range"
            aria-label="Vuelta"
            min={0}
            max={rounds - 1}
            value={k ?? rounds - 1}
            onChange={(e) => go(Number(e.target.value))}
          />
          <span className="pg-round">
            {k === null
              ? `al final · ${trace.steps} ${frame.kind === 'each' ? (trace.steps === 1 ? 'elemento' : 'elementos') : trace.steps === 1 ? 'vuelta' : 'vueltas'}`
              : `${frame.kind === 'each' ? 'elemento' : 'vuelta'} ${k + 1} de ${rounds}${trace.truncated ? '+' : ''}`}
          </span>
          {k !== null && (
            <button type="button" className="pill" onClick={() => { setPlaying(false); setScrub(null); }}>
              Ver el final
            </button>
          )}
        </>
      )}
      <span className="pg-reason" title="Por qué paró">{trace.message}</span>
    </div>
  );
}
