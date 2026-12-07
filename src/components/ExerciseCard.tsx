import { useState } from 'react';
import { rectKeys, rectLabel, type Rect } from '../model/address';
import { DEFAULT_TOL, hashPin, type CheckResult, type Exercise } from '../model/exercise';
import type { Sheet } from '../model/types';
import type { Edit } from '../state/workbook';
import { notify } from './Notices';
import { Card } from './ui';

// Guía → Ejercicio para alumnos. The teacher marks answer cells (with a tolerance and a hint) on
// a solved sheet and switches to student mode; the student fills the yellow cells and checks them.

export function ExerciseCard({ sheet, rect, edit, result, check }: {
  sheet: Sheet;
  rect: Rect;
  edit(e: Edit): void;
  /** The last check (student mode), if any. */
  result: CheckResult | null;
  check(): void;
}) {
  const ex = sheet.exercise;
  const [pin, setPin] = useState('');
  const set = (next: Exercise | null) => edit({ type: 'exercise', sheetId: sheet.id, exercise: next });
  const answers = ex?.answers ?? {};
  const keys = Object.keys(answers).sort((a, b) => {
    const p = /^([A-Z]+)(\d+)$/.exec(a)!, q = /^([A-Z]+)(\d+)$/.exec(b)!;
    return +p[2] - +q[2] || p[1].localeCompare(q[1]);
  });

  if (ex?.on) {
    const wrong = result ? keys.filter((k) => result.cells[k] === 'wrong') : [];
    return (
      <Card title="Ejercicio">
        <p>Completá las celdas amarillas ({keys.length}) con un valor o una fórmula. El resto de la hoja no se puede cambiar.</p>
        <button type="button" className="btn-primary" onClick={check}>
          Comprobar
        </button>
        {result && (
          <>
            <p className="ex-score" role="status">
              {result.right} de {result.total} {result.right === result.total ? '· ¡Todo bien!' : ''}
            </p>
            {wrong.length > 0 && (
              <div className="ex-list">
                {wrong.map((k) => (
                  <p key={k}>
                    <b>{k}</b>: todavía no.{answers[k].hint ? ` Pista: ${answers[k].hint}` : ''}
                  </p>
                ))}
              </div>
            )}
          </>
        )}
        <details>
          <summary>Docente</summary>
          <p>Volver a modo docente muestra la solución en las celdas de respuesta.</p>
          <div className="row">
            {ex.pin && <input className="field" type="password" placeholder="PIN" aria-label="PIN del docente" value={pin} onChange={(e) => setPin(e.target.value)} />}
            <button
              type="button"
              className="pill"
              onClick={async () => {
                if (ex.pin && (await hashPin(pin)) !== ex.pin) return notify('El PIN no es ese.');
                setPin('');
                edit({ type: 'exerciseMode', sheetId: sheet.id, on: false });
              }}
            >
              Volver a modo docente
            </button>
          </div>
        </details>
      </Card>
    );
  }

  // Up to 200 cells at a time (a whole column selected by mistake isn't marked).
  const area = (rect.r1 - rect.r0 + 1) * (rect.c1 - rect.c0 + 1);
  const selected = area <= 200 ? [...rectKeys(rect)] : [];
  const allMarked = selected.length > 0 && selected.every((k) => answers[k]);
  return (
    <Card title="Ejercicio para alumnos">
      <p>
        Resolvé la hoja vos y marcá las celdas que tienen que completar los alumnos. En modo alumno esas celdas quedan vacías y amarillas,
        el resto de la hoja queda protegido, y «Comprobar» dice cuáles están bien (con la tolerancia de cada una), sin mostrar la solución.
      </p>
      <button
        type="button"
        className="pill"
        disabled={!selected.length}
        onClick={() => {
          const next = { ...answers };
          for (const k of selected) {
            if (allMarked) delete next[k];
            else next[k] ??= { solution: sheet.cells[k]?.raw ?? '', tol: DEFAULT_TOL };
          }
          set(Object.keys(next).length ? { on: false, ...ex, answers: next } : null);
        }}
      >
        {allMarked ? `Quitar ${rectLabel(rect)} de las respuestas` : `Marcar ${rectLabel(rect)} como respuesta`}
      </button>
      {keys.length > 0 && (
        <>
          <div className="ex-list" aria-label="Respuestas">
            <div className="ex-row muted">
              <span>Celda</span>
              <span>Pista (si está mal)</span>
              <span>Tolerancia</span>
              <span />
            </div>
            {keys.map((k) => (
              <div key={k} className="ex-row">
                <b>{k}</b>
                <input
                  className="field"
                  aria-label={`Pista para ${k}`}
                  defaultValue={answers[k].hint ?? ''}
                  onBlur={(e) => e.target.value !== (answers[k].hint ?? '') && set({ ...ex!, answers: { ...answers, [k]: { ...answers[k], hint: e.target.value || undefined } } })}
                />
                <select
                  className="field"
                  aria-label={`Tolerancia de ${k}`}
                  value={answers[k].tol}
                  onChange={(e) => set({ ...ex!, answers: { ...answers, [k]: { ...answers[k], tol: Number(e.target.value) } } })}
                >
                  {[0, 0.001, 0.01, 0.02, 0.05, 0.1].map((t) => (
                    <option key={t} value={t}>
                      {t ? `${t * 100} %` : 'exacta'}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Quitar ${k}`}
                  onClick={() => {
                    const next = { ...answers };
                    delete next[k];
                    set(Object.keys(next).length ? { ...ex!, answers: next } : null);
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <label className="ex-check">
            <input type="checkbox" checked={!!ex?.instant} onChange={(e) => set({ ...ex!, instant: e.target.checked })} />
            Corregir mientras escriben (sin apretar Comprobar)
          </label>
          <div className="row">
            <input className="field" type="password" placeholder="PIN para salir (opcional)" aria-label="PIN para salir del modo alumno" value={pin} onChange={(e) => setPin(e.target.value)} />
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={async () => {
              const empty = keys.filter((k) => !(sheet.cells[k]?.raw ?? '').trim());
              if (empty.length) return notify(`Primero resolvé ${empty.join(', ')}: la solución es lo que tenga cada celda al pasar a modo alumno.`);
              if (pin.trim()) set({ ...ex!, pin: await hashPin(pin) });
              else if (ex?.pin) set({ ...ex, pin: undefined });
              setPin('');
              edit({ type: 'exerciseMode', sheetId: sheet.id, on: true });
            }}
          >
            Pasar a modo alumno
          </button>
          <p className="muted">
            El PIN evita que se salga del modo alumno sin querer; no es una protección para exámenes: la solución viaja dentro del archivo.
          </p>
        </>
      )}
    </Card>
  );
}
