import { useState } from 'react';
import { colName, rectLabel, toKey, type Rect } from '../../model/address';
import type { Sheet } from '../../model/types';
import { newId } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { Card, Toggle } from '../ui';
import { Field } from '../canvas/Field';
import { starterView, VIEW3D_KINDS, type ScatterColumns, type View3DKind, type View3DSpec } from '../../view3d/types';
import { updateView3d, view3dTitle, views3dOf } from './Views3D';

// Gráficos → Vista 3D: a new view (from the selection when it is a block), the sheet's views,
// and the one chosen, field by field.

const SCATTER_FIELDS: [keyof ScatterColumns, string][] = [
  ['x', 'x'],
  ['y', 'y'],
  ['z', 'z'],
  ['color', 'Color'],
  ['size', 'Tamaño'],
  ['time', 'Tiempo'],
];

/** The selection's columns as x, y, z, color, size and time (skipping a first row of titles). */
function columnsOf(sheet: Sheet, rect: Rect): ScatterColumns {
  const titled = [...Array(rect.c1 - rect.c0 + 1).keys()].some((i) => {
    const raw = sheet.cells[toKey(rect.r0, rect.c0 + i)]?.raw ?? '';
    return raw !== '' && !raw.startsWith('=') && Number.isNaN(Number(raw.replace(',', '.')));
  });
  const r0 = rect.r0 + (titled ? 1 : 0);
  const out: ScatterColumns = {};
  SCATTER_FIELDS.forEach(([k], i) => {
    if (rect.c0 + i <= rect.c1) out[k] = `${colName(rect.c0 + i)}${r0 + 1}:${colName(rect.c0 + i)}${rect.r1 + 1}`;
  });
  return out;
}

