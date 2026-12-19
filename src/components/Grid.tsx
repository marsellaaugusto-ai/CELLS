import { matrixTip, type MatrixMark } from '../model/matrixMarks';
import { BADGE_TIP_MS } from './hoverTips';
import { breaksRule } from '../review/rules';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type MutableRefObject, type ReactNode } from 'react';
import { clampZoom, stepZoom, usePinchZoom } from './Zoom';
import { heatColor } from '../review/context';
import { currentRegion, tracksPerScreen, zoomToFit } from './gridNav';
import { colName, inRect, parseKey, rectLabel, rectOf, toKey, type Pos, type Rect } from '../model/address';
import type { CellFormat, Sheet, Value } from '../model/types';
import { SHEET_LIMITS } from '../model/types';
import { groupAt, type CellGroup } from '../model/groups';
import { plainer, type Unit } from '../units/units';
import { isError } from '../model/types';
import { fitGeneral, formatValue } from '../engine/format';
import { exactValueText } from '../engine/exact';
import { CellEditor, type EditorApi, type Pointed } from './CellEditor';
import { GridFrames, type GridFrame } from './GridFrames';
import { openLink } from '../model/csv';
import { ensureFont, fontStack } from '../model/fonts';
import { cellLook, richRunLook, type ThemeName } from './cellStyle';
import { mergedBorder } from '../model/merge';
import { dataBars } from '../model/databars';
import { series, sparkCells, type SparkGroup } from '../model/sparklines';
import { Sparkline } from './Sparkline';
import { columnActive, filterExtent, filteredRows, filterFor, withColumn, type AutoFilter } from '../model/autoFilter';
import { FilterMenu } from './FilterMenu';
import { conditionalLooks, type CondValues, type Look } from '../model/condFormat';
import { offsets, scrollToShow, windowOf } from './gridWindow';
import { css } from '../uiScale';
import type { GridGeometry } from './images/SheetImages';
import { activeOf, addBlock, blocksOf, isSelected, nextCorner, removeCell, stepInBlock, type Selection } from './selection';
import { fitColumn, fitRow } from './autofit';
import { FillOptions } from './FillOptions';
import { ActiveOutline, type OutlineStyle } from './ActiveOutline';
import { cellKind } from '../model/cellKind';
import type { FillMode } from '../state/fill';
import { fillBadge, moveBadge, sumBadge, type QuickSum } from './selBadges';
import { followEdges } from './edgeScroll';

export type { Selection } from './selection';
export type SelMode = 'extend' | 'add' | null;

export interface GridActions {
  select(sel: Selection): void;
  startEdit(initial?: string, point?: Pointed): void;
  commitEdit(raw: string, move: Move): void;
  cancelEdit(): void;
  clear(): void;
  undo(): void;
  redo(): void;
  toggleBold(): void;
  /** The usual spreadsheet keys: Ctrl+I, Ctrl+U, Ctrl+; (today), Ctrl+Shift+; (now), Ctrl+` (formulas). */
  shortcut(name: 'italic' | 'underline' | 'date' | 'time' | 'formulas'): void;
  addRows(): void;
  addCols(): void;
  /** The next sheet (+1) or the previous one (−1): Ctrl+Page Down / Page Up. */
  switchSheet(delta: 1 | -1): void;
  /** A double click on a closed group: offer to open it (at the pointer). */
  groupMenu(group: CellGroup, x: number, y: number): void;
  /** Escape outside a cell editor: closes the group being edited. */
  closeGroup(): void;
  /** The play button of a slider cell. */
  toggleSlider(key: string): void;
  /** Right click: the menu for the selected cells, rows or columns, at the pointer. */
  contextMenu(x: number, y: number, on: 'cell' | 'row' | 'col'): void;
  /** Ctrl + "+" / Ctrl + "-" with whole rows or columns selected: insert or delete them. */
  insertOrDelete(kind: 'insert' | 'delete'): void;
  resizeColumn(c: number, px: number): void;
  /** A row's height in pixels; null goes back to the default. */
  resizeRow(r: number, px: number | null): void;
  /** Fills `dest` from `src` (the corner handle, Ctrl+D, Ctrl+R). */
  fill(src: Rect, dest: Rect): void;
  /** Moves the block `src` so its top-left cell lands on `to` (dragging the selection's border). */
  moveBlock(src: Rect, to: { r: number; c: number }): void;
  /** Puts, changes or (null) takes away the sheet's header filters. */
  setFilter(f: AutoFilter | null): void;
  sortRows(rect: Rect, byCol: number, desc: boolean): void;
}

export type { Move } from './CellEditor';
import type { Move } from './CellEditor';

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  /** A1 keys showing a value Excel calculated because Cells can't run the formula yet. */
  approx: Set<string>;
  /** What DERIVAR, INTEGRAR… noticed about a cell (a corner, a divergent integral), by A1 key. */
  calcNotes?: Record<string, string>;
  /** What the formulas of the conditional formatting rules gave (see engine/condEval.ts). */
  cond?: CondValues;
  /** F8 (grow the block) / Shift + F8 (add blocks): kept by the app, which shows it in the status bar. */
  selMode?: SelMode;
  setSelMode?: Dispatch<SetStateAction<SelMode>>;
  /** Cells showing a value brought from outside (COTIZACION) → where it came from. */
  outside?: Map<string, string>;
  sel: Selection;
  editing: { initial: string; point?: Pointed } | null;
  show: { colHeads: boolean; rowHeads: boolean; formulas: boolean; compact: boolean; spacing: Spacing; outline?: OutlineStyle; exact?: boolean };
  theme: ThemeName;
  actions: GridActions;
  /** Cells where other people have their cursor. */
  peers: { key: string; name: string; color: string }[];
  /** The workbook's base font, for files that bring their own (Excel's "Normal" style). */
  baseFont?: { name: string; size: number };
  onCopy(cut: boolean): string;
  /** `values`: Ctrl+Mayús+V, paste only the values. */
  onPaste(text: string, values?: boolean): void;
  /** Sheet zoom (1 = 100 %), and how to change it with Ctrl + wheel or a pinch. */
  zoom?: number;
  setZoom?(z: number): void;
  /** Filled by the grid: zooms so the selection fills the view (Excel's "Zoom to selection"). */
  zoomApi?: MutableRefObject<{ fitSelection(): void } | null>;
  /** Cells to light up: the ones a symbol of the notation bar stands for. */
  marks?: ReadonlySet<string>;
  /** Cells that break the pattern of a copied formula, marked while the notation is on. */
  breaks?: ReadonlySet<string>;
  /** Análisis de contexto: the heat and the flags of the active cell's row and column (see review/). */
  context?: ReadonlyMap<string, import('../review/lineStats').Mark>;
  /** The semáforo: each cell's light from the audit. */
  lights?: ReadonlyMap<string, import('../review/semaphore').Lamp>;
  /** Header and total cells of pivot tables. */
  pivots?: ReadonlyMap<string, import('../pivot/look').PivotLook>;
  /** The cell under the pointer (null when it leaves the sheet), for the equation tip. */
  onHoverCell?(key: string | null, rect: DOMRect | null): void;
  /** The spilled matrix the active cell belongs to, outlined as Excel does. */
  spill?: { r0: number; c0: number; r1: number; c1: number } | null;
  /** Matrices to draw with brackets (see model/matrixMarks.ts). */
  matrices?: MatrixMark[];
  /** The group being edited (its cells can change), if any. */
  openGroup?: string | null;
  /** The sheet's sliders: where each is (0 to 1) and whether it plays. */
  sliders?: Record<string, { pos: number; playing: boolean }>;
  /** Units of this sheet's cells (shown after the number) and what's wrong with them (see units/infer.ts). */
  units?: { units: Record<string, Unit>; issues: Record<string, string> };
  /** Exercise mode: the answer cells, and how each is going (see model/exercise.ts). */
  exercise?: Record<string, { state: 'answer' | 'right' | 'wrong' | 'empty' | 'teacher'; hint?: string }>;
  /** What tools are doing with some cells right now: copied, brush source, formula references, matches. */
  frames?: GridFrame[];
  /** The text being typed in the cell, and where the address being pointed starts. */
  onEditText?(text: string, pointFrom: number | null): void;
  /** Drawn over the cells, inside the grid (it scrolls and zooms with it): the sheet's pictures. */
  overlay?(geo: GridGeometry): ReactNode;
  /** Just after a fill: the button that changes what it wrote (at the filled block's corner). */
  fillMenu?: { dest: Rect; mode: FillMode; choose(mode: FillMode): void };
  /** The selected numbers' sum and average, shown in a badge under the block (null for one cell). */
  quickSum?: QuickSum | null;
}

