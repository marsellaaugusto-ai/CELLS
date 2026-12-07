import type { PanelProps } from './Panels';
import { ExerciseCard } from './ExerciseCard';
import { GroupsCard } from './GroupsCard';

/** The Enseñar panel: cells protected in groups, and exercises for students. */
export function TeachPanel(p: PanelProps) {
  return (
    <>
      <ExerciseCard sheet={p.sheet} rect={p.rect} edit={p.edit} result={p.exerciseResult} check={p.checkExercise} />
      <GroupsCard sheet={p.sheet} rect={p.rect} edit={p.edit} openGroup={p.openGroup} setOpenGroup={p.setOpenGroup} selectRect={p.selectRect} />
    </>
  );
}
