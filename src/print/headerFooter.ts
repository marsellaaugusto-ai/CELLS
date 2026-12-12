// Excel's header and footer codes: "&L" "&C" "&R" start the left, center and right parts; &P is
// the page number, &N the number of pages, &A the sheet, &F the book, &D the date, &T the time,
// && an ampersand. Font codes (&"Arial,Bold", &12, &B, &I, &U) are left out of the text.

export interface Parts {
  left: string;
  center: string;
  right: string;
}

export function splitParts(code: string): Parts {
  const out: Parts = { left: '', center: '', right: '' };
  let side: keyof Parts = 'center';
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (ch === '&' && i + 1 < code.length) {
      const n = code[i + 1];
      if (n === 'L' || n === 'C' || n === 'R') {
        side = n === 'L' ? 'left' : n === 'C' ? 'center' : 'right';
        i += 2;
        continue;
      }
      if (n === '"') {
        const end = code.indexOf('"', i + 2);
        i = end < 0 ? code.length : end + 1;
        continue;
      }
      const size = /^\d+/.exec(code.slice(i + 1));
      if (size) {
        i += 1 + size[0].length;
        continue;
      }
      if ('BIUSEXYKG'.includes(n)) {
        i += n === 'K' ? 8 : 2;
        continue;
      }
      out[side] += code.slice(i, i + 2);
      i += 2;
      continue;
    }
    out[side] += ch;
    i++;
  }
  return out;
}

export interface Fill {
  page: number;
  pages: number;
  sheet: string;
  book: string;
  now: Date;
}

/** One part with its codes replaced. */
export function fillPart(text: string, f: Fill): string {
  return text.replace(/&([PNAFDTZ&])/g, (_, c: string) => {
    switch (c) {
      case 'P': return String(f.page);
      case 'N': return String(f.pages);
      case 'A': return f.sheet;
      case 'F': return f.book;
      case 'D': return f.now.toLocaleDateString('es-AR');
      case 'T': return f.now.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
      case '&': return '&';
      default: return '';
    }
  });
}

/** The presets offered for each part, as Excel offers them. */
export const PRESETS: { label: string; code: string }[] = [
  { label: '(ninguno)', code: '' },
  { label: 'Página 1', code: 'Página &P' },
  { label: 'Página 1 de ?', code: 'Página &P de &N' },
  { label: 'Nombre de la hoja', code: '&A' },
  { label: 'Nombre del libro', code: '&F' },
  { label: 'Fecha', code: '&D' },
  { label: 'Libro y hoja', code: '&F – &A' },
];

/** Joins three parts back into Excel's code (only the parts that have text). */
export function joinParts(p: Parts): string {
  return [p.left && `&L${p.left}`, p.center && `&C${p.center}`, p.right && `&R${p.right}`].filter(Boolean).join('');
}