export const DEFAULT_COL_W = 112;
/** As in Excel: from 10 % to 400 %. */
export const SHEET_ZOOM = { min: 0.1, max: 4 };
const HEAD_W = 40;
const HEAD_H = 26;
export type Spacing = 'lines' | 'thin' | 'cards';
// Pixels between cells for each spacing option (must match --gap in styles.css).
const GAP: Record<Spacing, number> = { lines: 1, thin: 2, cards: 6 };
// A cell's padding on each side (must match --cell-pad in styles.css).
const PAD: Record<Spacing, number> = { lines: 5, thin: 6, cards: 10 };
const ROW_H = { normal: 28, compact: 22 };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function Grid({ sheet, values, cond, approx, calcNotes, outside, selMode: modeProp, setSelMode: setModeProp, sel, editing, show, theme, actions, peers, baseFont, onCopy, onPaste, zoom = 1, setZoom, zoomApi, marks, breaks, context, lights, pivots, onHoverCell, spill, matrices = [], openGroup = null, exercise, units, sliders, overlay, frames = [], onEditText, fillMenu, quickSum }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  usePinchZoom(scrollRef, zoom, (z) => setZoom?.(z), SHEET_ZOOM.min, SHEET_ZOOM.max, true);
  const dragging = useRef(false);
  const editor = useRef<EditorApi | null>(null);
  /** The first corner of a block being pointed at with the mouse while writing a formula. */
  const pointDrag = useRef<Pos | null>(null);
  /** The edit began by typing over the cell (arrows then move on, as in Excel), not with F2 or Enter. */
  const typed = useRef(false);
  // Dragging the fill handle: the selection it started from and the block it would fill.
  const filling = useRef<Rect | null>(null);
  const [fillTo, setFillTo] = useState<Rect | null>(null);
  const fillToRef = useRef<Rect | null>(null);
  fillToRef.current = fillTo;
  // Dragging the selection's border: the block, the cell it was grabbed by, and where it would land.
  const moving = useRef<{ src: Rect; grab: { r: number; c: number } } | null>(null);
  const [dropAt, setDropAt] = useState<Rect | null>(null);
  // On a touch screen, the round handles at two corners of the selection stretch it (the fixed corner).
  const knob = useRef<Pos | null>(null);
  const moveToRef = useRef<Rect | null>(null);
  moveToRef.current = dropAt;
  const [resizing, setResizing] = useState<{ c: number; px: number } | null>(null);
  const [rowResizing, setRowResizing] = useState<{ r: number; px: number } | null>(null);
  const rect = rectOf(sel.anchor, sel.focus);
  // The active cell (where typing goes): where the selection started, or where Tab / Enter took it.
  const { r: ar, c: ac } = activeOf(sel);
  /** Where a move starts: the moving corner when the block grows (Shift), else the active cell. */
  const from = (extend: boolean) => (extend ? sel.focus : activeOf(sel));
  /** The selection after a move: the block grown to `p` (keeping its active cell), or just `p`. */
  const moveTo = (p: Pos, extend: boolean): Selection =>
    extend ? { anchor: sel.anchor, focus: p, ...(sel.active ? { active: sel.active } : {}), ...(sel.more ? { more: sel.more } : {}) } : selMode === 'add' ? kept(p) : { anchor: p, focus: p };
  // F8: arrows and clicks grow the block (as if Shift were held). Shift + F8: clicks add blocks
  // (as if Ctrl were held), and moving the active cell keeps what was selected. Esc leaves either.
  const [ownMode, setOwnMode] = useState<SelMode>(null);
  const selMode = modeProp !== undefined ? modeProp : ownMode;
  const setSelMode = setModeProp ?? setOwnMode;
  const extendMode = selMode === 'extend';
  /** A move in «add» mode: the new cell, keeping the blocks selected so far (not each cell passed). */
  const kept = (p: Pos): Selection => {
    const single = rect.r0 === rect.r1 && rect.c0 === rect.c1;
    const more = [...(sel.more ?? []), ...(single ? [] : [rect])];
    return { anchor: p, focus: p, ...(more.length ? { more } : {}) };
  };
  const extra = sel.more ?? [];
  const blocks = blocksOf(sel);
  const colsOn = new Set<number>();
  const rowsOn = new Set<number>();
  for (const b of blocks) {
    for (let c = b.c0; c <= Math.min(b.c1, b.c0 + 2000); c++) colsOn.add(c);
    for (let r = b.r0; r <= Math.min(b.r1, b.r0 + 5000); r++) rowsOn.add(r);
  }
  const inExtra = (r: number, c: number) => extra.some((x) => inRect(x, r, c));
  const peerAt = new Map(peers.map((p) => [p.key, p]));
  const bars = useMemo(() => dataBars(sheet.layout?.conditional, values), [sheet.layout?.conditional, values]);
  const looks = useMemo(() => conditionalLooks(sheet.layout?.conditional, values, cond), [sheet.layout?.conditional, values, cond]);
  const sparks = useMemo(() => {
    const out = new Map<string, { group: SparkGroup; xs: (number | null)[]; label: string }>();
    for (const group of sheet.layout?.sparklines ?? []) for (const { key, data } of sparkCells(group)) out.set(key, { group, xs: series(values, data), label: `Minigráfico de ${rectLabel(data)}` });
    return out;
  }, [sheet.layout?.sparklines, values]);

  // Load the web fonts this sheet uses (once each).
  useEffect(() => {
    if (baseFont) ensureFont(baseFont.name);
    for (const cell of Object.values(sheet.cells)) {
      if (cell.fmt?.fontFamily) ensureFont(cell.fmt.fontFamily);
      for (const run of cell.rich ?? []) if (run.font) ensureFont(run.font);
    }
  }, [sheet.cells, baseFont]);

  const layout = sheet.layout ?? {};
  const gap = GAP[show.spacing];
  const defaultRowH = show.compact ? ROW_H.compact : ROW_H.normal;
  const hiddenCols = new Set(layout.hiddenCols ?? []);
  const autoFilter = layout.autoFilter;
  const filtered = useMemo(() => filteredRows(sheet, values, autoFilter), [sheet, values, autoFilter]);
  const hiddenRows = new Set([...(layout.hiddenRows ?? []), ...filtered]);
  // Rows of a filter that leaves some out: their numbers are coloured, as in Excel.
  const filteredBand = useMemo(() => (autoFilter && filtered.size ? filterExtent(sheet, values, autoFilter) : null), [sheet, values, autoFilter, filtered]);
  const [filterOpen, setFilterOpen] = useState<{ c: number; x: number; y: number } | null>(null);
  // Stable, so the menu's listeners aren't set up again on every render.
  const closeFilter = useCallback(() => setFilterOpen(null), []);
  const colW = (c: number) =>
    hiddenCols.has(c) ? 0 : resizing?.c === c ? resizing.px : layout.colWidths?.[c] ?? DEFAULT_COL_W;
  const rowH = (r: number) => (hiddenRows.has(r) ? 0 : rowResizing?.r === r ? rowResizing.px : layout.rowHeights?.[r] ?? defaultRowH);
  const spanWidth = (m: Rect) => {
    let w = 0;
    for (let c = m.c0; c <= m.c1; c++) w += colW(c) + (c > m.c0 ? gap : 0);
    return w;
  };
  /** What a cell shows: a number in the General format is rounded to fit its width, as in Excel. */
  const cellText = (v: Value, fmt: CellFormat | undefined, width: number, computed = false) => {
    const size = fmt?.fontSize ?? baseFont?.size ?? 11;
    // Numbers are set in a monospaced font: each character is 0.6 em wide.
    const chars = Math.max(1, Math.floor((width - 2 * PAD[show.spacing] - 2) / (0.6 * Math.round((size * 13) / 11))));
    // Exacto (Vista, or the bar below): a formula's result in its exact form. Always, even when it
    // is wider than the column (it ends in «…» and shows whole on hover): falling back to the
    // decimal only for the wide ones mixed fractions and decimals in the same column.
    if (show.exact && computed && !fmt?.numFmtCode && (!fmt?.numFmt || fmt.numFmt === 'general')) {
      const t = exactValueText(v);
      if (t) return t;
    }
    if (typeof v !== 'number' || fmt?.numFmt || fmt?.numFmtCode) return formatValue(v, fmt);
    return fitGeneral(v, chars);
  };

  // Merged blocks: the top-left cell spans the block, the others aren't drawn.
  const merges = layout.merges ?? [];
  const mergeAt = (r: number, c: number): Rect | undefined => merges.find((m) => inRect(m, r, c));

  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  useEffect(() => {
    const up = () => {
      stopEdges();
      dragging.current = false;
      pointDrag.current = null;
      finishFillRef.current();
      const mv = moving.current, to = moveToRef.current;
      moving.current = null;
      setDropAt(null);
      document.body.classList.remove('moving');
      if (mv && to && (to.r0 !== mv.src.r0 || to.c0 !== mv.src.c0)) actionsRef.current.moveBlock(mv.src, { r: to.r0, c: to.c0 });
    };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);

  /** The pointer over the cell (r, c) during a drag: grows the block, the fill or the formula's address, or moves the drop. */
  function dragOver(r: number, c: number) {
    if (pointDrag.current) editor.current?.point(pointDrag.current, { r, c });
    else if (filling.current) setFillTo(fillTarget(filling.current, r, c));
    else if (moving.current) setDropAt(moveTarget(moving.current, r, c));
    else if (dragging.current) actions.select(moveTo({ r, c }, true));
  }
  const dragOverRef = useRef(dragOver);
  dragOverRef.current = dragOver;
  // The mouse button as last seen: a drag released outside the page (or the claude.ai frame) never gets its mouseup.
  const pressed = useRef(false);
  const edges = useRef<(() => void) | null>(null);
  /** Where the cells show on screen: below the column letters and frozen rows, right of the row numbers and frozen columns. */
  const cellsAreaRef = useRef((el: HTMLElement): { top: number; left: number; bottom: number; right: number } => el.getBoundingClientRect());
  function stopEdges() {
    edges.current?.();
    edges.current = null;
  }
  /** From a mouse press that starts a drag: near or past an edge of the sheet, it scrolls that way. */
  function followPointer() {
    const el = scrollRef.current;
    if (!el) return;
    stopEdges();
    pressed.current = true;
    edges.current = followEdges(
      el,
      () => cellsAreaRef.current(el),
      (x, y) => {
        const at = document.elementsFromPoint(x, y).find((e) => e instanceof HTMLElement && e.dataset.key && el.contains(e));
        if (at instanceof HTMLElement && at.dataset.key) {
          const p = parseKey(at.dataset.key);
          dragOverRef.current(p.r, p.c);
        }
      },
      () => pressed.current,
    );
  }
  useEffect(() => {
    const track = (e: MouseEvent) => (pressed.current = (e.buttons & 1) === 1);
    window.addEventListener('mousemove', track, true);
    return () => {
      window.removeEventListener('mousemove', track, true);
      stopEdges();
    };
  }, []);

  /** The active cell's outline, which says what the cell holds (see ActiveOutline.tsx). */
  function activeOutline() {
    const m = mergeAt(ar, ac) ?? { r0: ar, c0: ac, r1: ar, c1: ac };
    let h = 0;
    for (let r = m.r0; r <= m.r1; r++) h += rowH(r) + (r > m.r0 && rowH(r) ? gap : 0);
    const w = spanWidth(m);
    if (!w || !h) return null;
    const key = toKey(ar, ac), g = groupAt(layout.groups, ar, ac);
    const kind = cellKind(sheet.cells[key], values[key] ?? null, {
      spilled: !!spill && (ar !== spill.r0 || ac !== spill.c0) && inRect(spill, ar, ac),
      locked: !!g && g.id !== openGroup,
    });
    return <ActiveOutline kind={kind} style={show.outline ?? 'combinada'} w={w} h={h} place={{ gridRow: `${m.r0 + rowOffset} / ${m.r1 + rowOffset + 1}`, gridColumn: `${m.c0 + colOffset} / ${m.c1 + colOffset + 1}` }} />;
  }

  /** A badge hung from the cell (r, c): beside it, under it or over it (see selBadges.ts). Clicks go through it to the cells. */
  function badgeAt(r: number, c: number, side: 'right' | 'below' | 'above', text: string, cls = '') {
    return (
      <div className={`sel-badge-at at-${side}`} aria-hidden="true" style={{ gridRow: r + rowOffset, gridColumn: c + colOffset }}>
        <span className={`sel-badge ${cls}`}>{text}</span>
      </div>
    );
  }

  /** While the mouse is at work on the selection: what a fill adds, where a move lands, or the block's sum. */
  function selectionBadge() {
    if (editing) return null;
    const src = filling.current;
    if (fillTo && src) {
      const text = fillBadge(sheet, src, fillTo);
      if (!text) return null;
      const vertical = fillTo.r0 !== src.r0 || fillTo.r1 !== src.r1;
      if (vertical) return badgeAt(fillTo.r1 > src.r1 ? fillTo.r1 : fillTo.r0, fillTo.c1, 'right', text, 'sel-badge-fill');
      return badgeAt(fillTo.r1, fillTo.c1 > src.c1 ? fillTo.c1 : fillTo.c0, 'below', text, 'sel-badge-fill');
    }
    const mv = moving.current;
    if (dropAt && mv) {
      const b = moveBadge(sheet, mv.src, dropAt);
      if (!b) return null;
      return dropAt.r0 > 0 ? badgeAt(dropAt.r0, dropAt.c0, 'above', b.text, `sel-badge-move${b.warn ? ' warn' : ''}`) : badgeAt(dropAt.r1, dropAt.c0, 'below', b.text, `sel-badge-move${b.warn ? ' warn' : ''}`);
    }
    if (quickSum && quickSum.nums >= 2)
      return badgeAt(rect.r1, rect.c1, 'below', sumBadge(quickSum), 'sel-badge-sum');
    return null;
  }

  /** The fill handle let go: the block it reached is filled from the selection. */
  function finishFill() {
    const src = filling.current, dest = fillToRef.current;
    filling.current = null;
    setFillTo(null);
    document.body.classList.remove('filling');
    if (src && dest && (dest.r0 !== src.r0 || dest.r1 !== src.r1 || dest.c0 !== src.c0 || dest.c1 !== src.c1)) {
      actionsRef.current.fill(src, dest);
      actionsRef.current.select({ anchor: { r: dest.r0, c: dest.c0 }, focus: { r: dest.r1, c: dest.c1 } });
    }
  }
  const finishFillRef = useRef(finishFill);
  finishFillRef.current = finishFill;

  /** Double click on the fill handle, as in Excel: down to the last row of the data beside the selection. */
  function fillToEnd() {
    const below = (c: number) => {
      if (c < 0 || c >= sheet.cols || !used(rect.r1 + 1, c)) return -1;
      let r = rect.r1 + 1;
      while (r + 1 < sheet.rows && used(r + 1, c)) r++;
      return r;
    };
    const end = Math.max(below(rect.c0 - 1), below(rect.c1 + 1));
    if (end <= rect.r1) return;
    const dest = { ...rect, r1: end };
    actions.fill(rect, dest);
    actions.select({ anchor: { r: dest.r0, c: dest.c0 }, focus: { r: dest.r1, c: dest.c1 } });
  }

  /** Where a dragged block lands when the pointer is over (r, c): it keeps the cell it was grabbed by under the pointer. */
  function moveTarget(m: { src: Rect; grab: { r: number; c: number } }, r: number, c: number): Rect {
    const h = m.src.r1 - m.src.r0, w = m.src.c1 - m.src.c0;
    const r0 = Math.max(0, Math.min(sheet.rows - 1 - h, m.src.r0 + r - m.grab.r));
    const c0 = Math.max(0, Math.min(sheet.cols - 1 - w, m.src.c0 + c - m.grab.c));
    return { r0, c0, r1: r0 + h, c1: c0 + w };
  }

  /** The block a fill would cover when the pointer is over (r, c): the selection stretched along one axis. */
  function fillTarget(src: Rect, r: number, c: number): Rect {
    const down = r - src.r1, up = src.r0 - r, right = c - src.c1, left = src.c0 - c;
    const v = Math.max(down, up), h = Math.max(right, left);
    if (v <= 0 && h <= 0) return src;
    if (v >= h) return down > 0 ? { ...src, r1: r } : { ...src, r0: r };
    return right > 0 ? { ...src, c1: c } : { ...src, c0: c };
  }

  const used = (r: number, c: number) => (sheet.cells[toKey(r, c)]?.raw ?? '') !== '';

  /** Ctrl+arrow, as in Excel: to the edge of the block of data, or to the next one, or to the sheet's edge. */
  function jump(dr: number, dc: number, extend: boolean) {
    let { r, c } = from(extend);
    const inside = (rr: number, cc: number) => rr >= 0 && cc >= 0 && rr < sheet.rows && cc < sheet.cols;
    if (!inside(r + dr, c + dc)) return;
    if (used(r, c) && used(r + dr, c + dc)) {
      while (inside(r + dr, c + dc) && used(r + dr, c + dc)) [r, c] = [r + dr, c + dc];
    } else {
      [r, c] = [r + dr, c + dc];
      while (inside(r + dr, c + dc) && !used(r, c)) [r, c] = [r + dr, c + dc];
    }
    actions.select(moveTo({ r, c }, extend));
  }

  function goTo(r: number, c: number, extend: boolean) {
    actions.select(moveTo({ r: clamp(r, 0, sheet.rows - 1), c: clamp(c, 0, sheet.cols - 1) }, extend));
  }

  /** The last row and column with something written. */
  function lastUsed() {
    let r1 = 0, c1 = 0;
    for (const [k, cell] of Object.entries(sheet.cells)) {
      if (!cell.raw) continue;
      const m = /^([A-Z]+)(\d+)$/.exec(k);
      if (!m) continue;
      let c = 0;
      for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64;
      r1 = Math.max(r1, +m[2] - 1);
      c1 = Math.max(c1, c - 1);
    }
    return { r: r1, c: c1 };
  }

  // Where each row and column starts, to draw only the rows in view and to scroll to a cell.
  const rowTops = useMemo(
    () => offsets(sheet.rows, rowH, gap, show.colHeads ? HEAD_H + gap : 0),
    [sheet.rows, layout.rowHeights, layout.hiddenRows, gap, show.colHeads, defaultRowH, rowResizing], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const colLefts = useMemo(
    () => offsets(sheet.cols, colW, gap, show.rowHeads ? HEAD_W + gap : 0),
    [sheet.cols, layout.colWidths, layout.hiddenCols, gap, show.rowHeads, resizing], // eslint-disable-line react-hooks/exhaustive-deps
  );
  cellsAreaRef.current = (el: HTMLElement) => {
    const b = el.getBoundingClientRect();
    const fr = Math.min(layout.frozen?.rows ?? 0, sheet.rows), fc = Math.min(layout.frozen?.cols ?? 0, sheet.cols);
    return { top: b.top + rowTops[fr] * zoom, left: b.left + colLefts[fc] * zoom, bottom: b.top + el.clientHeight, right: b.left + el.clientWidth };
  };
  const [win, setWin] = useState({ from: 0, to: 63 });
  // The columns in view too: a wide sheet draws only those (and a few around them).
  const [colWin, setColWin] = useState({ from: 0, to: 47 });
  const measure = () => {
    const el = scrollRef.current;
    if (!el) return;
    const next = windowOf(rowTops, el.scrollTop / zoom, (el.scrollTop + el.clientHeight) / zoom);
    setWin((w) => (w.from === next.from && w.to === next.to ? w : next));
    const across = windowOf(colLefts, el.scrollLeft / zoom, (el.scrollLeft + el.clientWidth) / zoom, 8);
    setColWin((w) => (w.from === across.from && w.to === across.to ? w : across));
  };
  const measureRef = useRef(measure);
  measureRef.current = measure;
  useEffect(measure, [rowTops, colLefts, zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => measureRef.current());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Bring the active cell into view, clear of the sticky headers and frozen panes.
  useEffect(() => reveal(sel.focus), [sel.focus.r, sel.focus.c]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => reveal({ r: ar, c: ac }), [ar, ac]); // eslint-disable-line react-hooks/exhaustive-deps
  function reveal({ r: ar, c: ac }: Pos = activeOf(sel)) {
    const el = scrollRef.current;
    // Not while the mouse is choosing cells: the edges scroll then (see edgeScroll.ts). Bringing a
    // half-hidden cell into view under a still pointer made the view jump and the block grow by itself.
    if (!el || dragging.current || headerDrag.current) return;
    const fr = Math.min(layout.frozen?.rows ?? 0, sheet.rows), fc = Math.min(layout.frozen?.cols ?? 0, sheet.cols);
    if (ar >= fr) {
      const y = scrollToShow(el.scrollTop, el.clientHeight, rowTops[ar] * zoom, (rowTops[ar + 1] - gap) * zoom, rowTops[fr] * zoom);
      if (y !== null) el.scrollTop = y;
    }
    if (ac >= fc) {
      const x = scrollToShow(el.scrollLeft, el.clientWidth, colLefts[ac] * zoom, (colLefts[ac + 1] - gap) * zoom, colLefts[fc] * zoom);
      if (x !== null) el.scrollLeft = x;
    }
  }

  /** The heights the headers and frozen rows cover at the top, and the widths at the left (at 100 %). */
  const stuckTop = () => rowTops[Math.min(layout.frozen?.rows ?? 0, sheet.rows)];
  const stuckLeft = () => colLefts[Math.min(layout.frozen?.cols ?? 0, sheet.cols)];

  // Zoom to the selection: the zoom that makes it fill the view, then scrolled to its corner.
  const scrollAfterZoom = useRef<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const el = scrollRef.current, to = scrollAfterZoom.current;
    scrollAfterZoom.current = null;
    if (!el || !to) return;
    el.scrollTop = to.top * zoom;
    el.scrollLeft = to.left * zoom;
  }, [zoom]);
  if (zoomApi)
    zoomApi.current = {
      fitSelection() {
        const el = scrollRef.current;
        if (!el || !setZoom) return;
        const top = stuckTop(), left = stuckLeft();
        const w = colLefts[rect.c1 + 1] - colLefts[rect.c0] + left + 8;
        const h = rowTops[rect.r1 + 1] - rowTops[rect.r0] + top + 8;
        const z = clampZoom(zoomToFit(w, h, el.clientWidth, el.clientHeight), SHEET_ZOOM.min, SHEET_ZOOM.max);
        scrollAfterZoom.current = { top: rowTops[rect.r0] - top, left: colLefts[rect.c0] - left };
        if (z === zoom) {
          el.scrollTop = scrollAfterZoom.current.top * zoom;
          el.scrollLeft = scrollAfterZoom.current.left * zoom;
          scrollAfterZoom.current = null;
        } else setZoom(z);
      },
    };

  /**
   * Page Down / Page Up (Alt + Page for columns): the active cell and the view move by a screen,
   * so the cell keeps its place on the screen, as in Excel.
   */
  function page(dir: 1 | -1, across: boolean, extend: boolean) {
    const el = scrollRef.current;
    if (!el) return;
    const starts = across ? colLefts : rowTops;
    const pos = (across ? el.scrollLeft : el.scrollTop) / zoom;
    const view = (across ? el.clientWidth : el.clientHeight) / zoom;
    const n = tracksPerScreen(starts, pos, view, across ? stuckLeft() : stuckTop());
    const count = across ? sheet.cols : sheet.rows;
    const start = from(extend);
    const at = across ? start.c : start.r;
    const to = clamp(at + dir * n, 0, count - 1);
    const shift = (starts[to] - starts[at]) * zoom;
    if (across) el.scrollLeft += shift;
    else el.scrollTop += shift;
    goTo(across ? start.r : to, across ? to : start.c, extend);
  }

  /** Ctrl+A, as in Excel: the block of data around the cell first, then the whole sheet. */
  function selectAll() {
    const g = currentRegion(used, ar, ac, sheet.rows, sheet.cols);
    const all = block(0, 0, sheet.rows - 1, sheet.cols - 1);
    const same = g.r0 === rect.r0 && g.r1 === rect.r1 && g.c0 === rect.c0 && g.c1 === rect.c1;
    const single = g.r0 === g.r1 && g.c0 === g.c1;
    actions.select(same || single ? all : block(g.r0, g.c0, g.r1, g.c1));
  }

  /**
   * A block selected whole (rows, columns, the region, the sheet): the active cell stays where it
   * was when it's inside, else goes to the top-left; the view stays at the block's start.
   */
  const block = (r0: number, c0: number, r1: number, c1: number): Selection => ({
    anchor: { r: r1, c: c1 },
    focus: { r: r0, c: c0 },
    active: ar >= r0 && ar <= r1 && ac >= c0 && ac <= c1 ? { r: ar, c: ac } : { r: r0, c: c0 },
  });

  const wholeRowsSelected = () => rect.c0 === 0 && rect.c1 === sheet.cols - 1;
  const wholeColsSelected = () => rect.r0 === 0 && rect.r1 === sheet.rows - 1;
  // Whole rows and columns: a click on their number or letter selects them (Shift or a drag
  // takes several), and a right click opens their menu.
  // With Ctrl (⌘) they are added to what is selected; Ctrl + Shift grows the last block.
  const headerDrag = useRef<{ on: 'row' | 'col'; from: number; more?: Rect[] } | null>(null);
  const wholeLines = (on: 'row' | 'col', a: number, b: number, more?: Rect[]): Selection => {
    // The anchor stays on the line first clicked, so Shift + click grows from there.
    const anchor = on === 'col' ? { r: 0, c: a } : { r: a, c: 0 };
    const focus = on === 'col' ? { r: sheet.rows - 1, c: b } : { r: b, c: sheet.cols - 1 };
    return { anchor, focus, ...(more?.length ? { more } : {}) };
  };
  function headerDown(e: ReactMouseEvent, on: 'row' | 'col', i: number) {
    if (e.button !== 0 || (e.target as HTMLElement).classList.contains('col-resize') || (e.target as HTMLElement).classList.contains('row-resize')) return;
    e.preventDefault();
    const ctrl = e.ctrlKey || e.metaKey || selMode === 'add';
    const shift = e.shiftKey || extendMode;
    let from = i;
    let more: Rect[] | undefined;
    if (shift) {
      // From the line of the active cell (or of the lines already selected), as in Excel.
      from = on === 'col' ? sel.anchor.c : sel.anchor.r;
      more = sel.more;
    } else if (ctrl) {
      more = blocksOf(sel);
    }
    headerDrag.current = { on, from, more };
    actions.select(wholeLines(on, from, i, more));
    scrollRef.current?.focus({ preventScroll: true });
  }
  function headerEnter(on: 'row' | 'col', i: number) {
    const d = headerDrag.current;
    if (d && d.on === on) actions.select(wholeLines(on, d.from, i, d.more));
  }
  function headerMenu(e: ReactMouseEvent, on: 'row' | 'col', i: number) {
    e.preventDefault();
    const inside = on === 'col' ? i >= rect.c0 && i <= rect.c1 && rect.r0 === 0 && rect.r1 === sheet.rows - 1 : i >= rect.r0 && i <= rect.r1 && rect.c0 === 0 && rect.c1 === sheet.cols - 1;
    if (!inside) actions.select(wholeLines(on, i, i));
    actions.contextMenu(e.clientX, e.clientY, on);
  }
  useEffect(() => {
    const up = () => (headerDrag.current = null);
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);

  /** Ctrl + Alt + plus / minus: the zoom one step in or out (as in Excel). */
  function zoomKey(e: KeyboardEvent<HTMLDivElement>): boolean {
    if (!setZoom || !e.altKey) return false;
    const dir = e.key === '+' || e.key === '=' || e.code === 'NumpadAdd' ? 1 : e.key === '-' || e.code === 'NumpadSubtract' ? -1 : 0;
    if (!dir) return false;
    e.preventDefault();
    setZoom(stepZoom(zoom, dir, SHEET_ZOOM.min, SHEET_ZOOM.max));
    return true;
  }

  // Keep keyboard focus on the grid after an edit so typing keeps working.
  useEffect(() => {
    if (!editing) scrollRef.current?.focus({ preventScroll: true });
  }, [editing]);

  function move(dr: number, dc: number, extend: boolean) {
    let { r, c } = from(extend);
    // Step over hidden rows/columns and the covered part of merged blocks, like Excel.
    const merged = mergeAt(r, c);
    if (merged) {
      if (dr > 0) r = merged.r1;
      if (dc > 0) c = merged.c1;
      if (dr < 0) r = merged.r0;
      if (dc < 0) c = merged.c0;
    }
    do {
      r = clamp(r + dr, 0, sheet.rows - 1);
      c = clamp(c + dc, 0, sheet.cols - 1);
    } while ((hiddenRows.has(r) && dr && r > 0 && r < sheet.rows - 1) || (hiddenCols.has(c) && dc && c > 0 && c < sheet.cols - 1));
    const m = mergeAt(r, c);
    actions.select(moveTo(m ? { r: m.r0, c: m.c0 } : { r, c }, extend));
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (editing) return;
    const mod = e.ctrlKey || e.metaKey;
    // Ctrl+Mayús+V: the browser still sends a paste, which then takes only the values.
    pasteValues.current = mod && e.shiftKey && e.key.toLowerCase() === 'v';
    if (mod && zoomKey(e)) return;
    // AltGr is Ctrl + Alt on Windows: with it, @ # [ ] { } and the like are typed, not shortcuts.
    const altGr = e.ctrlKey && e.altKey && !e.metaKey && e.key.length === 1;
    if (mod && !altGr) {
      const k = e.key.toLowerCase();
      if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); actions.switchSheet(e.key === 'PageDown' ? 1 : -1); }
      else if (e.key === ' ') { e.preventDefault(); if (e.shiftKey) selectAll(); else actions.select(block(0, rect.c0, sheet.rows - 1, rect.c1)); }
      else if (e.key === 'Backspace') { e.preventDefault(); reveal(); }
      // Ctrl + . : the active cell to the block's next corner.
      else if (e.key === '.') { e.preventDefault(); actions.select(nextCorner(sel)); }
      // Only with whole rows or columns selected; otherwise the browser's own zoom keys work.
      else if ((e.key === '+' || (e.key === '=' && e.shiftKey) || e.key === '-') && (wholeRowsSelected() || wholeColsSelected())) {
        e.preventDefault();
        actions.insertOrDelete(e.key === '-' ? 'delete' : 'insert');
      }
      else if (k === 'i' || k === 'u') { e.preventDefault(); actions.shortcut(k === 'i' ? 'italic' : 'underline'); }
      // Ctrl + ; today, Ctrl + : (Shift) the time now, written as values, as in Excel and Sheets.
      else if (e.key === ';' || e.key === ':' || e.code === 'Semicolon') { e.preventDefault(); actions.shortcut(e.key === ':' || e.shiftKey ? 'time' : 'date'); }
      else if (e.key === '`' || e.code === 'Backquote') { e.preventDefault(); actions.shortcut('formulas'); }
      else if (k === 'z') { e.preventDefault(); if (e.shiftKey) actions.redo(); else actions.undo(); }
      else if (k === 'y') { e.preventDefault(); actions.redo(); }
      else if (k === 'b' || k === 'n') { e.preventDefault(); actions.toggleBold(); }
      else if (k === 'a') { e.preventDefault(); selectAll(); }
      else if (k === 'l' && e.shiftKey) { e.preventDefault(); actions.setFilter(autoFilter ? null : filterFor(sheet, values, rect)); }
      else if (k === 'd') {
        // Fill down: from the selection's first row (or, for one row, from the row above).
        e.preventDefault();
        const src = rect.r0 === rect.r1 ? { ...rect, r0: rect.r0 - 1, r1: rect.r0 - 1 } : { ...rect, r1: rect.r0 };
        if (src.r0 >= 0) actions.fill(src, { ...rect, r0: src.r0 });
      } else if (k === 'r') {
        e.preventDefault();
        const src = rect.c0 === rect.c1 ? { ...rect, c0: rect.c0 - 1, c1: rect.c0 - 1 } : { ...rect, c1: rect.c0 };
        if (src.c0 >= 0) actions.fill(src, { ...rect, c0: src.c0 });
      }
      else if (e.key === 'ArrowUp') { e.preventDefault(); jump(-1, 0, e.shiftKey); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); jump(1, 0, e.shiftKey); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); jump(0, -1, e.shiftKey); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); jump(0, 1, e.shiftKey); }
      // To the first cell past the frozen panes, as in Excel.
      else if (e.key === 'Home') { e.preventDefault(); goTo(Math.min(frozen.rows, sheet.rows - 1), Math.min(frozen.cols, sheet.cols - 1), e.shiftKey); }
      else if (e.key === 'End') { e.preventDefault(); const l = lastUsed(); goTo(l.r, l.c, e.shiftKey); }
      return;
    }
    if (e.altKey && !altGr) {
      // Alt + ↓ / ↑ change sheet (as in Google Sheets); Alt + Page moves a screen sideways (as in Excel).
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); actions.switchSheet(e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); page(e.key === 'PageDown' ? 1 : -1, true, e.shiftKey); }
      return;
    }
    if (e.key === 'F8') {
      e.preventDefault();
      const next = e.shiftKey ? 'add' : 'extend';
      setSelMode((m) => (m === next ? null : next));
      return;
    }
    if (e.key === 'Backspace' && e.shiftKey) {
      // Shift + Backspace: only the active cell stays selected.
      e.preventDefault();
      return actions.select({ anchor: activeOf(sel), focus: activeOf(sel) });
    }
    if (e.key === ' ' && e.shiftKey) {
      // Shift + Space: the whole rows of the selection.
      e.preventDefault();
      return actions.select(block(rect.r0, 0, rect.r1, sheet.cols - 1));
    }
    switch (e.key) {
      case 'ArrowUp': e.preventDefault(); return move(-1, 0, e.shiftKey || extendMode);
      case 'ArrowDown': e.preventDefault(); return move(1, 0, e.shiftKey || extendMode);
      case 'ArrowLeft': e.preventDefault(); return move(0, -1, e.shiftKey || extendMode);
      case 'ArrowRight': e.preventDefault(); return move(0, 1, e.shiftKey || extendMode);
      case 'Tab': {
        // In a selected block, Tab walks through it (Shift: backwards); otherwise it moves on.
        e.preventDefault();
        const walked = stepInBlock(sel, e.shiftKey ? 'left' : 'right');
        return walked ? actions.select(walked) : move(0, e.shiftKey ? -1 : 1, false);
      }
      case 'Home': e.preventDefault(); return goTo(from(e.shiftKey).r, Math.min(frozen.cols, sheet.cols - 1), e.shiftKey);
      case 'End': e.preventDefault(); return goTo(from(e.shiftKey).r, lastUsed().c, e.shiftKey);
      case 'PageDown': e.preventDefault(); return page(1, false, e.shiftKey);
      case 'PageUp': e.preventDefault(); return page(-1, false, e.shiftKey);
      case 'Escape':
        if (selMode) { e.preventDefault(); setSelMode(null); return; }
        if (openGroup) { e.preventDefault(); actions.closeGroup(); return; }
        // A block or several: back to the active cell alone.
        if (extra.length || sel.anchor.r !== sel.focus.r || sel.anchor.c !== sel.focus.c) {
          e.preventDefault();
          const a = activeOf(sel);
          actions.select({ anchor: a, focus: a });
        }
        return;
      case 'Enter':
      case 'F2': e.preventDefault(); typed.current = false; return actions.startEdit();
      case 'Delete':
      case 'Backspace': e.preventDefault(); return actions.clear();
    }
    if (e.key.length === 1 && (!e.altKey || altGr)) {
      e.preventDefault();
      typed.current = true;
      actions.startEdit(e.key);
    }
  }

  const pasteValues = useRef(false);
  /** Double click on a column's edge: as wide as its widest content (of every selected column when it is among them). */
  function autofit(c: number) {
    const cols = c >= rect.c0 && c <= rect.c1 && rect.r0 === 0 && rect.r1 >= sheet.rows - 1 ? Array.from({ length: rect.c1 - rect.c0 + 1 }, (_, i) => rect.c0 + i) : [c];
    for (const col of cols) {
      const px = fitColumn(sheet, values, col, { pad: PAD[show.spacing], baseSize: baseFont?.size ?? 11, min: 24 }) ?? DEFAULT_COL_W;
      if (px !== colW(col)) actions.resizeColumn(col, px);
    }
  }

  /** The rows a row-edge gesture acts on: every selected whole row when `r` is among them. */
  const rowsFor = (r: number) =>
    r >= rect.r0 && r <= rect.r1 && rect.c0 === 0 && rect.c1 >= sheet.cols - 1 ? Array.from({ length: rect.r1 - rect.r0 + 1 }, (_, i) => rect.r0 + i) : [r];
  /** Double click under a row's number: as tall as its content needs (the default when that fits). */
  function autofitRow(r: number) {
    for (const row of rowsFor(r)) {
      const px = fitRow(sheet, values, row, colW, { pad: PAD[show.spacing], baseSize: baseFont?.size ?? 11, min: defaultRowH });
      if ((px ?? defaultRowH) !== rowH(row)) actions.resizeRow(row, px);
    }
  }
  function startRowResize(e: ReactMouseEvent, r: number) {
    e.preventDefault();
    e.stopPropagation();
    const y0 = e.clientY;
    const h0 = rowH(r);
    let px = h0;
    document.body.classList.add('resizing-rows');
    const onMove = (ev: MouseEvent) => {
      px = Math.max(12, Math.round(h0 + css(ev.clientY - y0) / zoom));
      setRowResizing({ r, px });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.classList.remove('resizing-rows');
      setRowResizing(null);
      if (px !== h0) for (const row of rowsFor(r)) actions.resizeRow(row, px);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  function startResize(e: ReactMouseEvent, c: number) {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    const w0 = colW(c);
    let px = w0;
    const onMove = (ev: MouseEvent) => {
      // The pointer moves in screen pixels; widths are kept at 100 %.
      px = Math.max(24, Math.round(w0 + css(ev.clientX - x0) / zoom));
      setResizing({ c, px });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setResizing(null);
      if (px !== w0) actions.resizeColumn(c, px);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  const cols = Array.from({ length: sheet.cols }, (_, c) => c);
  const rows = Array.from({ length: sheet.rows }, (_, r) => r);
  // Drawn: the rows in view, the frozen ones, the active one (it may hold the editor) and the
  // first row of a merged block that reaches into view.
  const drawn = new Set<number>();
  for (let r = win.from; r <= Math.min(win.to, sheet.rows - 1); r++) drawn.add(r);
  for (let r = 0; r < Math.min(layout.frozen?.rows ?? 0, sheet.rows); r++) drawn.add(r);
  if (ar < sheet.rows) drawn.add(ar);
  for (const m of merges) if (m.r0 < win.from && m.r1 >= win.from) drawn.add(m.r0);
  const drawnRows = [...drawn].sort((a, b) => a - b);
  // The same across: the columns in view, the frozen ones, the active one and the first column of a merged block that reaches into view.
  const drawnC = new Set<number>();
  for (let c = colWin.from; c <= Math.min(colWin.to, sheet.cols - 1); c++) drawnC.add(c);
  for (let c = 0; c < Math.min(layout.frozen?.cols ?? 0, sheet.cols); c++) drawnC.add(c);
  if (ac < sheet.cols) drawnC.add(ac);
  for (const m of merges) if (m.c0 < colWin.from && m.c1 >= colWin.from) drawnC.add(m.c0);
  const drawnCols = [...drawnC].sort((a, b) => a - b);
  const rowOffset = show.colHeads ? 2 : 1; // CSS grid lines are 1-based; headers take the first track
  const colOffset = show.rowHeads ? 2 : 1;

  // Frozen panes: those rows/columns stick while the rest scrolls.
  const frozen = layout.frozen ?? { rows: 0, cols: 0 };
  const stickTop: number[] = [];
  for (let r = 0, y = show.colHeads ? HEAD_H + gap : 0; r < frozen.rows; r++) {
    stickTop.push(y);
    y += rowH(r) + gap;
  }
  const stickLeft: number[] = [];
  for (let c = 0, x = show.rowHeads ? HEAD_W + gap : 0; c < frozen.cols; c++) {
    stickLeft.push(x);
    x += colW(c) + gap;
  }

  return (
    <div
      ref={scrollRef}
      className="grid-scroll"
      tabIndex={0}
      role="grid"
      aria-label={`Hoja ${sheet.name}`}
      aria-rowcount={sheet.rows}
      aria-colcount={sheet.cols}
      onKeyDown={onKeyDown}
      onMouseLeave={() => onHoverCell?.(null, null)}
      onScroll={() => {
        onHoverCell?.(null, null);
        measure();
      }}
      onCopy={(e) => { if (!editing) { e.preventDefault(); e.clipboardData.setData('text/plain', onCopy(false)); } }}
      onCut={(e) => { if (!editing) { e.preventDefault(); e.clipboardData.setData('text/plain', onCopy(true)); } }}
      onPaste={(e) => { if (!editing) { e.preventDefault(); onPaste(e.clipboardData.getData('text/plain'), pasteValues.current); pasteValues.current = false; } }}
    >
      <div
        className="grid"
        style={{
          ...(zoom !== 1 ? { zoom } : {}),
          gap,
          ...(baseFont
            ? ({ '--cell-font': fontStack(baseFont.name), '--cell-size': `${Math.round((baseFont.size * 13) / 11)}px` } as CSSProperties)
            : {}),
          gridTemplateColumns: `${show.rowHeads ? `${HEAD_W}px ` : ''}${cols.map((c) => `${colW(c)}px`).join(' ')}`,
          gridTemplateRows: `${show.colHeads ? `${HEAD_H}px ` : ''}${rows.map((r) => `${rowH(r)}px`).join(' ')}`,
        }}
      >
        {show.colHeads && (
          <div className="grid-row" role="row">
            {show.rowHeads && <div className="corner" style={{ gridRow: 1, gridColumn: 1 }} />}
            {drawnCols.map((c) =>
              hiddenCols.has(c) ? null : (
                <div
                  key={c}
                  role="columnheader"
                  onMouseDown={(e) => headerDown(e, 'col', c)}
                  onMouseEnter={() => headerEnter('col', c)}
                  onContextMenu={(e) => headerMenu(e, 'col', c)}
                  className={`col-head${colsOn.has(c) ? ' on' : ''}`}
                  style={{ gridRow: 1, gridColumn: c + colOffset, ...(c < frozen.cols ? { left: stickLeft[c], zIndex: 7 } : {}) }}
                >
                  {colName(c)}
                  {resizing?.c === c && <span className="size-tip" role="status">Ancho: {((resizing.px - 5) / 7).toLocaleString('es-AR', { maximumFractionDigits: 2 })} ({resizing.px} píxeles)</span>}
                  <span className="col-resize" aria-hidden="true" title="Arrastrá para cambiar el ancho; doble clic lo ajusta al contenido" onMouseDown={(e) => startResize(e, c)} onDoubleClick={(e) => { e.stopPropagation(); autofit(c); }} />
                </div>
              ),
            )}
          </div>
        )}
        {drawnRows.map((r) =>
          hiddenRows.has(r) ? null : (
            <div key={r} className="grid-row" role="row">
              {show.rowHeads && (
                <div
                  role="rowheader"
                  onMouseDown={(e) => headerDown(e, 'row', r)}
                  onMouseEnter={() => headerEnter('row', r)}
                  onContextMenu={(e) => headerMenu(e, 'row', r)}
                  className={`row-head${rowsOn.has(r) ? ' on' : ''}${filteredBand && r > filteredBand.r0 && r <= filteredBand.r1 ? ' af-row' : ''}`}
                  style={{ gridRow: r + rowOffset, gridColumn: 1, ...(r < frozen.rows ? { top: stickTop[r], zIndex: 7 } : {}) }}
                >
                  {r + 1}
                  {rowResizing?.r === r && <span className="size-tip row" role="status">Alto: {(rowResizing.px * 0.75).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ({rowResizing.px} píxeles)</span>}
                  <span className="row-resize" aria-hidden="true" title="Arrastrá para cambiar el alto; doble clic lo ajusta al contenido" onMouseDown={(e) => startRowResize(e, r)} onDoubleClick={(e) => { e.stopPropagation(); autofitRow(r); }} />
                </div>
              )}
              {drawnCols.map((c) => {
                if (hiddenCols.has(c)) return null;
                const merge = mergeAt(r, c);
                if (merge && (merge.r0 !== r || merge.c0 !== c)) return null;
                const key = toKey(r, c);
                const cell = sheet.cells[key];
                const active = r === ar && c === ac;
                const v = values[key] ?? null;
                // A merged block is drawn as one cell, with the outline gathered from its edges.
                const fmt = merge && cell ? { ...cell.fmt, border: mergedBorder(sheet, merge) } : cell?.fmt;
                // A number with a unit shows it after, in its own colour; the number fits in what's left.
                // A unit only read from the column's header isn't repeated in each cell: the header says it.
                const unitOf = typeof v === 'number' && !show.formulas ? units?.units[key] : undefined;
                const unit = unitOf && !unitOf.fromHeader ? unitOf.label : undefined;
                const unitIssue = units?.issues[key];
                const width = (merge ? spanWidth(merge) : colW(c)) - (unit ? unit.length * 7 + 6 : 0);
                const text = show.formulas && cell?.raw.startsWith('=') ? cell.raw : cellText(v, fmt, width, cell?.raw ? cell.raw.startsWith('=') : v != null);
                const cls = ['cell'];
                // A result longer than its column ends in «…»; the whole value shows on hover (and in the formula bar).
                const cut = !show.formulas && !cell?.rich && (typeof v === 'number' || !cell?.raw || cell.raw.startsWith('=')) && mightNotFit(text, width, fmt?.fontSize);
                if (cut) cls.push('cut');
                if (fmt?.tint && fmt.tint !== 'none' && !fmt.fill) cls.push(`tint-${fmt.tint}`);
                if (typeof v === 'number') cls.push('num');
                if (isError(v)) cls.push('err');
                if ((inRect(rect, r, c) && !(rect.r0 === rect.r1 && rect.c0 === rect.c1 && !extra.length)) || inExtra(r, c)) cls.push('in-sel');
                if (active) cls.push(editing ? 'active editing' : 'active');
                if (approx.has(key)) cls.push('approx');
                if (calcNotes?.[key]) cls.push('calc-note');
                const from = outside?.get(key);
                if (from) cls.push('outside');
                if (unitIssue) cls.push('unit-issue');
                const sl = sliders?.[key];
                // In a narrow column the play button would cover the number: played from the panel instead.
                const slWide = !!sl && (merge ? spanWidth(merge) : colW(c)) >= 64;
                if (sl) cls.push('slider', ...(sl.playing ? ['playing'] : []), ...(slWide ? [] : ['narrow']));
                if (marks?.has(key)) cls.push('nt-mark');
                if (breaks?.has(key)) cls.push('nt-break');
                const ruleWhy = cell?.validation ? breaksRule(cell.validation, v) : null;
                if (ruleWhy) cls.push('rule-bad');
                const pv = pivots?.get(key);
                if (pv) cls.push(`pv-${pv}`);
                const ctx = context?.get(key);
                if (ctx?.flag) cls.push('ctx-flag', `ctx-${ctx.flag}`);
                const light = lights?.get(key);
                if (light) cls.push('sem-cell', `sem-${light.light}`);
                if (cell?.link) cls.push('link');
                const dataBar = bars.get(key);
                if (dataBar) cls.push('has-bar');
                const spark = sparks.get(key);
                if (spark) cls.push('has-spark');
                const filterHead = !!autoFilter && r === autoFilter.ref.r0 && c >= autoFilter.ref.c0 && c <= autoFilter.ref.c1;
                if (filterHead) cls.push('af-head');
                const ex = exercise?.[key];
                if (ex) cls.push('ex-answer', `ex-${ex.state}`);
                const peer = peerAt.get(key);
                const sticky: CSSProperties = {};
                if (r < frozen.rows) sticky.top = stickTop[r];
                if (c < frozen.cols) sticky.left = stickLeft[c];
                if (r < frozen.rows || c < frozen.cols) {
                  sticky.position = 'sticky';
                  sticky.zIndex = r < frozen.rows && c < frozen.cols ? 3 : 2;
                }
                const shadows = [
                  peer && !active ? `inset 0 0 0 2px ${peer.color}` : '',
                  sticky.position ? `0 0 0 ${gap}px var(--well)` : '',
                ].filter(Boolean);
                const title = [
                  cut ? text : '',
                  isError(v) ? errorHelp(v.error) : '',
                  approx.has(key) ? 'Cells todavía no calcula esta fórmula: muestra el último resultado guardado por Excel o Google Sheets.' : '',
                  calcNotes?.[key] ? `⚠ ${calcNotes[key]}` : '',
                  from ?? '',
                  cell?.note ?? '',
                  cell?.link ? `${cell.link} (Ctrl+clic para abrir)` : '',
                  unitIssue ? `⚠ Unidades: ${unitIssue}` : '',
                  ctx?.why ? `⚠ ${ctx.why}` : '',
                  ruleWhy ? `⚠ Validación: ${ruleWhy}` : '',
                  light?.why.length ? `Semáforo: ${light.why.join(' · ')}` : '',
                  typeof v === 'number' && units?.units[key] ? plainerOf(v, units.units[key]) : '',
                  ex?.state === 'wrong' ? `Todavía no${ex.hint ? `. Pista: ${ex.hint}` : ''}` : ex?.state === 'right' ? 'Correcta' : ex ? 'Celda de respuesta' : '',
                ].filter(Boolean).join('\n');
                return (
                  <div
                    key={c}
                    role="gridcell"
                    aria-selected={inRect(rect, r, c) || inExtra(r, c)}
                    data-key={key}
                    className={cls.join(' ')}
                    style={{
                      width: 'auto',
                      height: 'auto',
                      gridRow: merge ? `${r + rowOffset} / span ${merge.r1 - merge.r0 + 1}` : r + rowOffset,
                      gridColumn: merge ? `${c + colOffset} / span ${merge.c1 - merge.c0 + 1}` : c + colOffset,
                      ...cellLook(v, fmt, theme),
                      // Conditional formatting; a color scale leaves a cell with its own fill alone (a car drawn in a flow field).
                      ...lookStyle(looks.get(key), !!fmt?.fill),
                      // The heat of the context is laid over the cell's own color.
                      ...(ctx?.heat !== undefined && !active ? { backgroundImage: `linear-gradient(${heatColor(ctx.heat, theme === 'dark' ? 0.5 : 0.55)}, ${heatColor(ctx.heat, theme === 'dark' ? 0.5 : 0.55)})` } : {}),
                      ...sticky,
                      ...(shadows.length && !active ? { boxShadow: shadows.join(', ') } : {}),
                    }}
                    title={title || undefined}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (editing) return;
                      // A right click outside the selection selects that cell first, as in Excel.
                      if (!inRect(rect, r, c)) actions.select({ anchor: { r, c }, focus: { r, c } });
                      actions.contextMenu(e.clientX, e.clientY, 'cell');
                    }}
                    onMouseDown={(e) => {
                      if (e.button !== 0) return;
                      if (cell?.link && (e.ctrlKey || e.metaKey)) {
                        openLink(cell.link);
                        return;
                      }
                      if (editing) {
                        // Typing a formula: a click writes the cell's address. Otherwise it saves
                        // the edit and selects the clicked cell.
                        e.preventDefault();
                        if (active) return;
                        if (editor.current?.pointing()) {
                          // Shift + click stretches the address pointed before; a drag stretches it too.
                          const from = e.shiftKey ? editor.current.pointAnchor() : null;
                          editor.current.point(from ?? { r, c }, { r, c });
                          pointDrag.current = from ?? { r, c };
                          followPointer();
                          return;
                        }
                        editor.current?.commit('none');
                      }
                      dragging.current = true;
                      followPointer();
                      // Ctrl (⌘ on a Mac) + click keeps what was selected and starts another block;
                      // on a cell already selected it takes that cell out (as in Excel 365).
                      const ctrl = (e.ctrlKey || e.metaKey) && !editing;
                      const shift = e.shiftKey || extendMode;
                      if (ctrl && !shift && isSelected(sel, { r, c }) && (blocks.length > 1 || rect.r0 !== rect.r1 || rect.c0 !== rect.c1)) {
                        dragging.current = false;
                        actions.select(removeCell(sel, { r, c }));
                      } else if ((ctrl || selMode === 'add') && !shift && !editing) actions.select(addBlock(sel, { r, c }));
                      else actions.select(moveTo({ r, c }, shift));
                    }}
                    onMouseEnter={(e) => {
                      onHoverCell?.(key, e.currentTarget.getBoundingClientRect());
                      // The button was let go where the page couldn't hear it: that drag is over, not still growing.
                      if ((e.buttons & 1) === 0 && (dragging.current || pointDrag.current || moving.current)) {
                        stopEdges();
                        dragging.current = false;
                        pointDrag.current = null;
                        if (moving.current) {
                          moving.current = null;
                          setDropAt(null);
                          document.body.classList.remove('moving');
                        }
                        return;
                      }
                      dragOver(r, c);
                    }}
                    onDoubleClick={(e) => {
                      const g = groupAt(layout.groups, r, c);
                      if (g && g.id !== openGroup) return actions.groupMenu(g, e.clientX, e.clientY);
                      typed.current = false;
                      actions.startEdit();
                    }}
                  >
                    {active && editing ? (
                      <CellEditor
                        initial={editing.initial}
                        options={cell?.validation?.list ?? null}
                        at={{ r, c }}
                        size={{ rows: sheet.rows, cols: sheet.cols }}
                        commitEdit={actions.commitEdit}
                        cancelEdit={actions.cancelEdit}
                        api={editor}
                        typed={typed.current}
                        onText={onEditText}
                        initialPoint={editing.point}
                      />
                    ) : cell?.rich && !show.formulas ? (
                      <span>
                        {cell.rich.map((run, i) => (
                          <span key={i} style={richRunLook(run, fmt, theme)}>
                            {run.text}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <>
                        {cut ? <span className="cell-cut">{text}</span> : text}
                        {unit && <span className="cell-unit">{unit}</span>}
                      </>
                    )}
                    {sl && (
                      <>
                        {/* While it plays, a band crosses the cell from the minimum to the maximum. */}
                        {sl.playing && <span className="slider-run" style={{ width: `${sl.pos * 100}%` }} aria-hidden="true" />}
                        <span className="slider-frame" aria-hidden="true" />
                        {slWide && <button
                          type="button"
                          className="slider-play"
                          aria-label={sl.playing ? `Pausar el deslizador ${key}` : `Reproducir el deslizador ${key}`}
                          title={sl.playing ? 'Pausar (el valor queda donde está)' : 'Reproducir el deslizador'}
                          onMouseDown={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            actions.toggleSlider(key);
                          }}
                        >
                          {sl.playing ? <PauseIcon /> : <PlayMark />}
                        </button>}
                      </>
                    )}
                    {dataBar && (
                      <span
                        className="databar"
                        style={{
                          left: `calc(${dataBar.left * 100}% + 2px)`,
                          width: `calc(${dataBar.width * 100}% - 4px)`,
                          // Light enough that the number on top still reads (an 80 % bar hid it).
                          background: `linear-gradient(${dataBar.negative ? 270 : 90}deg, ${dataBar.color}77, ${dataBar.color}22)`,
                        }}
                      />
                    )}
                    {spark && <Sparkline xs={spark.xs} group={spark.group} label={spark.label} />}
                    {filterHead && autoFilter && (
                      <button
                        type="button"
                        className={columnActive(autoFilter, c) ? 'af-btn on' : 'af-btn'}
                        aria-label={`Filtro de ${text || `la columna ${colName(c)}`}${columnActive(autoFilter, c) ? ' (filtrando)' : ''}`}
                        aria-haspopup="dialog"
                        title={columnActive(autoFilter, c) ? 'Esta columna filtra filas' : 'Ordenar o filtrar por esta columna'}
                        onMouseDown={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          const b = e.currentTarget.getBoundingClientRect();
                          setFilterOpen((o) => (o?.c === c ? null : { c, x: b.left, y: b.bottom + 4 }));
                        }}
                      >
                        {columnActive(autoFilter, c) ? <FunnelMark /> : <span className="af-caret" aria-hidden="true" />}
                      </button>
                    )}
                    {cell?.note && <span className="note-mark" aria-label="Tiene una nota" />}
                    {peer && (
                      <span className="peer-tag" style={{ background: peer.color }}>
                        {peer.name}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ),
        )}
        {matrices.map((m) => (
          <div
            key={`${m.r0}:${m.c0}:${m.r1}:${m.c1}`}
            className={`matrix-mark mm-${m.color}${m.spilled ? ' spilled' : ''}`}
            aria-hidden="true"
            style={{ gridRow: `${m.r0 + rowOffset} / ${m.r1 + rowOffset + 1}`, gridColumn: `${m.c0 + colOffset} / ${m.c1 + colOffset + 1}` }}
          >
            {m.label && (
              <span className="matrix-tag" data-tip={matrixTip(m, `${toKey(m.r0, m.c0)}:${toKey(m.r1, m.c1)}`)} data-tip-delay={BADGE_TIP_MS}>
                {m.label}
              </span>
            )}
          </div>
        ))}
        {(blocks.length > 1 || rect.r0 !== rect.r1 || rect.c0 !== rect.c1) &&
          blocks.map((b, i) => (
            <div
              key={`frame-${i}`}
              className={`sel-frame${i === blocks.length - 1 ? ' current' : ''}`}
              aria-hidden="true"
              style={{ gridRow: `${b.r0 + rowOffset} / ${b.r1 + rowOffset + 1}`, gridColumn: `${b.c0 + colOffset} / ${b.c1 + colOffset + 1}` }}
            />
          ))}
        {!editing && activeOutline()}
        <GridFrames frames={frames} rows={sheet.rows} cols={sheet.cols} rowOffset={rowOffset} colOffset={colOffset} />
        {!editing && (
          <div className="move-edges" style={{ gridRow: `${rect.r0 + rowOffset} / ${rect.r1 + rowOffset + 1}`, gridColumn: `${rect.c0 + colOffset} / ${rect.c1 + colOffset + 1}` }}>
            {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
              <div
                key={side}
                className={`move-edge move-${side}`}
                title="Arrastrá el borde para mover las celdas (las fórmulas que las usan las siguen)"
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  // The cell under the border where it was grabbed (the block keeps it under the pointer).
                  const under = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el instanceof HTMLElement && el.dataset.key);
                  const at = under instanceof HTMLElement && under.dataset.key ? parseKey(under.dataset.key) : { r: rect.r0, c: rect.c0 };
                  e.preventDefault();
                  e.stopPropagation();
                  followPointer();
                  moving.current = { src: rect, grab: { r: Math.min(rect.r1, Math.max(rect.r0, at.r)), c: Math.min(rect.c1, Math.max(rect.c0, at.c)) } };
                  document.body.classList.add('moving');
                  setDropAt(rect);
                }}
              />
            ))}
          </div>
        )}
        {!editing &&
          (['start', 'end'] as const).map((which) => (
            <div
              key={which}
              className={`sel-knob knob-${which}${which === 'start' && (rect.r0 === 0 || rect.c0 === 0) ? ' knob-inside' : ''}`}
              aria-hidden="true"
              style={{ gridRow: (which === 'start' ? rect.r0 : rect.r1) + rowOffset, gridColumn: (which === 'start' ? rect.c0 : rect.c1) + colOffset }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                knob.current = which === 'start' ? { r: rect.r1, c: rect.c1 } : { r: rect.r0, c: rect.c0 };
              }}
              onPointerMove={(e) => {
                if (!knob.current) return;
                const under = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el instanceof HTMLElement && el.dataset.key);
                if (under instanceof HTMLElement && under.dataset.key) actions.select({ anchor: knob.current, focus: parseKey(under.dataset.key) });
              }}
              onPointerUp={() => (knob.current = null)}
              onPointerCancel={() => (knob.current = null)}
            />
          ))}
        {dropAt && (
          <div className="fill-outline move-outline" aria-hidden="true" style={{ gridRow: `${dropAt.r0 + rowOffset} / ${dropAt.r1 + rowOffset + 1}`, gridColumn: `${dropAt.c0 + colOffset} / ${dropAt.c1 + colOffset + 1}` }} />
        )}
        {!editing && (
          <div
            className="fill-handle"
            role="button"
            aria-label="Rellenar: arrastrá para copiar a las celdas de al lado; doble clic rellena hasta el final de los datos"
            title="Arrastrá para rellenar (copia las fórmulas, cada una ajustada a su lugar, y sigue las series de números) · doble clic: hasta el final de los datos de al lado"
            // At the selection's bottom-right corner: a small square with a mouse, a folded corner inside it with a finger.
            style={{ gridRow: rect.r1 + rowOffset, gridColumn: rect.c1 + colOffset }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              filling.current = rect;
              document.body.classList.add('filling');
              setFillTo(rect);
              if (e.pointerType === 'mouse') followPointer();
            }}
            onPointerMove={(e) => {
              if (!filling.current) return;
              const under = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el instanceof HTMLElement && el.dataset.key);
              if (under instanceof HTMLElement && under.dataset.key) {
                const p = parseKey(under.dataset.key);
                setFillTo(fillTarget(filling.current, p.r, p.c));
              }
            }}
            onPointerUp={() => {
              stopEdges();
              finishFill();
            }}
            onPointerCancel={() => {
              stopEdges();
              filling.current = null;
              setFillTo(null);
              document.body.classList.remove('filling');
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              fillToEnd();
            }}
          >
            <span aria-hidden="true">+</span>
          </div>
        )}
        {fillMenu && !editing && !fillTo && (
          <FillOptions mode={fillMenu.mode} choose={fillMenu.choose} style={{ gridRow: fillMenu.dest.r1 + rowOffset, gridColumn: fillMenu.dest.c1 + colOffset }} />
        )}
        {selectionBadge()}
        {fillTo && (
          <div className="fill-outline" aria-hidden="true" style={{ gridRow: `${fillTo.r0 + rowOffset} / ${fillTo.r1 + rowOffset + 1}`, gridColumn: `${fillTo.c0 + colOffset} / ${fillTo.c1 + colOffset + 1}` }} />
        )}
        {(layout.groups ?? []).map((g) => (
          <div
            key={g.id}
            className={`group-outline${g.id === openGroup ? ' open' : ''}`}
            aria-hidden="true"
            style={{ gridRow: `${g.rect.r0 + rowOffset} / ${g.rect.r1 + rowOffset + 1}`, gridColumn: `${g.rect.c0 + colOffset} / ${g.rect.c1 + colOffset + 1}` }}
          >
            <span className="group-tag">
              {g.id === openGroup ? '✎' : <LockIcon />} {g.name}
            </span>
          </div>
        ))}
        {overlay?.({ colLefts, rowTops, zoom })}
        {spill && (
          <div
            className="spill-outline"
            aria-hidden="true"
            style={{ gridRow: `${spill.r0 + rowOffset} / ${spill.r1 + rowOffset + 1}`, gridColumn: `${spill.c0 + colOffset} / ${spill.c1 + colOffset + 1}` }}
          />
        )}
      </div>
      <div className="grid-more">
        {sheet.rows < SHEET_LIMITS.rows && (
          <button type="button" className="pill" onClick={actions.addRows}>
            + 50 filas
          </button>
        )}
        {sheet.cols < SHEET_LIMITS.cols && (
          <button type="button" className="pill" onClick={actions.addCols}>
            + 10 columnas
          </button>
        )}
      </div>
      {filterOpen && autoFilter && (
        <FilterMenu
          sheet={sheet}
          values={values}
          filter={autoFilter}
          c={filterOpen.c}
          x={filterOpen.x}
          y={filterOpen.y}
          apply={(hide) => actions.setFilter(withColumn(autoFilter, filterOpen.c, hide))}
          sort={(desc) => {
            const ext = filterExtent(sheet, values, autoFilter);
            if (ext.r1 > ext.r0) actions.sortRows({ ...ext, r0: ext.r0 + 1 }, filterOpen.c, desc);
          }}
          onClose={closeFilter}
        />
      )}
    </div>
  );
}

