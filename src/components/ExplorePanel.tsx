import type { PanelProps } from './Panels';
import { SlidersCard } from './SlidersCard';
import { GoalSeekCard } from './GoalSeekCard';
import { View3DCard } from './view3d/View3DCard';

/**
 * The Explorar panel: moving the data to see what happens. Sliders that play a value, goal seek
 * that finds the value a result needs, 3D views that follow the sheet.
 */
export function ExplorePanel(p: PanelProps) {
  return (
    <>
      <SlidersCard wb={p.wb} sheet={p.sheet} activeKey={p.activeKey} edit={p.edit} sliders={p.sliders} />
      <View3DCard sheet={p.sheet} rect={p.rect} edit={p.edit} />
      <GoalSeekCard wb={p.wb} sheet={p.sheet} activeKey={p.activeKey} edit={p.edit} />
    </>
  );
}
