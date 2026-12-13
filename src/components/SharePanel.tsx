import type { PanelProps } from './Panels';
import { ConectarPanel } from './Panels';
import { TeachPanel } from './TeachPanel';

/** The Compartir panel: working with others (live editing, sharing) and teaching (exercises, groups) in one place. */
export function SharePanel(p: PanelProps) {
  return <ConectarPanel {...p} teach={<TeachPanel {...p} />} />;
}
