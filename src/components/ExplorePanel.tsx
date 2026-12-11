import type { PanelProps } from './Panels';
import { SlidersCard } from './SlidersCard';
import { GoalSeekCard } from './GoalSeekCard';

/**
 * The Explorar panel: moving the data to see what happens. Sliders that play a value, and goal
 * seek that finds the value a result needs. (The 3D views are made in the Gráficos panel.)
 */
export function ExplorePanel(p: PanelProps) {
  return (
    <>
      <SlidersCard wb={p.wb} sheet={p.sheet} activeKey={p.activeKey} edit={p.edit} sliders={p.sliders} />
      <GoalSeekCard wb={p.wb} sheet={p.sheet} activeKey={p.activeKey} edit={p.edit} />
    </>
  );
}
