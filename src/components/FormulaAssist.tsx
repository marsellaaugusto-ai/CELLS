import { useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { accept, argParts, callAt, suggestions, wordAt } from './formulaAssist';

// The help under a formula being typed: the functions that start with what is typed (↑ ↓ to
// choose, Tab or Enter to write it, Esc to close), or, inside a call, its arguments with the
// current one in bold. Used by the cell editor and the formula bar.

export interface FormulaAssist {
  /** Call first in the input's onKeyDown: true when the key was for the list. */
  onKeyDown(e: KeyboardEvent<HTMLInputElement>): boolean;
  /** For the input's onSelect: the caret moved. */
  onSelect(): void;
  /** The popup, to render next to the input (it places itself under it). */
  popup: ReactNode;
}

export function useFormulaAssist(input: RefObject<HTMLInputElement | null>, text: string, setText: (t: string) => void): FormulaAssist {
  const [caret, setCaret] = useState(text.length);
  const [pick, setPick] = useState(0);
  // Closed with Esc, until the text changes.
  const [closedAt, setClosedAt] = useState<string | null>(null);
  const open = closedAt !== text && !!input.current && input.current.ownerDocument.activeElement === input.current;
  const at = Math.min(caret, text.length);
  const word = open ? wordAt(text, at) : null;
  const list = word ? suggestions(word.word) : [];
  const call = open && !list.length ? callAt(text, at) : null;
  const chosen = Math.min(pick, Math.max(0, list.length - 1));

  const take = (name: string) => {
    const next = accept(text, at, name);
    setText(next.text);
    setPick(0);
    setCaret(next.caret);
    requestAnimationFrame(() => {
      const el = input.current;
      if (el && el.value === next.text) el.setSelectionRange(next.caret, next.caret);
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && (list.length || call)) {
      setClosedAt(text);
      e.preventDefault();
      e.stopPropagation();
      return true;
    }
    if (!list.length) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      setPick((chosen + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length);
    } else if (e.key === 'Tab' || e.key === 'Enter') {
      take(list[chosen].name);
    } else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  };

  const box = input.current?.getBoundingClientRect();
  let popup: ReactNode = null;
  if (box && (list.length || call)) {
    // Under the input, or above it when the page ends.
    // The input's own document: it may be in a panel's window apart.
    const doc = input.current?.ownerDocument ?? document;
    const win = doc.defaultView ?? window;
    const below = box.bottom + 220 < win.innerHeight;
    const style = { left: Math.max(4, Math.min(box.left, win.innerWidth - 360)), ...(below ? { top: box.bottom + 4 } : { bottom: win.innerHeight - box.top + 4 }) };
    popup = createPortal(
      list.length ? (
        <div className="fx-assist" style={style} role="listbox" aria-label="Funciones">
          {list.map((f, i) => (
            <div
              key={f.name}
              role="option"
              aria-selected={i === chosen}
              className={`fx-item${i === chosen ? ' on' : ''}`}
              // The input keeps the focus (its blur would save the cell).
              onMouseDown={(e) => {
                e.preventDefault();
                take(f.name);
              }}
              onMouseEnter={() => setPick(i)}
            >
              <span className="fx-name">{f.name}</span>
              {f.args !== undefined && <span className="fx-args">({f.args})</span>}
              {i === chosen && f.help && <div className="fx-help">{f.help}</div>}
            </div>
          ))}
          <div className="fx-keys">↑ ↓ elegir · Tab o Enter escribir · Esc cerrar</div>
        </div>
      ) : (
        <div className="fx-assist fx-sig" style={style} role="tooltip">
          <span className="fx-name">{call!.info.name}</span>(
          {call!.info.args === undefined
            ? '…'
            : argParts(call!.info.args, call!.arg).map((p, i, all) => (
                <span key={i}>
                  <span className={p.on ? 'fx-arg on' : 'fx-arg'}>{p.text}</span>
                  {i < all.length - 1 && '; '}
                </span>
              ))}
          )
          {call!.info.help && <div className="fx-help">{call!.info.help}</div>}
        </div>
      ),
      doc.body,
    );
  }
  return { onKeyDown, onSelect: () => setCaret(input.current?.selectionStart ?? text.length), popup };
}
