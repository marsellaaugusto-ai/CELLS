import type { PointerEvent as ReactPointerEvent } from 'react';
import { Field } from '../canvas/Field';
import { FRAME_HEAD, portSpots } from '../../programs/layout';
import { variableProblem } from '../../programs/ports';
import { shortValue } from '../../programs/sample';
import type { FrameNode, ProgramNode } from '../../programs/types';
import { formulaProblems, KIND_NAME, NodeHead, type NodeViewProps } from './NodeCard';
import { PortDot } from './PortDot';

/** The numbers of a frame as written: «n, m» → ['n', 'm']; null when a name doesn't serve. */
function parseStates(text: string): string[] | null {
  const list = text.split(/[;,\s]+/).map((s) => s.trim()).filter(Boolean);
  if (!list.length || new Set(list.map((s) => s.toLowerCase())).size !== list.length) return null;
  if (list.some((s) => variableProblem(s) || s.toLowerCase() === 'k')) return null;
  return list;
}

/**
 * A frame's box, drawn behind the wires: its header with the settings, and a corner to resize
 * it. Its ports go in front of the wires (FramePorts).
 */
export function FrameBox(p: NodeViewProps & { size: { w: number; h: number }; status?: string; round?: string; startResize(e: ReactPointerEvent): void }) {
  const n = p.node as FrameNode;
  const problems = [...formulaProblems(n), ...p.problems];
  return (
    <div
      className={`pg-frame pg-frame-${n.kind}${p.selected ? ' pg-selected' : ''}`}
      style={{ left: p.at.x, top: p.at.y, width: p.size.w, height: p.size.h }}
      onPointerDown={(e) => {
        e.stopPropagation();
        p.select();
      }}
    >
      <NodeHead title={KIND_NAME[n.kind]} sub={n.label} rename={(v) => p.change({ label: v || undefined } as Partial<ProgramNode>)} onDrag={p.startDrag} remove={p.remove} duplicate={p.duplicate} />
      <div className={`pg-frame-settings pg-settings-${n.kind}`} style={{ height: FRAME_HEAD - 36 }}>
        {n.kind === 'iterate' ? (
          <>
            <label className="pg-mini">
              <span>estados</span>
              <Field
                label="Estados (separados por coma)"
                value={n.states.join(', ')}
                onSave={(v) => {
                  const states = parseStates(v);
                  if (states) p.change({ states } as Partial<ProgramNode>);
                }}
              />
            </label>
            <label className="pg-mini pg-mini-wide">
              <span>parar si</span>
              <Field label="Parar cuando" value={n.stop} onSave={(v) => p.change({ stop: v.replace(/^=/, '') } as Partial<ProgramNode>)} placeholder="n=1 (vacío: no)" />
            </label>
            <label className="pg-mini">
              <span>tolerancia</span>
              <Field
                label="Tolerancia: parar cuando ningún estado cambia más que esto"
                value={n.tol === null ? '' : String(n.tol).replace('.', ',')}
                placeholder="no"
                onSave={(v) => {
                  const t = v.trim() === '' ? null : Number(v.replace(',', '.'));
                  if (t === null || (Number.isFinite(t) && t >= 0)) p.change({ tol: t } as Partial<ProgramNode>);
                }}
              />
            </label>
            <label className="pg-mini">
              <span>máx. vueltas</span>
              <Field
                label="Máximo de vueltas"
                value={String(n.max)}
                onSave={(v) => {
                  const m = Math.floor(Number(v.replace(/\./g, '')));
                  if (m >= 1 && m <= 1_000_000) p.change({ max: m } as Partial<ProgramNode>);
                }}
              />
            </label>
            <div className="pg-checks">
              <label className="pg-mini pg-exact" title="Calcular cada vuelta con fracciones exactas en vez de decimales: nada se redondea (3+4i a la mitad 200 veces da …/2¹⁵¹ con todas sus cifras). Es más lento; lo que no puede ser fracción (IM.ABS de 1+i es √2) sale en decimal.">
                <input type="checkbox" aria-label="Fracciones exactas" checked={!!n.exact} onChange={(e) => p.change({ exact: e.target.checked || undefined } as Partial<ProgramNode>)} />
                <span>fracciones exactas</span>
              </label>
              <label className="pg-mini pg-exact" title="Parar cuando los estados vuelven a valer lo mismo que en una vuelta anterior: de ahí en más todo se repite. Sacalo si adentro se usa k (la vuelta), porque entonces no se repite.">
                <input type="checkbox" aria-label="Parar si se repite" checked={n.cycle !== false} onChange={(e) => p.change({ cycle: e.target.checked ? undefined : false } as Partial<ProgramNode>)} />
                <span>parar si se repite</span>
              </label>
            </div>
          </>
        ) : (
          <>
            <label className="pg-mini">
              <span>elemento</span>
              <Field label="Nombre de cada elemento" value={n.item} onSave={(v) => !variableProblem(v.trim()) && p.change({ item: v.trim() } as Partial<ProgramNode>)} />
            </label>
            <label className="pg-mini">
              <span>posición</span>
              <Field label="Nombre de la posición" value={n.index} onSave={(v) => !variableProblem(v.trim()) && p.change({ index: v.trim() } as Partial<ProgramNode>)} />
            </label>
            <label className="pg-mini pg-exact" title="De una matriz, dar una vuelta por fila: el elemento es la fila entera, como una lista. Sin esto, una vuelta por cada número.">
              <input type="checkbox" aria-label="Recorrer por filas" checked={n.by === 'rows'} onChange={(e) => p.change({ by: e.target.checked ? 'rows' : undefined } as Partial<ProgramNode>)} />
              <span>por filas</span>
            </label>
          </>
        )}
      </div>
      <div className="pg-frame-foot">
        {p.round && <b>{p.round}</b>}
        {p.status && <span>{p.status}</span>}
        {problems.length > 0 && <span className="pg-bad">{problems.join(' · ')}</span>}
      </div>
      <div className="pg-resize" role="separator" aria-label="Cambiar el tamaño del marco" title="Arrastrá para cambiar el tamaño" onPointerDown={p.startResize} />
    </div>
  );
}

/** A frame's ports, in front of the wires. */
export function FramePorts(p: Pick<NodeViewProps, 'node' | 'at' | 'valueOf' | 'wired' | 'startWire'> & { tint?: string }) {
  const n = p.node;
  const dx = p.at.x - n.x, dy = p.at.y - n.y;
  return (
    <div className="pg-frame-ports" style={{ left: p.at.x, top: p.at.y }}>
      {portSpots(n).map(({ port, spot }) => (
        <PortDot
          key={`${spot.dir}:${spot.inner}:${port.id}`}
          node={n.id}
          id={port.id}
          label={port.label}
          name={KIND_NAME[n.kind]}
          sub={port.sub}
          color={spot.dir === 'out' ? p.tint : undefined}
          spot={{ ...spot, x: spot.x + dx, y: spot.y + dy }}
          origin={p.at}
          wired={p.wired(n.id, port.id)}
          value={spot.dir === 'out' && !/^(hist:|motivo$)/.test(port.id) ? shortValue(p.valueOf(`${n.id}:${port.id}`), 10) : undefined}
          full={spot.dir === 'out' && !/^(hist:|motivo$)/.test(port.id) ? shortValue(p.valueOf(`${n.id}:${port.id}`), 2000) : undefined}
          onStart={p.startWire}
        />
      ))}
    </div>
  );
}
