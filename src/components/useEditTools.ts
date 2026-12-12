import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { rectLabel, type Rect } from '../model/address';
import type { Pointed } from './CellEditor';
import { autoSum } from '../model/autoSum';
import type { Sheet, Value, Workbook } from '../model/types';
import { specialBlock, type Clip } from '../state/clipboard';
import type { Edit } from '../state/workbook';
import type { Selection } from './selection';

// The editing tools that act on the selection from the toolbar, the menu and the keyboard:
// the format painter, Autosuma, Pegado especial and the Buscar y reemplazar bar.

interface Deps {
  wb: Workbook;
  sheet: Sheet;
  rect: Rect;
  values: Record<string, Record<string, Value>>;
  edit(e: Edit): void;
  setSel(s: Selection): void;
  clip: MutableRefObject<Clip | null>;
  notify(text: string): void;
  /** Opens the active cell's editor with a formula (Autosuma's, with its range pointed). */
  startEdit(initial: string, point: Pointed): void;
}

export type PasteHow = 'values' | 'formats' | 'transpose';

export function useEditTools({ wb, sheet, rect, values, edit, setSel, clip, notify, startEdit }: Deps) {
  // Format painter: the block whose formats go onto the next cells chosen with the pointer.
  const [painter, setPainter] = useState<{ sheetId: string; src: Rect } | null>(null);
  const now = useRef({ sheet, rect, edit });
  now.current = { sheet, rect, edit };
  useEffect(() => {
    if (!painter) return;
    document.body.classList.add('painting');
    const up = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.('.grid')) return;
      // After the grid's own mouseup has settled the selection.
      window.setTimeout(() => {
        const { sheet, rect, edit } = now.current;
        edit({ type: 'copyFormat', sheetId: sheet.id, rect, fromSheet: painter.sheetId, src: painter.src });
        setPainter(null);
      }, 0);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setPainter(null);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', esc);
    return () => {
      document.body.classList.remove('painting');
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', esc);
    };
  }, [painter]);

  const togglePainter = () => setPainter(painter ? null : { sheetId: sheet.id, src: rect });

  const runAutoSum = () => {
    const out = autoSum(sheet, values[sheet.id] ?? {}, rect);
    if (!out.length) return notify('No hay números para sumar en la selección.');
    // One cell: the formula opens with the range marked, to change it with the arrows or the mouse before Enter (as Excel).
    if (rect.r0 === rect.r1 && rect.c0 === rect.c1) {
      const range = out[0].range;
      const label = range ? rectLabel(range) : '';
      const here = { r: rect.r0, c: rect.c0 };
      return startEdit(`=SUMA(${label})`, { from: 6, to: 6 + label.length, anchor: range ? { r: range.r0, c: range.c0 } : here, focus: range ? { r: range.r1, c: range.c1 } : here });
    }
    for (const { key, raw } of out) edit({ type: 'setCell', sheetId: sheet.id, key, raw });
  };

  const pasteSpecial = (how: PasteHow) => {
    const c = clip.current;
    const src = c && wb.sheets.find((s) => s.id === c.sheetId);
    if (!c || !src) return notify('Primero copiá unas celdas (Ctrl+C) en Cells.');
    if (how === 'formats') return edit({ type: 'copyFormat', sheetId: sheet.id, rect, fromSheet: c.sheetId, src: c.rect });
    const block = specialBlock(src, values[c.sheetId] ?? {}, c, rect, how);
    edit({ type: 'paste', sheetId: sheet.id, ...block });
    const h = block.rows.length, w = Math.max(...block.rows.map((r) => r.length));
    setSel({ anchor: { r: block.r, c: block.c }, focus: { r: block.r + h - 1, c: block.c + w - 1 } });
  };

  // Buscar (Ctrl+F), Buscar y reemplazar (Ctrl+H) and Autosuma (Alt+=).
  const [find, setFind] = useState<{ replace: boolean } | null>(null);
  const sum = useRef(runAutoSum);
  sum.current = runAutoSum;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === '=' || e.code === 'Equal') && !(e.target as Element | null)?.closest?.('input, textarea, [contenteditable]')) {
        e.preventDefault();
        return sum.current();
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k !== 'f' && k !== 'h') return;
      e.preventDefault();
      setFind({ replace: k === 'h' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return { painting: !!painter, painter, togglePainter, runAutoSum, pasteSpecial, find, setFind, hasClip: () => !!clip.current };
}
