import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MODES } from './ui';
import { ModeIcon } from './ModeIcon';

// The first time Cells opens in a browser: three ways to start, and the order of the panels on
// the left (the order of the work). Shown once; Esc, × or a click outside close it and leave the
// sample book that is open.

export type WelcomeChoice = 'empty' | 'file' | 'example' | 'close';

const STEPS: [string, string][] = [
  ['archivo', 'Cargá'],
  ['formulas', 'Calculá'],
  ['ecuacion', 'Revisá'],
  ['explorar', 'Explorá'],
  ['graficos', 'Mostrá'],
  ['compartir', 'Compartí'],
];

export function Welcome({ onChoose, onFile }: { onChoose(c: WelcomeChoice): void; onFile(file: File): void }) {
  // Esc closes it wherever the focus is (the sheet may have taken it on load).
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onChoose('close');
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onChoose]);
  return createPortal(
    <div className="welcome-back" onMouseDown={() => onChoose('close')}>
      <div
        className="welcome"
        role="dialog"
        aria-modal="true"
        aria-label="Bienvenida"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button type="button" className="welcome-close" aria-label="Cerrar" title="Cerrar (Esc)" onClick={() => onChoose('close')}>
          ×
        </button>
        <h2>¿Cómo querés empezar?</h2>
        <div className="welcome-choices">
          <button type="button" className="welcome-choice" autoFocus onClick={() => onChoose('empty')}>
            <b>Hoja vacía</b>
            <span>Escribí datos y fórmulas desde cero.</span>
          </button>
          <label className="welcome-choice">
            <b>Abrir un Excel o CSV</b>
            <span>Se abre como un libro nuevo, con sus fórmulas.</span>
            <input
              type="file"
              accept=".xlsx,.xlsm,.csv,.tsv,text/csv"
              hidden
              aria-label="Abrir un archivo de Excel o CSV"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  onFile(file);
                  onChoose('file');
                }
              }}
            />
          </label>
          <button type="button" className="welcome-choice" onClick={() => onChoose('example')}>
            <b>Ver un ejemplo</b>
            <span>Calor, fluidos, estructuras, matrices, cálculo…</span>
          </button>
        </div>
        <p className="welcome-flow-title">Los paneles de la izquierda siguen el orden del trabajo:</p>
        <ol className="welcome-flow">
          {STEPS.map(([id, verb]) => {
            const m = MODES.find((x) => x.id === id)!;
            return (
              <li key={id}>
                <ModeIcon mode={m.id} color={m.color} />
                <span>
                  <b>{verb}</b> · {m.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>,
    document.body,
  );
}
