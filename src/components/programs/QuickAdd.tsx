import { useState } from 'react';
import type { NodeKind } from '../../programs/types';

const KINDS: [NodeKind, string][] = [
  ['formula', 'Fórmula'],
  ['value', 'Valor'],
  ['cases', 'Por tramos'],
  ['stop', 'Alto'],
  ['input', 'Entrada'],
  ['output', 'Salida'],
  ['iterate', 'Iterar'],
  ['each', 'Para cada'],
];
const WORD: Record<NodeKind, string> = {
  formula: 'fórmula', value: 'valor', cases: 'tramos', stop: 'alto', input: 'entrada', output: 'salida', iterate: 'iterar', each: 'para cada',
};

/**
 * The quick box: where a node is made by writing. A formula (n^2+1, IM.CONJUGADA(n)), a function's
 * name alone (applied to what comes in), a number (a Valor) or a kind of node; Enter makes it.
 */
export function QuickAdd({ at, hint, kinds = true, onSubmit, onClose }: {
  at: { x: number; y: number };
  hint: string;
  /** Offer the kinds of node as buttons (not for a step in a wire, which is always a formula). */
  kinds?: boolean;
  onSubmit(text: string): void;
  onClose(): void;
}) {
  const [text, setText] = useState('');
  return (
    <div className="pg-quick" style={{ left: at.x, top: at.y }} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <input
        className="field pg-quick-input"
        aria-label="Nodo nuevo"
        placeholder="n^2+1, IM.CONJUGADA, 2, alto…"
        value={text}
        autoFocus
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onBlur={onClose}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onSubmit(text);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
          e.stopPropagation();
        }}
      />
      <p className="pg-quick-hint">{hint}</p>
      {kinds && (
        <div className="pg-quick-kinds">
          {KINDS.map(([k, label]) => (
            <button key={k} type="button" className="pg-quick-kind" onPointerDown={(e) => e.preventDefault()} onClick={() => onSubmit(WORD[k])}>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
