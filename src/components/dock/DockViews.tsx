import type { Sheet, Value } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { ToSheetButton } from '../images/placeContext';
import { updateView3d, View3DFrame, view3dTitle, views3dOf } from '../view3d/Views3D';
import type { CondValues } from '../../model/condFormat';

// Dock → 3D: the sheet's 3D views, one under the other. Closed ones wait in a row to open again.

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  edit(e: Edit): void;
  dark: boolean;
  /** What the formulas of the sheet's conditional formatting gave, for its colors in 3D. */
  cond?: CondValues;
}

export function DockViews({ sheet, values, edit, dark, cond }: Props) {
  const views = views3dOf(sheet);
  if (!views.length)
    return (
      <p className="dock-empty">
        Esta hoja no tiene vistas 3D. Creá una en el panel Gráficos → «Vista 3D»: superficies z = f(x, y), relieves de un
        bloque de la hoja, nubes de puntos, barras o el relieve de una función compleja.
      </p>
    );
  const closed = views.filter((v) => v.closed);
  return (
    <>
      {closed.length === views.length && (
        <p className="dock-empty">
          Las vistas 3D de esta hoja están cerradas (siguen guardadas). Tocá una para abrirla.
        </p>
      )}
      {closed.length > 0 && (
        <div className="row dock-picks">
          {closed.map((v) => (
            <button key={v.id} type="button" className="pill" title="Cerrada: tocá para abrirla" onClick={() => updateView3d(edit, sheet.id, v.id, (s) => ({ ...s, closed: false }))}>
              Abrir {view3dTitle(v, views.indexOf(v))}
            </button>
          ))}
        </div>
      )}
      {views.map((spec, i) =>
        spec.closed ? null : (
          <div key={spec.id} className="dock-view" data-view={spec.id}>
            <View3DFrame
              spec={spec}
              index={i}
              values={values}
              dark={dark}
              conditional={sheet.layout?.conditional}
              cond={cond}
              change={(fn) => updateView3d(edit, sheet.id, spec.id, fn)}
              actions={<ToSheetButton kind="view3d" id={spec.id} title={view3dTitle(spec, i)} />}
            />
          </div>
        ),
      )}
    </>
  );
}
