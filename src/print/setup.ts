import type { SheetLayout } from '../model/types';

// The page setup of a sheet, in Excel's own shape (as exceljs reads and writes it), so whatever
// is set here travels to Excel and back: paper, orientation, margins in inches, scale or "fit to",
// print area, rows repeated at the top, gridlines, row and column headings.

export interface Margins {
  left: number;
  right: number;
  top: number;
  bottom: number;
  header: number;
  footer: number;
}

export interface PageSetup {
  /** Excel's paper codes: 9 A4, 1 Carta, 5 Oficio (Legal), 8 A3. */
  paperSize?: number;
  orientation?: 'portrait' | 'landscape';
  margins?: Margins;
  /** Percent, 10–400 (when not fitting to pages). */
  scale?: number;
  fitToPage?: boolean;
  /** Pages wide and tall when fitting (0: as many as needed). */
  fitToWidth?: number;
  fitToHeight?: number;
  /** "A1:G40"; empty: everything used. */
  printArea?: string;
  /** "1:2": rows repeated at the top of each page. */
  printTitlesRow?: string;
  /** "A:A": columns repeated at the left of each page. */
  printTitlesColumn?: string;
  showGridLines?: boolean;
  showRowColHeaders?: boolean;
  horizontalCentered?: boolean;
  verticalCentered?: boolean;
  /** 'downThenOver' (Excel's default) or 'overThenDown'. */
  pageOrder?: 'downThenOver' | 'overThenDown';
  firstPageNumber?: number;
}

/** Excel's header and footer: "&L…&C…&R…" with codes like &P (page) and &N (pages). */
export interface HeaderFooter {
  oddHeader?: string;
  oddFooter?: string;
}

export interface Paper {
  code: number;
  name: string;
  /** Inches, portrait. */
  w: number;
  h: number;
  /** For CSS @page. */
  css: string;
}

export const PAPERS: Paper[] = [
  { code: 9, name: 'A4', w: 210 / 25.4, h: 297 / 25.4, css: 'A4' },
  { code: 1, name: 'Carta', w: 8.5, h: 11, css: 'letter' },
  { code: 5, name: 'Oficio', w: 8.5, h: 14, css: 'legal' },
  { code: 8, name: 'A3', w: 297 / 25.4, h: 420 / 25.4, css: 'A3' },
];

/** Excel's three margin presets, in inches. */
export const MARGIN_PRESETS: { id: string; name: string; m: Margins }[] = [
  { id: 'normal', name: 'Normales', m: { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 } },
  { id: 'wide', name: 'Anchos', m: { left: 1, right: 1, top: 1, bottom: 1, header: 0.5, footer: 0.5 } },
  { id: 'narrow', name: 'Estrechos', m: { left: 0.25, right: 0.25, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 } },
];

export interface Setup {
  paper: Paper;
  landscape: boolean;
  margins: Margins;
  /** Fit to pages wide × tall (0: any), or null for a fixed scale. */
  fit: { w: number; h: number } | null;
  scale: number;
  area: string;
  titleRows: string;
  titleCols: string;
  gridLines: boolean;
  headings: boolean;
  centerH: boolean;
  centerV: boolean;
  downFirst: boolean;
  firstPage: number;
  header: string;
  footer: string;
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** The setup with Excel's defaults filled in; a page number at the foot when there is no footer. */
export function readSetup(layout: SheetLayout | undefined): Setup {
  const p = (layout?.pageSetup ?? {}) as PageSetup;
  const hf = layout?.headerFooter ?? {};
  const m = { ...MARGIN_PRESETS[0].m, ...(p.margins ?? {}) };
  return {
    paper: PAPERS.find((x) => x.code === p.paperSize) ?? PAPERS[0],
    landscape: p.orientation === 'landscape',
    margins: m,
    fit: p.fitToPage ? { w: Math.max(0, num(p.fitToWidth, 1)), h: Math.max(0, num(p.fitToHeight, 1)) } : null,
    scale: Math.min(400, Math.max(10, num(p.scale, 100))),
    area: p.printArea ?? '',
    titleRows: p.printTitlesRow ?? '',
    titleCols: p.printTitlesColumn ?? '',
    gridLines: !!p.showGridLines,
    headings: !!p.showRowColHeaders,
    centerH: !!p.horizontalCentered,
    centerV: !!p.verticalCentered,
    downFirst: p.pageOrder !== 'overThenDown',
    firstPage: Math.max(1, num(p.firstPageNumber, 1)),
    header: hf.oddHeader ?? '',
    footer: hf.oddFooter ?? '',
  };
}

/** The layout patch that stores a change (keeping the Excel keys Cells doesn't use). */
export function setupPatch(layout: SheetLayout | undefined, change: Partial<PageSetup>, hf?: Partial<HeaderFooter>): Pick<SheetLayout, 'pageSetup' | 'headerFooter'> {
  const pageSetup = { ...(layout?.pageSetup ?? {}), ...change } as Record<string, unknown>;
  for (const k of Object.keys(pageSetup)) if (pageSetup[k] === undefined || pageSetup[k] === '') delete pageSetup[k];
  const out: Pick<SheetLayout, 'pageSetup' | 'headerFooter'> = { pageSetup };
  if (hf) {
    const next = { ...(layout?.headerFooter ?? {}), ...hf };
    for (const k of Object.keys(next) as (keyof HeaderFooter)[]) if (!next[k]) delete next[k];
    out.headerFooter = Object.keys(next).length ? next : undefined;
  }
  return out;
}
