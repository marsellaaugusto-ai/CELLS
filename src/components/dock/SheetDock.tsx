import type { ReactNode } from 'react';
import type { Value } from '../../model/types';
import type { CanvasEnv } from '../canvas/CanvasArea';
import { DockCanvases } from './DockCanvases';
import { DockCharts } from './DockCharts';
import { DockViews } from './DockViews';
import { RightDock } from './RightDock';
import type { DockState } from './dockState';

// The right dock for the sheet on screen: its charts, canvases and 3D views, and the book's programs.

interface Props {
  env: CanvasEnv;
  values: Record<string, Value>;
  dark: boolean;
  state: DockState;
  setState(s: DockState): void;
  /** Opens a chart in the Gráficos panel, to change it. */
  editChart(id: string): void;
  /** The book's programs: how many, and the list to open one (the editor goes beside the sheet). */
  programCount: number;
  programs(): ReactNode;
}

export function SheetDock({ env, values, dark, state, setState, editChart, programCount, programs }: Props) {
  const { sheet, edit } = env;
  const charts = sheet.layout?.charts ?? [];
  return (
    <RightDock sheet={sheet} state={state} setState={setState} programs={programCount}>
      {{
        graficos: () => (
          <DockCharts
            sheet={sheet}
            values={values}
            focus={state.focus}
            edit={editChart}
            remove={(id) => edit({ type: 'layout', sheetId: sheet.id, patch: { charts: charts.filter((c) => c.id !== id) } })}
          />
        ),
        lienzos: () => <DockCanvases key={sheet.id} env={env} focus={state.focus} />,
        vistas3d: () => <DockViews sheet={sheet} values={values} edit={edit} dark={dark} />,
        programas: () => <div className="dock-programs">{programs()}</div>,
      }}
    </RightDock>
  );
}
