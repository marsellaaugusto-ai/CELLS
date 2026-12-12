import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Field } from '../canvas/Field';
import { headPorts, portSpots, nodeWidth } from '../../programs/layout';
import { formulasOf, formulaVars, variableProblem } from '../../programs/ports';
import { shortValue } from '../../programs/sample';
import type { CasesNode, ProgramNode, PValue } from '../../programs/types';
import { PortDot, type WireStart } from './PortDot';

export const KIND_NAME: Record<ProgramNode['kind'], string> = {
  input: 'Entrada',
  value: 'Valor',
  formula: 'Fórmula',
  cases: 'Por tramos',
  iterate: 'Iterar',
  each: 'Para cada',
  output: 'Salida',
};

export interface NodeViewProps {
  node: ProgramNode;
  /** The value on a port of a node ("nodeId:port"), as the last run or the round being looked at left it. */
  valueOf(key: string): PValue | undefined;
  /** Is a wire plugged into this port? */
  wired(node: string, port: string): boolean;
  /** The case a Por tramos node chose (-1: «si no»). */
  chosen?: number;
  problems: string[];
  selected: boolean;
  /** Where the node is drawn now (it moves while dragged). */
  at: { x: number; y: number };
  change(patch: Partial<ProgramNode>): void;
  remove(): void;
  duplicate(): void;
  select(): void;
  startDrag(e: ReactPointerEvent): void;
  startWire(s: WireStart, e: ReactPointerEvent): void;
}

/** The header every node and frame has: its kind, a handle to drag it, and its buttons. */
export function NodeHead({ title, sub, onDrag, remove, duplicate }: { title: string; sub?: string; onDrag(e: ReactPointerEvent): void; remove(): void; duplicate(): void }) {
  return (
    <div className="pg-head" onPointerDown={onDrag} title="Arrastrá para mover">
      <span className="pg-kind">{title}</span>
      {sub && <span className="pg-sub">{sub}</span>}
      <span className="pg-head-tools">
        <button type="button" className="pg-tool" aria-label={`Duplicar ${title}`} title="Duplicar" onPointerDown={(e) => e.stopPropagation()} onClick={duplicate}>
          ⧉
        </button>
        <button type="button" className="pg-tool" aria-label={`Borrar ${title}`} title="Borrar (Supr)" onPointerDown={(e) => e.stopPropagation()} onClick={remove}>
          ×
        </button>
      </span>
    </div>
  );
}

/** What is wrong with a node's formulas, in words. */
export function formulaProblems(n: ProgramNode): string[] {
  const out: string[] = [];
  for (const f of formulasOf(n)) {
    const { vars, error } = formulaVars(f);
    if (error) out.push(error);
    for (const v of vars) {
      const p = variableProblem(v);
      if (p) out.push(p);
    }
  }
  return [...new Set(out)];
}

