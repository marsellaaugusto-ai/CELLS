import { lazy, Suspense, useMemo, useState } from 'react';
import type { Sheet, Value } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { buildView, heatColor, phaseColor, rangeText } from '../../view3d/build';
import { legendFor, rectsOf, type CondValues } from '../../model/condFormat';
import { LegendBar } from '../format/ConditionalCard';
import { VIEW3D_KINDS, type View3DSpec } from '../../view3d/types';

// The 3D views of a sheet, shown in the right panel. three.js loads the first time one is shown,
// so the app's first load doesn't carry it.
const View3DScene = lazy(() => import('./View3DScene'));

export const views3dOf = (s: Sheet) => s.layout?.views3d ?? [];

export function view3dTitle(spec: View3DSpec, index: number) {
  return spec.title || `${VIEW3D_KINDS.find((k) => k.id === spec.kind)?.label ?? 'Vista 3D'} ${index + 1}`;
}

/** Changes a view from its current state; null removes it. */
export function updateView3d(edit: (e: Edit) => void, sheetId: string, id: string, fn: (spec: View3DSpec) => View3DSpec | null) {
  edit({ type: 'view3d', sheetId, id, update: (cur) => (cur ? fn(cur) : null) });
}

const fmt = new Intl.NumberFormat('es-AR', { maximumSignificantDigits: 4 });
const span = rangeText;
const PHASE = `linear-gradient(to right, ${[-3, -2, -1, 0, 1, 2, 3].map((k) => `rgb(${phaseColor((k * Math.PI) / 3).map((c) => Math.round(c * 255)).join(',')})`).join(', ')})`;
const GRADIENT = `linear-gradient(to right, ${[0, 0.5, 1].map((t) => `rgb(${heatColor(t).map((c) => Math.round(c * 255)).join(',')})`).join(', ')})`;

/** One 3D view, in the right panel. `actions` go in its title bar (e.g. placing it in the sheet). */
export function View3DFrame({ spec, index, values, dark, change, actions, conditional, cond }: { spec: View3DSpec; index: number; values: Record<string, Value>; dark: boolean; change(fn: (s: View3DSpec) => View3DSpec | null): void; actions?: React.ReactNode; conditional?: unknown[]; cond?: CondValues }) {
  const built = useMemo(() => buildView(spec, values), [spec, values]);
  const legend = useMemo(() => (spec.range && conditional?.length ? legendFor(conditional, rectsOf(spec.range)[0] ?? { r0: 0, c0: 0, r1: -1, c1: -1 }, values, cond) : null), [spec.range, conditional, values, cond]);
  // A block painted on the sheet keeps its colors here (only where the color is the cell's value).
  const own = legend && ((spec.kind === 'table' && !spec.compare) || (spec.kind === 'bars' && spec.heat)) ? legend : null;
  const tint = useMemo(() => (own ? (v: number) => own.paint(v).map((x) => x / 255) as [number, number, number] : undefined), [own]);
  const [resetKey, setResetKey] = useState(0);
  const title = view3dTitle(spec, index);
  return (
    <div className="cv-frame place-panel v3-frame" role="figure" aria-label={title}>
      <div className="cv-head">
        <span className="cv-title">{title}</span>
        <span className="cv-head-tools">
          {actions}
          <button type="button" className="pill" aria-pressed={!!spec.equal} title="x, y y z con la misma escala (si no, cada eje llena la caja)" onClick={() => change((s) => ({ ...s, equal: !s.equal }))}>
            Misma escala
          </button>
          <button type="button" className="pill" title="Volver a la vista de partida" onClick={() => setResetKey((k) => k + 1)}>
            Centrar
          </button>
          <button type="button" className="icon-btn" aria-label="Cerrar la vista 3D" title="Cerrar (queda guardada: se vuelve a abrir desde este panel)" onClick={() => change((s) => ({ ...s, closed: true }))}>
            ×
          </button>
        </span>
      </div>
      <div className="v3-body">
        {built.kind === 'error' ? (
          <div className="v3-error" role="status">{built.message}</div>
        ) : (
          <>
            <Suspense fallback={<div className="v3-error">Cargando la vista 3D…</div>}>
              <View3DScene shape={built} equal={!!spec.equal} dark={dark} resetKey={resetKey} tint={tint} />
            </Suspense>
            <div className="v3-legend" aria-label="Escalas">
              {built.kind === 'bars' ? (
                <span>
                  {built.cols} columnas × {built.rows} filas
                </span>
              ) : (
                <>
                  {built.labels[0] && <span>{built.labels[0]}: {span(built.bounds.x)}</span>}
                  {built.labels[1] && <span>{built.labels[1]}: {span(built.bounds.y)}</span>}
                </>
              )}
              {built.labels[2] && <span>{built.labels[2]}: {span(built.bounds.z)}</span>}
              {built.kind === 'points' && built.sizeName && <span>tamaño: {built.sizeName}</span>}
              {built.kind === 'points' && built.x.length < built.total && <span>{built.x.length} de {built.total} puntos (hasta el tiempo elegido)</span>}
              {built.kind === 'grid' && built.phase ? (
                <span className="v3-scale" title="El color es el argumento de f(z): alrededor de un cero da una vuelta, alrededor de un polo, otra al revés">
                  arg −π
                  <i style={{ background: PHASE }} />
                  π
                </span>
              ) : own ? (
                <span className="v3-scale v3-own" title={`Los colores de la hoja: ${own.title}`}>
                  <LegendBar legend={own} />
                </span>
              ) : (built.kind !== 'bars' || built.heat) && (
                <span className="v3-scale">
                  <b className="v3-scale-name">color: {built.kind === 'points' ? built.toneName ?? built.labels[2] ?? 'z' : built.kind === 'bars' ? 'valor' : built.labels[2]}</b>
                  {fmt.format(built.tones[0])}
                  <i style={{ background: GRADIENT }} />
                  {fmt.format(built.tones[1])}
                </span>
              )}
            </div>
            <div className="v3-hint">Arrastrá para girar · Ctrl + rueda: acercar · botón derecho: mover · con el teclado: flechas, + y −</div>
          </>
        )}
      </div>
    </div>
  );
}
