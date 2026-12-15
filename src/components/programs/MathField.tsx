import { useLayoutEffect, useRef, useState } from 'react';
import { Field } from '../canvas/Field';
import { MathTex } from '../MathTex';

/**
 * A formula shown as math (nₖ/b, a·nₖ + c), as in the Ecuación diagram; a click turns it into
 * the field where it is written as in the sheet. One that can't be drawn stays a field.
 */
export function MathField({ label, value, tex, onSave, placeholder }: { label: string; value: string; tex: string | null; onSave(v: string): void; placeholder?: string }) {
  const [editing, setEditing] = useState(false);
  const box = useRef<HTMLButtonElement>(null);
  // The whole formula in view, never a scrollbar: the math wraps at its + and = (see polish.css),
  // and what still doesn't fit is written smaller, down to 9 px. KaTeX draws it a moment later,
  // so it is measured again whenever what is inside changes.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '';
      for (let px = parseFloat(getComputedStyle(el).fontSize); el.scrollWidth > el.clientWidth + 1 && px > 9; px -= 0.5) el.style.fontSize = `${px - 0.5}px`;
    };
    fit();
    // The math letters arrive a moment later too, and change the width.
    const fonts = el.ownerDocument.fonts;
    const refit = () => requestAnimationFrame(fit);
    void fonts?.ready.then(refit);
    fonts?.addEventListener?.('loadingdone', refit);
    const mo = new MutationObserver(() => requestAnimationFrame(fit));
    mo.observe(el, { childList: true, subtree: true });
    // Only a new width calls for measuring again (a new height comes from the fit itself).
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      requestAnimationFrame(fit);
    });
    ro.observe(el);
    return () => {
      fonts?.removeEventListener?.('loadingdone', refit);
      mo.disconnect();
      ro.disconnect();
    };
  }, [tex, editing]);
  if (editing || !tex)
    return <Field label={label} value={value} onSave={(v) => onSave(v.replace(/^=/, ''))} placeholder={placeholder} autoFocus={editing} onDone={() => setEditing(false)} />;
  return (
    <button
      ref={box}
      type="button"
      className="pg-math"
      aria-label={`Editar ${label}`}
      title={`${value}  ·  clic para editar`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => setEditing(true)}
    >
      <MathTex tex={`\\displaystyle ${tex}`} display={false} />
    </button>
  );
}