/** A node that is not a frame: Entrada, Valor, Fórmula, Por tramos or Salida. */
export function NodeCard(p: NodeViewProps) {
  const { node: n } = p;
  const spots = portSpots(n);
  const rows = headPorts(n) ? 0 : Math.max(spots.filter((s) => s.spot.dir === 'in').length, spots.filter((s) => s.spot.dir === 'out').length);
  const problems = [...formulaProblems(n), ...p.problems];
  let body: ReactNode = null;
  switch (n.kind) {
    case 'input':
      body = (
        <>
          <label className="pg-row">
            <span>nombre</span>
            <Field label="Nombre de la entrada" value={n.name} onSave={(v) => v.trim() && p.change({ name: v.trim() })} />
          </label>
          <label className="pg-row">
            <span>prueba</span>
            <Field label="Valor de prueba" value={n.sample} onSave={(v) => p.change({ sample: v })} placeholder="7, 1+2i, {1;2;3}" />
          </label>
        </>
      );
      break;
    case 'value':
      body = (
        <>
          <Field label="Valor" value={n.formula} onSave={(v) => p.change({ formula: v.replace(/^=/, '') })} placeholder="2, 1+2i, {1;2;3}" />
          <div className="pg-result">= {shortValue(p.valueOf(`${n.id}:out`), 40)}</div>
        </>
      );
      break;
    case 'formula':
      body = (
        <>
          <Field label="Fórmula" value={n.formula} onSave={(v) => p.change({ formula: v.replace(/^=/, '') })} placeholder="n/2" />
          <label className="pg-row">
            <span>nombre</span>
            <Field label="Nombre del paso" value={n.label ?? ''} mono={false} onSave={(v) => p.change({ label: v.trim() || undefined } as Partial<ProgramNode>)} placeholder="dividir, ¿es par?…" />
          </label>
        </>
      );
      break;
    case 'cases':
      body = <CasesBody n={n} chosen={p.chosen} change={p.change} />;
      break;
    case 'output': {
      const v = p.valueOf(`${n.id}:in`);
      body = (
        <>
          <label className="pg-row">
            <span>nombre</span>
            <Field label="Nombre de la salida" value={n.name} onSave={(v) => v.trim() && p.change({ name: v.trim() })} />
          </label>
          <div className="pg-result" title="Lo que da con los valores de prueba">
            = {shortValue(v, 40)}
          </div>
        </>
      );
      break;
    }
  }
  return (
    <div
      className={`pg-node pg-node-${n.kind}${p.selected ? ' pg-selected' : ''}`}
      style={{ left: p.at.x, top: p.at.y, width: nodeWidth(n) }}
      onPointerDown={(e) => {
        e.stopPropagation();
        p.select();
      }}
    >
      <NodeHead title={KIND_NAME[n.kind]} sub={n.kind === 'input' || n.kind === 'output' ? n.name : 'label' in n ? n.label : undefined} onDrag={p.startDrag} remove={p.remove} duplicate={p.duplicate} />
      <div className="pg-ports" style={{ height: rows ? rows * 22 + 6 : 0 }}>
        {spots.map(({ port, spot }) => (
          <PortDot
            key={`${spot.dir}:${port.id}`}
            node={n.id}
            id={port.id}
            label={port.label}
            spot={spot}
            origin={n}
            wired={p.wired(n.id, port.id)}
            value={spot.dir === 'out' && !headPorts(n) ? shortValue(p.valueOf(`${n.id}:${port.id}`)) : undefined}
            onStart={p.startWire}
          />
        ))}
      </div>
      <div className="pg-body">{body}</div>
      {problems.length > 0 && (
        <ul className="pg-problems">
          {problems.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CasesBody({ n, chosen, change }: { n: CasesNode; chosen?: number; change(patch: Partial<CasesNode>): void }) {
  const setCase = (i: number, part: 'when' | 'then', v: string) => change({ cases: n.cases.map((c, j) => (j === i ? { ...c, [part]: v.replace(/^=/, '') } : c)) });
  return (
    <div className="pg-cases">
      {n.cases.map((c, i) => (
        <div key={i} className={`pg-case${chosen === i ? ' pg-chosen' : ''}`}>
          <span className="pg-case-word">si</span>
          <Field label={`Condición ${i + 1}`} value={c.when} onSave={(v) => setCase(i, 'when', v)} placeholder="ES.PAR(n)" />
          <span className="pg-case-word">→</span>
          <Field label={`Resultado ${i + 1}`} value={c.then} onSave={(v) => setCase(i, 'then', v)} placeholder="n/2" />
          <button type="button" className="pg-tool" aria-label={`Quitar el tramo ${i + 1}`} title="Quitar este tramo" disabled={n.cases.length < 2} onClick={() => change({ cases: n.cases.filter((_, j) => j !== i) })}>
            ×
          </button>
        </div>
      ))}
      <div className={`pg-case${chosen === -1 ? ' pg-chosen' : ''}`}>
        <span className="pg-case-word">si no</span>
        <Field label="Resultado si no" value={n.otherwise} onSave={(v) => change({ otherwise: v.replace(/^=/, '') })} placeholder="3*n+1" />
      </div>
      <button type="button" className="pg-add-case" onClick={() => change({ cases: [...n.cases, { when: '', then: '' }] })}>
        + tramo
      </button>
    </div>
  );
}
