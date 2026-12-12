import type { PanelProps } from './Panels';
import { SlidersCard } from './SlidersCard';
import { GoalSeekCard } from './GoalSeekCard';
import { DataTableCard } from './DataTableCard';
import { SolverCard } from './solver/SolverCard';
import { useWhatIf } from './whatif/useWhatIf';
import { WhatIfSetupCard } from './whatif/WhatIfSetupCard';
import { ScenariosCard } from './whatif/ScenariosCard';
import { TornadoCard } from './whatif/TornadoCard';
import { MonteCarloCard } from './whatif/MonteCarloCard';

/**
 * The Explorar panel: moving the data to see what happens. Sliders that play a value, goal seek
 * that finds the value a result needs, the solver that finds the best values under conditions,
 * sensitivity tables, and the what-if cards (escenarios,
 * tornado, Monte Carlo) that share one setup. (The 3D views are made in the Gráficos panel.)
 */
export function ExplorePanel(p: PanelProps) {
  const api = useWhatIf(p.wb, p.sheet, p.values, p.edit);
  return (
    <>
      <SlidersCard wb={p.wb} sheet={p.sheet} activeKey={p.activeKey} edit={p.edit} sliders={p.sliders} />
      <GoalSeekCard wb={p.wb} sheet={p.sheet} activeKey={p.activeKey} edit={p.edit} />
      <SolverCard wb={p.wb} sheet={p.sheet} rect={p.rect} activeKey={p.activeKey} values={p.values} edit={p.edit} />
      <DataTableCard wb={p.wb} sheet={p.sheet} rect={p.rect} edit={p.edit} />
      <WhatIfSetupCard api={api} sheet={p.sheet} rect={p.rect} goTo={p.goTo} />
      <ScenariosCard api={api} wb={p.wb} sheet={p.sheet} edit={p.edit} />
      <TornadoCard api={api} wb={p.wb} sheet={p.sheet} />
      <MonteCarloCard api={api} wb={p.wb} sheet={p.sheet} values={p.values} />
    </>
  );
}
