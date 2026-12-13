import { useState } from 'react';
import { Field } from '../canvas/Field';
import { MathTex } from '../MathTex';

/**
 * A formula shown as math (nₖ/b, a·nₖ + c), as in the Ecuación diagram; a click turns it into
 * the field where it is written as in the sheet. One that can't be drawn stays a field.
 */
export function MathField({ label, value, tex, onSave, placeholder }: { label: string; value: string; tex: string | null; onSave(v: string): void; placeholder?: string }) {
  const [editing, setEditing] = useState(false);
  if (editing || !tex)
    return <Field label={label} value={value} onSave={(v) => onSave(v.replace(/^=/, ''))} placeholder={placeholder} autoFocus={editing} onDone={() => setEditing(false)} />;
  return (
    <button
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
