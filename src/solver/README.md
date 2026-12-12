# solver/

Explorar → Solver: the best value of a result changing several cells, under conditions.

- `simplex.ts` — linear programs: two-phase simplex (Bland's rule) and branch and bound for whole numbers.
- `problem.ts` — the problem apart from the sheet: start values, `evaluate(x)` → objective and each condition as left − right.
- `solve.ts` — the solver as a generator (yields after each recalculation): it checks whether the model is linear (slopes from a step in each cell, then a test at another point); linear models go to the simplex, the others to Nelder–Mead with a growing penalty, then a ±1 search for whole numbers.
- `model.ts` — the setup saved in the book (`wb.solver`) and how it becomes a `Problem` (ranges, conditions cell by cell, int/bin).
- `report.ts` — the messages and the margin of each condition.
- `chunks.ts` — runs a generator in short slices so the page keeps answering.

The card is `components/solver/SolverCard.tsx`; the example is `examples/optimize.ts`.
