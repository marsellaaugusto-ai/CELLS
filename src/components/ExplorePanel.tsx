import type { PanelProps } from './Panels';
import { SlidersCard } from './SlidersCard';
import { GoalSeekCard } from './GoalSeekCard';
import { DataTableCard } from './DataTableCard';

/**
 * The Explorar panel: moving the data to see what happens. Sliders that play a value, goal seek
 * that finds the value a result needs, and sensitivity tables. (The 3D views are made in the Gráficos panel.)
 */
export function ExplorePanel(p: PanelProps) {
  return (
    <>
      <SlidersCard wb={p.wb} sheet={p.sheet} activeKey={p.activeKey} edit={p.edit} sliders={p.sliders} />
      <GoalSeekCard wb={p.wb} sheet={p.sheet} activeKey={p.activeKey} edit={p.edit} />
      <DataTableCard wb={p.wb} sheet={p.sheet} rect={p.rect} edit={p.edit} />
    </>
  );
}
