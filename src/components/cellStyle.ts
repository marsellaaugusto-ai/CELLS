import type { CSSProperties } from 'react';
import type { BorderSide, CellFormat, RichRun, Value } from '../model/types';
import { alignFor, codeColor } from '../engine/format';
import { fontStack } from '../model/fonts';

// How a cell's format is drawn on Cells' tiles (dark or light theme). The stored format is never changed:
// colors from an Excel file (made for white paper) are only adjusted on screen when they
// would be unreadable, so they go back to Excel exactly as they came.

export type ThemeName = 'dark' | 'light';

// Cell background, normal text and fallback line color for each theme.
const PALETTE = {
  dark: { tile: '#222d3a', text: '#dfe6ee', line: '#c9d2dc' },
  light: { tile: '#ffffff', text: '#1b232d', line: '#5b6675' },
} as const;

function luminance(hex: string) {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const readableOn = (bg: string) => (luminance(bg) > 0.4 ? '#1b232d' : '#ffffff');

const BORDER_WIDTH: Record<BorderSide['style'], number> = {
  hair: 1, thin: 1, medium: 2, thick: 3, double: 3, dashed: 1, dotted: 1,
  mediumDashed: 2, dashDot: 1, mediumDashDot: 2, dashDotDot: 1, mediumDashDotDot: 2, slantDashDot: 2,
};

function borderCss(b: BorderSide | undefined, bg: string, fallback: string) {
  if (!b) return undefined;
  // CSS has no dash-dot lines; those show as dashes (the stored style keeps Excel's exact one).
  const style = b.style === 'double' ? 'double' : /dot/i.test(b.style) && !/dash/i.test(b.style) ? 'dotted' : b.style === 'hair' ? 'dotted' : /dash/i.test(b.style) ? 'dashed' : 'solid';
  const color = b.color && contrast(b.color, bg) >= 2 ? b.color : fallback;
  return `${BORDER_WIDTH[b.style]}px ${style} ${color}`;
}

export function cellLook(v: Value, fmt: CellFormat | undefined, theme: ThemeName = 'dark'): CSSProperties {
  const { tile: TILE, text: TEXT, line: LINE } = PALETTE[theme];
  const align = alignFor(v, fmt);
  const s: CSSProperties = {
    justifyContent: align === 'right' ? 'flex-end' : align === 'center' || align === 'centerContinuous' ? 'center' : 'flex-start',
  };
  if (align === 'justify' || align === 'distributed') s.textAlign = 'justify';
  if (!fmt) return s;
  const bg = fmt.fill ?? TILE;
  if (fmt.fill) s.background = fmt.fill;

  const wanted = codeColor(v, fmt.numFmtCode) ?? fmt.color;
  if (fmt.fill) s.color = wanted && contrast(wanted, bg) >= 3 ? wanted : readableOn(bg);
  else if (wanted && contrast(wanted, TILE) >= 3) s.color = wanted;
  else if (wanted) s.color = TEXT;

  if (fmt.bold) s.fontWeight = 700;
  if (fmt.italic) s.fontStyle = 'italic';
  const deco = [fmt.underline && 'underline', fmt.strike && 'line-through'].filter(Boolean).join(' ');
  if (deco) s.textDecoration = deco;
  if (fmt.fontSize) s.fontSize = `${Math.round((fmt.fontSize * 13) / 11)}px`;
  if (fmt.fontFamily) s.fontFamily = fontStack(fmt.fontFamily);
  if (fmt.valign) s.alignItems = fmt.valign === 'bottom' ? 'flex-end' : fmt.valign === 'middle' ? 'center' : 'flex-start';
  if (fmt.wrap) {
    s.whiteSpace = 'normal';
    s.lineHeight = 1.25;
    s.textAlign = align === 'right' ? 'right' : align === 'center' || align === 'centerContinuous' ? 'center' : align === 'justify' || align === 'distributed' ? 'justify' : 'left';
    s.paddingTop = 4;
    s.paddingBottom = 4;
  }
  if (fmt.border) {
    s.borderTop = borderCss(fmt.border.top, bg, LINE);
    s.borderRight = borderCss(fmt.border.right, bg, LINE);
    s.borderBottom = borderCss(fmt.border.bottom, bg, LINE);
    s.borderLeft = borderCss(fmt.border.left, bg, LINE);
  }
  return s;
}

/** One piece of a mixed-format text (m², a bold word…), readable on the cell's background. */
export function richRunLook(run: RichRun, fmt: CellFormat | undefined, theme: ThemeName = 'dark'): CSSProperties {
  const s: CSSProperties = {};
  const bg = fmt?.fill ?? PALETTE[theme].tile;
  if (run.bold) s.fontWeight = 700;
  if (run.italic) s.fontStyle = 'italic';
  const deco = [run.underline && 'underline', run.strike && 'line-through'].filter(Boolean).join(' ');
  if (deco) s.textDecoration = deco;
  if (run.font) s.fontFamily = fontStack(run.font);
  if (run.size) s.fontSize = `${Math.round((run.size * 13) / 11)}px`;
  if (run.vertAlign) {
    s.verticalAlign = run.vertAlign === 'superscript' ? 'super' : 'sub';
    s.fontSize = '0.75em';
  }
  if (run.color && contrast(run.color, bg) >= 3) s.color = run.color;
  return s;
}
