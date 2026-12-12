import { useMemo, useState } from 'react';
import { evaluateWorkbook, type Evaluation } from '../engine/evaluate';
import { CHANGE_TEXT, compareBooks, type ChangeKind } from '../model/compare';
import type { Workbook } from '../model/types';

// Historial de versiones → Comparar: every cell that differs between a saved version and the
// book now, results that moved included; a click goes to the cell, and they can be marked.

const SHOWN = 200;

export function VersionCompare({ then, now, evaluation, goTo, mark }: {
  then: Workbook;
  now: Workbook;
  evaluation: Evaluation;
  goTo(sheetId: string, key: string): void;
  mark(h: { sheetId: string; keys: string[] } | null): void;
}) {
  const thenEval = useMemo(() => evaluateWorkbook(then), [then]);
  const changes = useMemo(() => compareBooks(then, thenEval, now, evaluation), [then, thenEval, now, evaluation]);
  const [only, setOnly] = useState<ChangeKind | 'all'>('all');
  const counts = new Map<ChangeKind, number>();
  for (const c of changes) counts.set(c.kind, (counts.get(c.kind) ?? 0) + 1);
  const list = only === 'all' ? changes : changes.filter((c) => c.kind === only);
  if (!changes.length) return <p className="muted">No hay diferencias en las celdas ni en sus resultados.</p>;
  const many = new Set(changes.map((c) => c.sheetId)).size > 1;
  return (
    <div className="vc-box">
      <div className="row vc-filter" role="group" aria-label="Qué diferencias mostrar">
        <button type="button" className="pill" aria-pressed={only === 'all'} onClick={() => setOnly('all')}>Todas ({changes.length})</button>
        {[...counts].map(([k, n]) => (
          <button key={k} type="button" className="pill" aria-pressed={only === k} onClick={() => setOnly(k)}>
            {CHANGE_TEXT[k]} ({n})
          </button>
        ))}
      </div>
      <div className="vc-list" role="list">
        {list.slice(0, SHOWN).map((c) => (
          <button key={`${c.sheetId}!${c.key}`} type="button" role="listitem" className={`vc-row vc-${c.kind}`} onClick={() => goTo(c.sheetId, c.key)}>
            <span className="mono">{many ? `${c.sheet}!` : ''}{c.key}</span>
            <span className="vc-kind">{CHANGE_TEXT[c.kind]}</span>
            <span className="vc-vals mono">
              <s>{c.before || '(vacía)'}</s> → <b>{c.after || '(vacía)'}</b>
            </span>
          </button>
        ))}
      </div>
      {list.length > SHOWN && <small className="muted">Y {list.length - SHOWN} más.</small>}
      <div className="row">
        <button
          type="button"
          className="pill"
          onClick={() => {
            const first = list[0];
            mark({ sheetId: first.sheetId, keys: list.filter((c) => c.sheetId === first.sheetId).map((c) => c.key) });
            goTo(first.sheetId, first.key);
          }}
        >
          Marcar en la hoja
        </button>
        <button type="button" className="pill" onClick={() => mark(null)}>Quitar marcas</button>
      </div>
    </div>
  );
}
