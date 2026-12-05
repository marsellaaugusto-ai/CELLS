// The font library for cells. Fonts come from Google Fonts, loaded only when used.
// Office fonts keep their own name (that's what goes back to Excel) and are drawn with a free
// font of the same measurements, so text takes the same space as in Excel on any computer.

export interface FontChoice {
  /** The name stored in the cell and written to .xlsx. */
  family: string;
  /** The Google Fonts family that draws it, when it isn't the same. */
  web?: string;
  group: 'Office' | 'Sin serifa' | 'Con serifa' | 'Monoespaciada';
}

export const FONTS: FontChoice[] = [
  { family: 'Calibri', web: 'Carlito', group: 'Office' },
  { family: 'Arial', web: 'Arimo', group: 'Office' },
  { family: 'Times New Roman', web: 'Tinos', group: 'Office' },
  { family: 'Cambria', web: 'Caladea', group: 'Office' },
  { family: 'Courier New', web: 'Cousine', group: 'Office' },
  { family: 'IBM Plex Sans', group: 'Sin serifa' },
  { family: 'Inter', group: 'Sin serifa' },
  { family: 'Roboto', group: 'Sin serifa' },
  { family: 'Open Sans', group: 'Sin serifa' },
  { family: 'Lato', group: 'Sin serifa' },
  { family: 'Source Sans 3', group: 'Sin serifa' },
  { family: 'Noto Sans', group: 'Sin serifa' },
  { family: 'Work Sans', group: 'Sin serifa' },
  { family: 'Nunito Sans', group: 'Sin serifa' },
  { family: 'Atkinson Hyperlegible', group: 'Sin serifa' },
  { family: 'Source Serif 4', group: 'Con serifa' },
  { family: 'Merriweather', group: 'Con serifa' },
  { family: 'Lora', group: 'Con serifa' },
  { family: 'IBM Plex Mono', group: 'Monoespaciada' },
  { family: 'JetBrains Mono', group: 'Monoespaciada' },
  { family: 'Roboto Mono', group: 'Monoespaciada' },
  { family: 'Source Code Pro', group: 'Monoespaciada' },
];

export const FONT_GROUPS = ['Office', 'Sin serifa', 'Con serifa', 'Monoespaciada'] as const;

// Other common Office fonts a file may bring, drawn with the closest free match.
const LOOKALIKES: Record<string, string> = {
  calibri: 'Carlito',
  arial: 'Arimo',
  helvetica: 'Arimo',
  'times new roman': 'Tinos',
  times: 'Tinos',
  cambria: 'Caladea',
  'courier new': 'Cousine',
  courier: 'Cousine',
  'segoe ui': 'Noto Sans',
  tahoma: 'Noto Sans',
  verdana: 'Noto Sans',
  aptos: 'Inter',
  'lucida console': 'Cousine',
  consolas: 'Source Code Pro',
};

const WEB = new Set(FONTS.map((f) => f.web ?? f.family));

/** The Google Fonts family that draws `family`, or null when there's none to load. */
export function webFamily(family: string): string | null {
  const known = FONTS.find((f) => f.family.toLowerCase() === family.toLowerCase());
  if (known) return known.web ?? known.family;
  return LOOKALIKES[family.toLowerCase()] ?? (WEB.has(family) ? family : null);
}

/** CSS font-family list for a cell: the font's own name first (if the computer has it), then its free match. */
export function fontStack(family: string): string {
  const web = webFamily(family);
  return [`'${family}'`, web && web !== family ? `'${web}'` : '', 'var(--sans)'].filter(Boolean).join(', ');
}

const loaded = new Set<string>();

/** Adds the Google Fonts stylesheet for `family` once (no-op for fonts it doesn't serve). */
export function ensureFont(family: string) {
  const web = webFamily(family);
  if (!web || loaded.has(web) || typeof document === 'undefined') return;
  loaded.add(web);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${web.replace(/ /g, '+')}:ital,wght@0,400;0,700;1,400;1,700&display=swap`;
  document.head.appendChild(link);
}
