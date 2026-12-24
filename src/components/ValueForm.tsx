import { useRef, useState } from 'react';
import { useRestoreFocus } from './useRestoreFocus';
import { rangeProblem, readNumber, type ParamRange } from '../equations/paramRanges';
import { css } from '../uiScale';

// A small form over a number of the diagram: type a value (on a tablet it opens the number
// keyboard), or change the range it moves in when dragged.

export type ValueFormKind = 'valor' | 'rango';

interface Props {
  kind: ValueFormKind;
  /** The number's name, as text. */
  name: string;
  /** Where it opens, in screen pixels (as the mouse gives them). */
  x: number;
  y: number;
  value: number;
  range: ParamRange;
  /** A range typed before (then «Rango automático» shows). */
  custom: boolean;
  onValue(x: number): void;
  onRange(r: ParamRange | null): void;
  onClose(): void;
}

const fmt = (v: number) => v.toLocaleString('es-AR', { maximumFractionDigits: 10, useGrouping: false });

export function ValueForm({ kind, name, x, y, value, range, custom, onValue, onRange, onClose }: Props) {
  const box = useRef<HTMLFormElement>(null);
  useRestoreFocus(box);
  const [v, setV] = useState(fmt(value));
  const [min, setMin] = useState(fmt(range.min));
  const [max, setMax] = useState(fmt(range.max));
  const [step, setStep] = useState(fmt(range.step));
  const [problem, setProblem] = useState<string | null>(null);
  const submit = () => {
    if (kind === 'valor') {
      const n = readNumber(v);
      if (n === null) return setProblem('Escribí un número.');
      onValue(n);
    } else {
      const r = { min: readNumber(min), max: readNumber(max), step: readNumber(step) };
      const p = rangeProblem(r.min, r.max, r.step);
      if (p) return setProblem(p);
      onRange({ min: r.min!, max: r.max!, step: r.step! });
    }
    onClose();
  };
  const field = (label: string, val: string, set: (s: string) => void, first = false) => (
    <label>
      {label}
      <input
        value={val}
        inputMode="decimal"
        autoFocus={first}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          set(e.target.value);
          setProblem(null);
        }}
      />
    </label>
  );
  return (
    <form
      ref={box}
      className="eq-value-form"
      role="dialog"
      aria-label={kind === 'valor' ? `Escribir un valor para ${name}` : `Rango de ${name}`}
      style={{ left: css(Math.max(8, Math.min(x, window.innerWidth - 320))), top: css(Math.max(8, Math.min(y, window.innerHeight - 230))) }}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="eq-value-title">{kind === 'valor' ? `${name}: probar otro valor` : `${name}: de dónde a dónde se mueve`}</div>
      {kind === 'valor' ? field('Valor', v, setV, true) : (
        <div className="eq-value-row">
          {field('Mínimo', min, setMin, true)}
          {field('Máximo', max, setMax)}
          {field('Paso', step, setStep)}
        </div>
      )}
      {problem && <p className="eq-value-problem" role="alert">{problem}</p>}
      <p className="hint">{kind === 'valor' ? 'Solo cambia en el esquema: la celda queda como está.' : 'Se guarda en este navegador para esta celda.'}</p>
      <div className="eq-value-buttons">
        <button type="submit" className="pill primary">{kind === 'valor' ? 'Probar' : 'Guardar rango'}</button>
        {kind === 'rango' && custom && (
          <button type="button" className="pill" onClick={() => { onRange(null); onClose(); }}>Rango automático</button>
        )}
        <button type="button" className="pill" onClick={onClose}>Cancelar</button>
      </div>
    </form>
  );
}
