import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type CSSProperties } from 'react';
import { Field } from '../canvas/Field';
import { headPorts, portSpots, nodeWidth } from '../../programs/layout';
import { formulasOf, formulaVars, variableProblem } from '../../programs/ports';
import { shortValue } from '../../programs/sample';

/** How long a value may be when it shows whole on hover. */
const FULL = 2000;
import { programTex, resultTex, symbolsOf, varTex } from '../../programs/tex';
import type { CasesNode, Program, ProgramNode, PValue } from '../../programs/types';
import { MathField } from './MathField';
import { MathTex } from '../MathTex';
import { PortDot, type WireStart } from './PortDot';

export const KIND_NAME: Record<ProgramNode['kind'], string> = {
  input: 'Entrada',
  value: 'Valor',
  formula: 'Fórmula',
  cases: 'Por tramos',
  stop: 'Alto',
  iterate: 'Iterar',
  each: 'Para cada',
  output: 'Salida',
};

export interface NodeViewProps {
  node: ProgramNode;
  /** The program it belongs to: its wires say how variables are written (nₖ). */
  program: Program;
  /** The color of the wires that leave the node (each node that gives values has its own). */
  tint?: string;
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

/** The header every node and frame has: its kind, its name, a handle to drag it, and its buttons. */
export function NodeHead({ title, sub, onDrag, remove, duplicate, rename }: {
  title: string;
  sub?: string;
  onDrag(e: ReactPointerEvent): void;
  remove(): void;
  duplicate(): void;
  /** Given, the name can be changed with a double click. */
  rename?(name: string): void;
}) {
  const [naming, setNaming] = useState(false);
  return (
    <div className="pg-head" onPointerDown={onDrag} title="Arrastrá para mover">
      <span className="pg-kind">{title}</span>
      {rename && naming ? (
        <Field label={`Nombre de ${title}`} value={sub ?? ''} mono={false} autoFocus onSave={(v) => rename(v.trim())} onDone={() => setNaming(false)} className="pg-head-field" />
      ) : rename ? (
        <span className={`pg-sub pg-name${sub ? '' : ' pg-unnamed'}`} title="Doble clic para cambiar el nombre" onDoubleClick={() => setNaming(true)}>
          {sub || 'sin nombre'}
        </span>
      ) : (
        sub && <span className="pg-sub">{sub}</span>
      )}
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

/** What a Valor chip stands for: the variable it is wired to (b), or a frame's start (n₀). */
function chipSymbol(program: Program, n: ProgramNode): string | null {
  const names = new Set<string>();
  for (const w of program.wires) {
    if (w.from.node !== n.id) continue;
    const to = program.nodes.find((m) => m.id === w.to.node);
    if (!to) continue;
    const start = /^in:(.+)$/.exec(w.to.port);
    if (to.kind === 'iterate' && start) names.add(varTex(start[1], '0'));
    else if (to.kind === 'formula' || to.kind === 'cases' || to.kind === 'stop') names.add(varTex(w.to.port));
  }
  return names.size === 1 ? [...names][0] : null;
}

/** Entrada, Valor and Salida: a chip with a symbol, a name and a value, as the Ecuación diagram's data. */
function Chip(p: NodeViewProps) {
  const { node: n } = p;
  const spots = portSpots(n);
  const problems = [...formulaProblems(n), ...p.problems];
  let inside: ReactNode = null;
  if (n.kind === 'input')
    inside = (
      <>
        <Field label="Nombre de la entrada" value={n.name} onSave={(v) => v.trim() && p.change({ name: v.trim() })} className="pg-chip-sym" />
        <span className="pg-chip-word">entrada</span>
        <Field label="Valor de prueba" value={n.sample} onSave={(v) => p.change({ sample: v })} placeholder="7, 1+2i" className="pg-chip-val" />
      </>
    );
  else if (n.kind === 'value') {
    const sym = chipSymbol(p.program, n);
    inside = (
      <>
        {sym && <MathTex tex={sym} display={false} className="pg-chip-tex" />}
        <Field label="Nombre del valor" value={n.label ?? ''} mono={false} placeholder="valor" onSave={(v) => p.change({ label: v.trim() || undefined } as Partial<ProgramNode>)} className="pg-chip-name" />
        <Field label="Valor" value={n.formula} onSave={(v) => p.change({ formula: v.replace(/^=/, '') })} placeholder="2" className="pg-chip-val" />
      </>
    );
  } else if (n.kind === 'output')
    inside = (
      <>
        <Field label="Nombre de la salida" value={n.name} mono={false} onSave={(v) => v.trim() && p.change({ name: v.trim() })} className="pg-chip-name" />
        <span className="pg-result" title={`Lo que da con los valores de prueba: ${shortValue(p.valueOf(`${n.id}:in`), FULL)}`}>
          = {shortValue(p.valueOf(`${n.id}:in`), 28)}
        </span>
      </>
    );
  return (
    <div
      className={`pg-node pg-chip pg-node-${n.kind}${p.selected ? ' pg-selected' : ''}`}
      style={{ left: p.at.x, top: p.at.y, width: nodeWidth(n) }}
      title="Arrastrá desde el borde para mover"
      onPointerDown={(e) => {
        e.stopPropagation();
        p.select();
        p.startDrag(e);
      }}
    >
      {inside}
      <span className="pg-chip-tools">
        <button type="button" className="pg-tool" aria-label={`Duplicar ${KIND_NAME[n.kind]}`} title="Duplicar" onPointerDown={(e) => e.stopPropagation()} onClick={p.duplicate}>
          ⧉
        </button>
        <button type="button" className="pg-tool" aria-label={`Borrar ${KIND_NAME[n.kind]}`} title="Borrar (Supr)" onPointerDown={(e) => e.stopPropagation()} onClick={p.remove}>
          ×
        </button>
      </span>
      {spots.map(({ port, spot }) => (
        <PortDot key={`${spot.dir}:${port.id}`} node={n.id} id={port.id} label="" name={('name' in n && typeof n.name === 'string' && n.name) || KIND_NAME[n.kind]} spot={spot} origin={n} color={spot.dir === 'out' ? p.tint : undefined} wired={p.wired(n.id, port.id)} onStart={p.startWire} />
      ))}
      {problems.length > 0 && <p className="pg-chip-problem">{problems.join(' · ')}</p>}
    </div>
  );
}

/** A node: Entrada, Valor and Salida as chips; Fórmula, Por tramos and Alto as cards with their math. */
export function NodeCard(p: NodeViewProps) {
  const { node: n } = p;
  if (headPorts(n)) return <Chip {...p} />;
  const spots = portSpots(n);
  const rows = Math.max(spots.filter((s) => s.spot.dir === 'in').length, spots.filter((s) => s.spot.dir === 'out').length);
  const problems = [...formulaProblems(n), ...p.problems];
  const sym = symbolsOf(p.program, n);
  const tex = (f: string) => programTex(f, sym);
  let body: ReactNode = null;
  switch (n.kind) {
    case 'formula': {
      const lhs = resultTex(p.program, n);
      const t = tex(n.formula);
      body = (
        <div className="pg-formula">
          <MathField label="Fórmula" value={n.formula} tex={t && lhs ? `${lhs} = ${t}` : t} onSave={(v) => p.change({ formula: v })} placeholder="n/2" />
        </div>
      );
      break;
    }
    case 'stop': {
      const v = p.valueOf(`${n.id}:out`);
      body = (
        <div className="pg-formula pg-formula-stop">
          <MathField label="Condición de alto" value={n.formula} tex={tex(n.formula)} onSave={(f) => p.change({ formula: f })} placeholder="n=1" />
          <span className={`pg-stop-said${v === true ? ' pg-stop-yes' : ''}`}>{v === true ? 'para' : v === false ? 'sigue' : v === undefined ? '' : shortValue(v, 12)}</span>
        </div>
      );
      break;
    }
    case 'cases':
      body = <CasesBody n={n} chosen={p.chosen} change={p.change} tex={tex} lhs={resultTex(p.program, n)} />;
      break;
  }
  const named = n.kind === 'formula' || n.kind === 'cases' || n.kind === 'stop';
  return (
    <div
      className={`pg-node pg-node-${n.kind}${p.selected ? ' pg-selected' : ''}`}
      style={{ left: p.at.x, top: p.at.y, width: nodeWidth(n), ...(p.tint ? { '--pg-c': p.tint } : {}) } as CSSProperties}
      onPointerDown={(e) => {
        e.stopPropagation();
        p.select();
      }}
    >
      <NodeHead
        title={KIND_NAME[n.kind]}
        sub={'label' in n ? n.label : undefined}
        rename={named ? (v) => p.change({ label: v || undefined } as Partial<ProgramNode>) : undefined}
        onDrag={p.startDrag}
        remove={p.remove}
        duplicate={p.duplicate}
      />
      <div className="pg-ports" style={{ height: rows ? rows * 22 + 6 : 0 }}>
        {spots.map(({ port, spot }) => (
          <PortDot
            key={`${spot.dir}:${port.id}`}
            node={n.id}
            id={port.id}
            label={port.label}
            name={('name' in n && typeof n.name === 'string' && n.name) || KIND_NAME[n.kind]}
            spot={spot}
            origin={n}
            color={spot.dir === 'out' ? p.tint : undefined}
            wired={p.wired(n.id, port.id)}
            value={spot.dir === 'out' ? shortValue(p.valueOf(`${n.id}:${port.id}`)) : undefined}
            full={spot.dir === 'out' ? shortValue(p.valueOf(`${n.id}:${port.id}`), FULL) : undefined}
            onStart={p.startWire}
          />
        ))}
      </div>
      <div className="pg-body">{body}</div>
      <Joints />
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

/**
 * The R4 look's joints: a line from each corner of the window (the formula) to the card's corner,
 * stopping where the card's round corner begins. Measured, since the window's size follows its math.
 */
function Joints() {
  const ref = useRef<SVGSVGElement>(null);
  const [lines, setLines] = useState<[number, number, number, number][]>([]);
  useEffect(() => {
    const svg = ref.current, card = svg?.parentElement, win = card?.querySelector<HTMLElement>('.pg-body');
    if (!svg || !card || !win) return;
    const measure = () => {
      const W = card.clientWidth, H = card.clientHeight;
      const l = win.offsetLeft, t = win.offsetTop, r = l + win.offsetWidth, b = t + win.offsetHeight;
      // The card's corners are rounded (20 px): the joint ends on the curve, not at the box's corner.
      const k = 20 * (1 - Math.SQRT1_2) + 1.5;
      const next: [number, number, number, number][] = [[l, t, k, k], [r, t, W - k, k], [l, b, k, H - k], [r, b, W - k, H - k]];
      setLines((old) => (old.length && old.every((o, i) => o.every((v, j) => Math.abs(v - next[i][j]) < 0.5)) ? old : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(card);
    ro.observe(win);
    measure();
    return () => ro.disconnect();
  }, []);
  return (
    <svg ref={ref} className="pg-joints" aria-hidden="true">
      {lines.map(([x1, y1, x2, y2], i) => (
        <line key={i} className="pg-joint" x1={x1} y1={y1} x2={x2} y2={y2} />
      ))}
    </svg>
  );
}

/** Por tramos as math: the result named on the left, a brace, and a row per case with its condition. */
function CasesBody({ n, chosen, change, tex, lhs }: { n: CasesNode; chosen?: number; change(patch: Partial<CasesNode>): void; tex(f: string): string | null; lhs: string | null }) {
  const setCase = (i: number, part: 'when' | 'then', v: string) => change({ cases: n.cases.map((c, j) => (j === i ? { ...c, [part]: v } : c)) });
  return (
    <div className="pg-cases">
      {lhs && <MathTex tex={`${lhs} =`} display={false} className="pg-cases-lhs" />}
      <svg className="pg-brace" viewBox="0 0 12 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M11 1 C5 1 6 6 6 20 V40 C6 47 4 50 1 50 C4 50 6 53 6 60 V80 C6 94 5 99 11 99" />
      </svg>
      <div className="pg-case-rows">
        {n.cases.map((c, i) => (
          <div key={i} className={`pg-case${chosen === i ? ' pg-chosen' : ''}`}>
            <MathField label={`Resultado ${i + 1}`} value={c.then} tex={tex(c.then)} onSave={(v) => setCase(i, 'then', v)} placeholder="n/2" />
            <span className="pg-case-word">si</span>
            <MathField label={`Condición ${i + 1}`} value={c.when} tex={tex(c.when)} onSave={(v) => setCase(i, 'when', v)} placeholder="ES.PAR(n)" />
            <button type="button" className="pg-tool" aria-label={`Quitar el tramo ${i + 1}`} title="Quitar este tramo" disabled={n.cases.length < 2} onClick={() => change({ cases: n.cases.filter((_, j) => j !== i) })}>
              ×
            </button>
          </div>
        ))}
        <div className={`pg-case pg-case-else${chosen === -1 ? ' pg-chosen' : ''}`}>
          <MathField label="Resultado si no" value={n.otherwise} tex={tex(n.otherwise)} onSave={(v) => change({ otherwise: v })} placeholder="3*n+1" />
          <span className="pg-case-word">si no</span>
        </div>
        <button type="button" className="pg-add-case" onClick={() => change({ cases: [...n.cases, { when: '', then: '' }] })}>
          + tramo
        </button>
      </div>
    </div>
  );
}