/** A funnel: this column filters rows. */
function FunnelMark() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M0.5 1 H9.5 L6 5.2 V9 L4 8 V5.2 Z" fill="currentColor" />
    </svg>
  );
}

function errorHelp(code: string): string {
  switch (code) {
    case '#DIV/0!': return 'División por cero';
    case '#CIRC!': return 'Referencia circular: la fórmula depende de sí misma';
    case '#REF!': return 'Referencia inválida (¿existe esa hoja?)';
    case '#NAME?': return 'Nombre de función desconocido';
    case '#VALUE!': return 'Tipo de valor incorrecto';
    case '#ERROR!': return 'No se pudo leer la fórmula';
    case '#SPILL!': return 'Desborde bloqueado: la fórmula devuelve una matriz y alguna celda donde tiene que escribirse no está vacía. Vaciala para ver la matriz.';
    case '#N/A': return 'No disponible (por ejemplo, matrices de tamaños distintos)';
    case '#CARGANDO': return 'Trayendo el valor de internet (COTIZACION)';
    default: return code;
  }
}

/** A small padlock: a closed group. */
function LockIcon() {
  return (
    <svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true">
      <rect x="0.5" y="4.5" width="8" height="5" rx="1" fill="currentColor" />
      <path d="M2.2 4.5 V3 a2.3 2.3 0 0 1 4.6 0 V4.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

/** "= 54 MPa" for a value in a compound unit (see units.ts plainer). */
function plainerOf(v: number, u: Unit): string {
  const p = plainer(v, u);
  return p ? `= ${p}` : '';
}

function PlayMark() {
  return (
    <svg width="8" height="10" viewBox="0 0 8 10" aria-hidden="true">
      <path d="M0.5 0.5 L7.5 5 L0.5 9.5 Z" fill="currentColor" />
    </svg>
  );
}
function PauseIcon() {
  return (
    <svg width="8" height="10" viewBox="0 0 8 10" aria-hidden="true">
      <rect x="0.5" y="0.5" width="2.5" height="9" fill="currentColor" />
      <rect x="5" y="0.5" width="2.5" height="9" fill="currentColor" />
    </svg>
  );
}

/** The CSS a conditional format puts on a cell. */
function lookStyle(look: Look | undefined, ownFill: boolean): CSSProperties | undefined {
  if (!look || (look.scale && ownFill)) return undefined;
  return {
    ...(look.background ? { background: look.background } : {}),
    ...(look.color ? { color: look.color } : {}),
    ...(look.bold ? { fontWeight: 700 } : {}),
    ...(look.italic ? { fontStyle: 'italic' } : {}),
    ...(look.strike ? { textDecoration: 'line-through' } : {}),
  };
}

/** Whether a value written in a cell might be wider than it (a rough measure: the «…» only shows when it is). */
export function mightNotFit(text: string, width: number, size?: number): boolean {
  return text.length * (size ?? 13) * 0.62 > width - 8;
}
