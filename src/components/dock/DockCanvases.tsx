import { useState } from 'react';
import { canvasTitle } from '../../canvas/types';
import { canvasesOf, CanvasFrameIn, panelCanvases, saveCanvas, useCanvasContext, type CanvasEnv } from '../canvas/CanvasArea';

// Dock → Lienzos: the sheet's canvases placed in the right panel, one at a time, with their
// layers and data under the drawing. A closed canvas stays in the list to open it again.

export function DockCanvases({ env, focus }: { env: CanvasEnv; focus?: string | null }) {
  const ctx = useCanvasContext(env);
  const specs = panelCanvases(env.sheet);
  const [pick, setPick] = useState<string | null>(null);
  const open = specs.filter((s) => !s.closed);
  const spec = open.find((s) => s.id === (pick ?? focus)) ?? open.find((s) => s.id === focus) ?? open[0];
  const index = (id: string) => canvasesOf(env.sheet).findIndex((c) => c.id === id);
  if (!specs.length)
    return (
      <p className="dock-empty">
        Esta hoja no tiene lienzos aquí. Creá uno con «Nuevo lienzo» en el panel Gráficos; uno que flota sobre la hoja se trae
        con clic derecho → «En el panel derecho».
      </p>
    );
  return (
    <>
      {specs.length > 1 && (
        <div className="row dock-picks" role="tablist" aria-label="Lienzos">
          {specs.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              className="pill"
              aria-selected={s.id === spec?.id}
              title={s.closed ? 'Cerrado: tocá para abrirlo' : undefined}
              onClick={() => {
                if (s.closed) saveCanvas(env, env.sheet, { ...s, closed: false });
                setPick(s.id);
              }}
            >
              {canvasTitle(s, index(s.id))}
              {s.closed ? ' (cerrado)' : ''}
            </button>
          ))}
        </div>
      )}
      {spec ? (
        <CanvasFrameIn key={spec.id} env={env} ctx={ctx} spec={spec} place="panel" sideAlways />
      ) : (
        <div className="row">
          {specs.map((s) => (
            <button key={s.id} type="button" className="pill" onClick={() => saveCanvas(env, env.sheet, { ...s, closed: false })}>
              Abrir {canvasTitle(s, index(s.id))}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
