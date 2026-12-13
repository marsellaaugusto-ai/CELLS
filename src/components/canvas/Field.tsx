import { useState } from 'react';
import { afterRelease } from '../afterRelease';

/** A text field that saves when it loses focus or on Enter, so typing doesn't recalc at each key. */
export function Field({ value, onSave, label, placeholder, mono = true, autoFocus, onDone, className }: {
  value: string;
  onSave(v: string): void;
  label: string;
  placeholder?: string;
  mono?: boolean;
  autoFocus?: boolean;
  /** Called when the field loses focus (after saving). */
  onDone?(): void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className={`field${mono ? ' mono' : ''}${className ? ` ${className}` : ''}`}
      aria-label={label}
      autoFocus={autoFocus}
      placeholder={placeholder}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        // Saved when the press that took the focus is released, so the button pressed still gets its click.
        if (draft !== null && draft !== value) afterRelease(() => onSave(draft));
        setDraft(null);
        onDone?.();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(null);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}
