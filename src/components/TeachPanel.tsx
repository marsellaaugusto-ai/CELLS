import type { PanelProps } from './Panels';
import { ExerciseCard } from './ExerciseCard';
import { GroupsCard } from './GroupsCard';

/** For teaching, inside the Compartir panel: exercises for students, and cells protected in groups. */
export function TeachPanel(p: PanelProps) {
  return (
    <>
      <ExerciseCard sheet={p.sheet} rect={p.rect} edit={p.edit} result={p.exerciseResult} check={p.checkExercise} />
      <GroupsCard sheet={p.sheet} rect={p.rect} edit={p.edit} openGroup={p.openGroup} setOpenGroup={p.setOpenGroup} selectRect={p.selectRect} />
    </>
  );
}
