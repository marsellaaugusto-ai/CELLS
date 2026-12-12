// Dates and times typed into a cell, read as Excel does in a Spanish-speaking country:
// "15/01/2026", "15-1-26" or "2026-01-15" are days (a serial number, days since 30/12/1899),
// "8:30" or "08:30:15" a part of a day, and both together a moment. The cell keeps what was typed;
// its value is the number, shown with a date or time format when it has none of its own.

export interface TypedDate {
  /** Excel's serial number. */
  value: number;
  /** The format a cell gets when it has none. */
  code: string;
}

const DAY_MS = 86_400_000;
const EPOCH = Date.UTC(1899, 11, 30);

function serial(y: number, m: number, d: number): number | null {
  if (m < 1 || m > 12 || d < 1 || y < 1900 || y > 9999) return null;
  const t = Date.UTC(y, m - 1, d);
  // 31/02 isn't a day.
  if (new Date(t).getUTCDate() !== d) return null;
  return Math.round((t - EPOCH) / DAY_MS);
}

const year = (s: string) => {
  const n = Number(s);
  return s.length <= 2 ? (n < 30 ? 2000 + n : 1900 + n) : n;
};

function datePart(s: string): number | null {
  let m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(s);
  if (m) return serial(year(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return serial(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

function timePart(s: string): { value: number; seconds: boolean } | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]), sec = Number(m[3] ?? 0);
  if (h > 23 || min > 59 || sec > 59) return null;
  return { value: (h * 3600 + min * 60 + sec) / 86400, seconds: m[3] !== undefined };
}

/** The date or time in a typed text, or null when it isn't one. */
export function typedDate(raw: string): TypedDate | null {
  const s = raw.trim();
  if (s.length < 4 || s.length > 25 || !/^[\d/:\s-]+$/.test(s)) return null;
  const [a, b, ...rest] = s.split(/\s+/);
  if (rest.length) return null;
  if (b !== undefined) {
    const d = datePart(a), t = timePart(b);
    return d !== null && t ? { value: d + t.value, code: t.seconds ? 'dd/mm/yyyy hh:mm:ss' : 'dd/mm/yyyy hh:mm' } : null;
  }
  const d = datePart(a);
  if (d !== null) return { value: d, code: 'dd/mm/yyyy' };
  const t = timePart(a);
  return t ? { value: t.value, code: t.seconds ? 'hh:mm:ss' : 'hh:mm' } : null;
}
