// The editor inside a cell. While a formula waits for an operand (after =, an operator, ( or ;),
// clicking, dragging or pressing the arrows writes the address of the cells pointed at, as in
// Excel; pointing again replaces that address until something else is typed.
import { useEffect, useRef, useState } from 'react';
import { rectOf, type Pos } from '../model/address';
import { afterRelease } from './afterRelease';
import { useFormulaAssist } from './FormulaAssist';
import { refText } from './formulaRefs';

export type Move = 'down' | 'up' | 'right' | 'left' | 'none';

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
}

const STEP: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

export function CellEditor({ initial, options, at, size, commitEdit, cancelEdit, api, typed, onText }: Props) {
  const [text, setText] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const textRef = useRef(text);
  textRef.current = text;
  const pointed = useRef<{ from: number; to: number; anchor: Pos; focus: Pos } | null>(null);
  const assist = useFormulaAssist(input, text, setText);
  const finish = (move: Move) => {
    if (done.current) return;
    done.current = true;
    commitEdit(textRef.current, move);
  };
  /** The address pointed last, while nothing was typed after it. */
  const live = () => {
    const p = pointed.current;
    return p && p.to === textRef.current.length ? p : null;
  };
  const pointing = () => {
    const el = input.current;
    const t = textRef.current;
    if (!el || !t.startsWith('=') || el.selectionStart !== t.length) return false;
    return !!live() || /[=(+\-*/^;,:<>&]\s*$/.test(t);
  };
  const point = (anchor: Pos, focus: Pos) => {
    const p = live();
    const base = p ? textRef.current.slice(0, p.from) : textRef.current;
    const next = base + refText(rectOf(anchor, focus));
    pointed.current = { from: base.length, to: next.length, anchor, focus };
    setText(next);
    textRef.current = next;
    requestAnimationFrame(() => {
      // Unless more was typed meanwhile, the caret goes after the address.
      if (input.current?.value === next) input.current.setSelectionRange(next.length, next.length);
    });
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
          if (e.key === 'Enter') { e.preventDefault(); finish(e.shiftKey ? 'up' : 'down'); }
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
