import { lightCounts, type Lamp, type Light } from '../../review/semaphore';

// The switch for the semáforo view, with its legend: how many cells have each light.

const LEGEND: [Light, string][] = [
  ['error', 'error'],
  ['warn', 'revisar'],
  ['info', 'nota'],
  ['ok', 'fórmula sin observaciones'],
];

export function SemaphoreToggle({ on, set, lights }: { on: boolean; set(on: boolean): void; lights?: ReadonlyMap<string, Lamp> }) {
  const n = lights ? lightCounts(lights) : null;
  return (
    <div className="sem-box">
      <label className="sem-switch">
        <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
        Semáforo en la hoja
      </label>
      {on && n && (
        <div className="sem-legend" aria-live="polite">
          {LEGEND.map(([l, text]) => (
            <span key={l}>
              <i className={`sem-dot sem-${l}`} aria-hidden="true" />
              {n[l]} {text}
            </span>
          ))}
        </div>
      )}
      {on && <small className="sem-hint">Se actualiza mientras editás. Pasá el mouse por una celda para ver el motivo.</small>}
    </div>
  );
}
