import { useSyncExternalStore } from 'react';
import { setTexStyle, subscribeTexStyle, texStyle } from '../equations/texStyle';
import type { TexStyle } from '../notation/tex';

/** The notation the diagram uses: the one chosen in this browser. */
export const useTexStyle = (): TexStyle => useSyncExternalStore(subscribeTexStyle, texStyle);

const OPTIONS: { id: TexStyle; label: string; hint: string }[] = [
  { id: 'libro', label: 'Como en el libro', hint: 'Las funciones como en un libro de texto: √x, fracciones, K⁻¹, casos' },
  { id: 'planilla', label: 'Como en la planilla', hint: 'Las funciones como en la celda: RAIZ(x), a / b, MINVERSA(K), SI(…; …; …)' },
];

/** «Como en el libro / Como en la planilla», in the strip of the diagram. */
export function NotationSwitch() {
  const style = useTexStyle();
  return (
    <span className="level-seg" role="group" aria-label="Notación del esquema">
      {OPTIONS.map((o) => (
        <button key={o.id} type="button" className="pill" aria-pressed={style === o.id} title={o.hint} onMouseDown={(e) => e.preventDefault()} onClick={() => setTexStyle(o.id)}>
          {o.label}
        </button>
      ))}
    </span>
  );
}
