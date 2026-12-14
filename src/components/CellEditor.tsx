// The editor inside a cell. While a formula waits for an operand (after =, an operator, ( or ;),
// clicking, dragging or pressing the arrows writes the address of the cells pointed at, as in
// Excel; pointing again replaces that address until something else is typed. An opening
// parenthesis brings its closing one, and the address pointed goes inside them.
import { cycleRef } from '../model/cycleRef';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { rectOf, type Pos } from '../model/address';
import { afterRelease } from './afterRelease';
import { useFormulaAssist } from './FormulaAssist';
import { refText } from './formulaRefs';

/** Where the selection goes after saving; 'all': Ctrl+Enter writes it in every selected cell. */
export type Move = 'down' | 'up' | 'right' | 'left' | 'none' | 'all';

/** What the cell editor lets the grid do while a formula is being typed. */
export interface EditorApi {
  /** True when a click on a cell would write its address. */
  pointing(): boolean;
  /** Writes the address of the block from `anchor` to `focus` (replacing the one pointed just before). */
  point(anchor: Pos, focus: Pos): void;
  /** Where the address being pointed starts, so a drag keeps its first corner. */
  pointAnchor(): Pos | null;
  commit(move: Move): void;
}

interface Props {
  initial: string;
  options: string[] | null;
  /** The cell being edited, and the sheet's size (for the arrows). */
  at: Pos;
  size: { rows: number; cols: number };
  commitEdit(text: string, move: Move): void;
  cancelEdit(): void;
  api: React.MutableRefObject<EditorApi | null>;
  typed: boolean;
  /** Told the text as it's typed, and where the address being pointed starts (if one is). */
  onText?(text: string, pointFrom: number | null): void;
  /** An address already pointed in `initial` (Autosuma's range), that the arrows and the mouse replace. */
  initialPoint?: Pointed | null;
}

/** An address written by pointing: where it is in the text, and the block. */
export interface Pointed {
  from: number;
  to: number;
  anchor: Pos;
  focus: Pos;
}

/** Inside a "text" of the formula (an odd number of quotes before). */
const inString = (t: string, at: number) => (t.slice(0, at).match(/"/g)?.length ?? 0) % 2 === 1;

const STEP: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

export function CellEditor({ initial, options, at, size, commitEdit, cancelEdit, api, typed, onText, initialPoint }: Props) {
  const [text, setText] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const textRef = useRef(text);
  textRef.current = text;
  // The address pointed last, with the text it was written in (it stays live while the text doesn't change).
  const pointed = useRef<(Pointed & { text: string }) | null>(initialPoint ? { ...initialPoint, text: initial } : null);
  // Where the caret goes after the next render (pointing, the parentheses).
  const caret = useRef<number | null>(initialPoint ? initialPoint.to : null);
  useLayoutEffect(() => {
    if (caret.current !== null && input.current) {
      input.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });
  const assist = useFormulaAssist(input, text, setText);
  const finish = (move: Move) => {
    if (done.current) return;
    done.current = true;
    commitEdit(textRef.current, move);
  };
  /** The address pointed last, while nothing was typed after it. */
  const live = () => {
    const p = pointed.current;
    return p && p.text === textRef.current ? p : null;
  };
  /** The caret, when only closing parentheses follow it (so an address can go there). */
  const end = () => {
    const el = input.current, t = textRef.current;
    if (!el) return null;
    const at = el.selectionStart ?? t.length;
    return el.selectionEnd === at && /^\)*$/.test(t.slice(at)) ? at : null;
  };
  const pointing = () => {
    const t = textRef.current;
    if (!t.startsWith('=')) return false;
    if (live()) return true;
    const at = end();
    return at !== null && /[=(+\-*/^;,:<>&]\s*$/.test(t.slice(0, at));
  };
  const point = (anchor: Pos, focus: Pos) => {
    const p = live();
    const t = textRef.current;
    const from = p ? p.from : end() ?? t.length;
    const rest = t.slice(p ? p.to : from);
    const ref = refText(rectOf(anchor, focus));
    const next = t.slice(0, from) + ref + rest;
    pointed.current = { from, to: from + ref.length, anchor, focus, text: next };
    caret.current = from + ref.length;
    setText(next);
    textRef.current = next;
  };
  /** Writes `next` with the caret at `at` (typing that the editor does itself). */
  const put = (next: string, at: number) => {
    pointed.current = null;
    caret.current = at;
    setText(next);
    textRef.current = next;
  };
  useEffect(() => {
    api.current = { pointing, point, pointAnchor: () => live()?.anchor ?? null, commit: finish };
    return () => {
      api.current = null;
    };
  });
  useEffect(() => {
    onText?.(text, live()?.from ?? null);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {options && (
        <datalist id="cell-options">
          {options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
      <input
        ref={input}
        autoFocus
        list={options ? 'cell-options' : undefined}
        aria-label="Editar celda"
        className={text.startsWith('=') ? 'formula-edit' : undefined}
        value={text}
        onChange={(e) => {
          pointed.current = null;
          setText(e.target.value);
        }}
        onSelect={assist.onSelect}
        // Saved once the press that took the focus is released, so the button pressed still gets its click.
        onBlur={() => afterRelease(() => finish('none'))}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (assist.onKeyDown(e)) return;
          const t = textRef.current, el = e.currentTarget;
          const s = el.selectionStart ?? t.length, f = el.selectionEnd ?? s;
          const formula = t.startsWith('=') && !inString(t, s);
          // ( brings its ), ) steps over one already there, and erasing an empty () takes both.
          if (formula && e.key === '(' && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            put(t.slice(0, s) + '()' + t.slice(f), s + 1);
          } else if (formula && e.key === ')' && s === f && t[s] === ')') {
            e.preventDefault();
            el.setSelectionRange(s + 1, s + 1);
          } else if (formula && e.key === 'Backspace' && s === f && t[s - 1] === '(' && t[s] === ')') {
            e.preventDefault();
            put(t.slice(0, s - 1) + t.slice(s + 1), s - 1);
          } else if (e.key === 'F4' && t.startsWith('=')) {
            // $ on the reference at the caret: A1 → $A$1 → A$1 → $A1.
            e.preventDefault();
            const next = cycleRef(t, s);
            if (next) put(next.text, next.caret);
          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finish('all'); }
          else if (e.key === 'Enter') { e.preventDefault(); finish(e.shiftKey ? 'up' : 'down'); }
          else if (e.key === 'Tab') { e.preventDefault(); finish(e.shiftKey ? 'left' : 'right'); }
          else if (e.key === 'Escape') { e.preventDefault(); done.current = true; cancelEdit(); }
          // A formula waiting for an operand: the arrows point at cells (Shift stretches the block).
          else if (STEP[e.key] && !e.altKey && !e.ctrlKey && !e.metaKey && pointing()) {
            e.preventDefault();
            const p = live();
            const [dr, dc] = STEP[e.key];
            const from = p ? p.focus : at;
            const to = { r: Math.max(0, Math.min(size.rows - 1, from.r + dr)), c: Math.max(0, Math.min(size.cols - 1, from.c + dc)) };
            point(e.shiftKey && p ? p.anchor : to, to);
          }
          // Typed over the cell (not a formula): the arrows save and move on, as in Excel.
          else if (typed && !text.startsWith('=') && e.key.startsWith('Arrow')) {
            e.preventDefault();
            finish(({ ArrowDown: 'down', ArrowUp: 'up', ArrowLeft: 'left', ArrowRight: 'right' } as const)[e.key as 'ArrowDown'] ?? 'none');
          }
        }}
      />
      {assist.popup}
    </>
  );
}