export function View3DCard({ sheet, rect, edit }: { sheet: Sheet; rect: Rect; edit(e: Edit): void }) {
  const views = views3dOf(sheet);
  const [chosen, setChosen] = useState<string | null>(null);
  const current = views.find((v) => v.id === chosen) ?? views[views.length - 1];
  const block = rect.r1 > rect.r0 || rect.c1 > rect.c0;
  const change = (id: string, fn: (s: View3DSpec) => View3DSpec | null) => updateView3d(edit, sheet.id, id, fn);

  const create = (kind: View3DKind) => {
    const id = newId();
    let spec = starterView(kind, id, block ? rectLabel(rect) : '');
    if (kind === 'scatter' && block) spec = { ...spec, cols: columnsOf(sheet, rect) };
    edit({ type: 'view3d', sheetId: sheet.id, id, update: () => spec });
    setChosen(id);
  };

  return (
    <Card title="Vista 3D">
      <p>
        Superficies, relieves, nubes de puntos y barras en 3D, que siguen a la hoja: si un deslizador mueve un dato, la vista se mueve con él.
        {block ? ` Con ${rectLabel(rect)} seleccionado, el relieve, las barras y la nube lo usan.` : ' Seleccioná un bloque antes para el relieve, las barras o la nube.'}
      </p>
      <div className="v3-kinds">
        {VIEW3D_KINDS.map((k) => (
          <button key={k.id} type="button" className="pill" title={k.hint} onClick={() => create(k.id)}>
            + {k.label}
          </button>
        ))}
      </div>
      {views.length > 0 && (
        <div className="list" aria-label="Vistas 3D de la hoja">
          {views.map((v, i) => (
            <div key={v.id} className="list-item" aria-current={v.id === current?.id}>
              <button type="button" className="name" onClick={() => setChosen(v.id)}>
                {view3dTitle(v, i)}
              </button>
              <button type="button" className="pill" onClick={() => change(v.id, (s) => ({ ...s, closed: !s.closed }))}>
                {v.closed ? 'Abrir' : 'Cerrar'}
              </button>
              <button type="button" className="icon-btn" aria-label={`Borrar ${view3dTitle(v, i)}`} onClick={() => change(v.id, () => null)}>
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      {current && <ViewEditor key={current.id} spec={current} index={views.indexOf(current)} change={(fn) => change(current.id, fn)} />}
    </Card>
  );
}

function ViewEditor({ spec, index, change }: { spec: View3DSpec; index: number; change(fn: (s: View3DSpec) => View3DSpec | null): void }) {
  const set = (patch: Partial<View3DSpec>) => change((s) => ({ ...s, ...patch }));
  const row = (label: string, key: keyof View3DSpec, placeholder?: string) => (
    <label className="v3-field">
      <span>{label}</span>
      <Field label={`${label} · ${view3dTitle(spec, index)}`} value={String(spec[key] ?? '')} placeholder={placeholder} onSave={(v) => set({ [key]: key === 'n' ? Number(v) || undefined : v || undefined })} />
    </label>
  );
  const param = spec.kind === 'parametric';
  return (
    <div className="v3-editor">
      <b>{view3dTitle(spec, index)}</b>
      {row('Título', 'title', view3dTitle({ ...spec, title: undefined }, index))}
      {(spec.kind === 'surface' || param) && (
        <>
          {row(param ? 'x(u, v)' : 'z(x, y)', 'expr', param ? '(2+cos(v))*cos(u)' : 'sen(x)*cos(y)')}
          {param && row('y(u, v)', 'exprY')}
          {param && row('z(u, v)', 'exprZ')}
          <div className="v3-pair">
            {row(param ? 'u desde' : 'x desde', 'x0', '-pi')}
            {row('hasta', 'x1', 'pi')}
          </div>
          <div className="v3-pair">
            {row(param ? 'v desde' : 'y desde', 'y0', '-pi')}
            {row('hasta', 'y1', 'pi')}
          </div>
          {row('Puntos por lado', 'n', '40')}
          <p className="muted">Puede leer celdas: A1*sen(x). Con un deslizador en A1, la superficie se mueve.</p>
        </>
      )}
      {spec.kind === 'complex' && (
        <>
          {row('f(z)', 'expr', '(z^2 - 1)/(z^2 + 1)')}
          <div className="v3-pair">
            {row('Re z desde', 'x0', '-2')}
            {row('hasta', 'x1', '2')}
          </div>
          <div className="v3-pair">
            {row('Im z desde', 'y0', '-2')}
            {row('hasta', 'y1', '2')}
          </div>
          {row('Puntos por lado', 'n', '80')}
          <Toggle on={!!spec.modulus} onChange={(modulus) => set({ modulus: modulus || undefined })}>
            Altura |f(z)| (si no, ln|f(z)|: los ceros se ven como pozos)
          </Toggle>
          <p className="muted">z es la variable; i, la unidad imaginaria. Funciones: exp, ln, sen, cos, zeta, gamma… y celdas: z^A1.</p>
        </>
      )}
      {(spec.kind === 'table' || spec.kind === 'bars') && (
        <>
          {row('Bloque', 'range', 'D11:W24')}
          {spec.kind === 'table' && row('Comparar con', 'compare', 'otro bloque del mismo tamaño')}
          {spec.kind === 'table' && spec.compare && (
            <Toggle on={spec.compareMode === 'diff'} onChange={(diff) => set({ compareMode: diff ? 'diff' : undefined })}>
              Ver la diferencia (bloque − comparado); si no, las dos superficies (la comparada en azul, transparente)
            </Toggle>
          )}
          {spec.kind === 'bars' && (
            <Toggle on={spec.heat !== false} onChange={(heat) => set({ heat })}>
              Mapa de calor (color por altura)
            </Toggle>
          )}
          <p className="muted">Si la primera fila y la primera columna tienen números y la esquina está vacía, son los x y los y.</p>
        </>
      )}
      {spec.kind === 'scatter' && (
        <>
          {SCATTER_FIELDS.map(([k, label]) => (
            <label key={k} className="v3-field">
              <span>{label}</span>
              <Field label={`Columna ${label} · ${view3dTitle(spec, index)}`} value={spec.cols?.[k] ?? ''} placeholder={k === 'x' ? 'A2:A50' : 'opcional'} onSave={(v) => change((s) => ({ ...s, cols: { ...s.cols, [k]: v || undefined } }))} />
            </label>
          ))}
          {row('Celda del tiempo', 'timeCell', 'H1')}
          <p className="muted">Con una columna de tiempo y una celda del tiempo, se ven los puntos hasta ese tiempo: convertí esa celda en deslizador y reproducilo.</p>
        </>
      )}
    </div>
  );
}
