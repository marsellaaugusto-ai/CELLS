import { parseKey, toKey } from '../model/address';
import type { Sheet, Workbook } from '../model/types';
import { isError } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { parseFormula, walk, type Node } from './parse';

// Looks through a whole workbook for the defects that hide in spreadsheets: errors and where
// they start, a formula that differs from the rest of its column, numbers typed by hand into a
// column of formulas, constants buried inside formulas, references to empty cells, links to
// other files, and formulas Cells can't calculate. Every finding points to its cells.

export type Severity = 'error' | 'warn' | 'info';

export interface Finding {
  kind: 'error' | 'inconsistent' | 'manual' | 'constant' | 'empty-ref' | 'external' | 'approx' | 'unreadable' | 'outlier' | 'as-text' | 'units' | 'rule' | 'short-range' | 'hand-total' | 'hidden-rows';
  severity: Severity;
  sheetId: string;
  key: string;
  title: string;
  detail: string;
  /** Other cells with the same problem (for grouped findings). */
  more?: string[];
}

// Numbers that are part of how formulas are written, not hidden data.
const COMMON = new Set([0, 1, 2, 3, 4, 10, 12, 100, 1000, 0.5]);

/** The formula with references made relative to its own cell (like Excel's R1C1), to compare a column. */
export function relativeForm(tree: Node, at: string): string {
  const here = parseKey(at);
  const cell = (key: string, absCol = false, absRow = false) => {
    const p = parseKey(key);
    return `${absRow ? `R${p.r}` : `R[${p.r - here.r}]`}${absCol ? `C${p.c}` : `C[${p.c - here.c}]`}`;
  };
  const go = (n: Node): string => {
    switch (n.t) {
      case 'num': return String(n.v);
      case 'str': return JSON.stringify(n.v);
      case 'bool': return String(n.v);
      case 'err': return n.v;
      case 'ext': return n.text;
      case 'name': return n.name;
      case 'ref': return `${n.sheet ?? ''}!${cell(n.key, n.absCol, n.absRow)}`;
      case 'range': return `${n.sheet ?? ''}!${cell(n.from, n.abs?.fromCol, n.abs?.fromRow)}:${cell(n.to, n.abs?.toCol, n.abs?.toRow)}`;
      case 'par': return `(${go(n.a)})`;
      case 'neg': return `-${go(n.a)}`;
      case 'pct': return `${go(n.a)}%`;
      case 'op': return `${go(n.a)}${n.o}${go(n.b)}`;
      case 'fn': return `${n.f}(${n.args.map(go).join(',')})`;
    }
  };
  return go(tree);
}

const isFormula = (raw?: string) => !!raw && raw.length > 1 && raw.startsWith('=');

export function auditWorkbook(wb: Workbook, evaluation: Evaluation): Finding[] {
  const findings: Finding[] = [];
  const byName = new Map(wb.sheets.map((s) => [s.name.toLowerCase(), s]));

  for (const sheet of wb.sheets) {
    const values = evaluation.values[sheet.id] ?? {};
    const trees = new Map<string, Node | null>();
    const forms = new Map<string, string>();
    for (const [key, cell] of Object.entries(sheet.cells)) {
      if (!isFormula(cell.raw)) continue;
      try {
        const t = parseFormula(cell.raw);
        trees.set(key, t);
        forms.set(key, relativeForm(t, key));
      } catch {
        trees.set(key, null);
        findings.push({ kind: 'unreadable', severity: 'warn', sheetId: sheet.id, key, title: 'Fórmula que no se pudo leer', detail: cell.raw });
      }
    }
    const formAt = (r: number, c: number) => forms.get(toKey(r, c));

    // Errors: report where each one starts, and how many cells it drags along.
    const refsOf = (key: string): { sheet: Sheet; key: string }[] => {
      const t = trees.get(key);
      if (!t) return [];
      const out: { sheet: Sheet; key: string }[] = [];
      for (const n of walk(t)) {
        const s = n.t === 'ref' || n.t === 'range' ? (n.sheet ? byName.get(n.sheet.toLowerCase()) : sheet) : undefined;
        if (s && n.t === 'ref') out.push({ sheet: s, key: n.key });
      }
      return out;
    };
    const errorCells = Object.keys(values).filter((k) => isError(values[k]) && isFormula(sheet.cells[k]?.raw));
    const roots = errorCells.filter((k) => !refsOf(k).some((r) => isError(evaluation.values[r.sheet.id]?.[r.key] ?? null)));
    for (const k of roots) {
      const code = (values[k] as { error: string }).error;
      const affected = errorCells.filter((x) => x !== k).length;
      const why: Record<string, string> = {
        '#DIV/0!': 'una división tiene divisor 0 (o una celda vacía)',
        '#NAME?': 'usa una función que no existe o que Cells todavía no calcula',
        '#VALUE!': 'mezcla texto con números',
        '#REF!': 'se refiere a una hoja o celda que no existe',
        '#CIRC!': 'la fórmula depende de sí misma',
        '#N/A': 'una búsqueda no encontró el valor',
        '#NUM!': 'un cálculo no tiene resultado numérico (por ejemplo, raíz de un negativo)',
      };
      findings.push({
        kind: 'error', severity: 'error', sheetId: sheet.id, key: k,
        title: `${code} empieza acá`,
        detail: `${why[code] ?? 'revisá sus datos'}.${affected && roots.length === 1 ? ` En esta hoja hay ${affected} celda${affected === 1 ? '' : 's'} más con error por esta causa.` : ''}`,
      });
    }

    // A formula that differs from the one above and the one below, which agree with each other.
    for (const [key, form] of forms) {
      const { r, c } = parseKey(key);
      const up = formAt(r - 1, c), down = formAt(r + 1, c);
      if (up && down && up === down && form !== up) {
        findings.push({
          kind: 'inconsistent', severity: 'warn', sheetId: sheet.id, key,
          title: 'Fórmula distinta al resto de su columna',
          detail: `Las de arriba y abajo calculan lo mismo y esta no: ${sheet.cells[key].raw} (arriba: ${sheet.cells[toKey(r - 1, c)].raw}).`,
        });
      }
    }

    // A number typed by hand where the column above and below has the same formula.
    for (const [key, cell] of Object.entries(sheet.cells)) {
      if (isFormula(cell.raw) || typeof values[key] !== 'number') continue;
      const { r, c } = parseKey(key);
      const up = formAt(r - 1, c), down = formAt(r + 1, c);
      if (up && up === down) {
        findings.push({
          kind: 'manual', severity: 'warn', sheetId: sheet.id, key,
          title: 'Número escrito a mano en una columna de fórmulas',
          detail: `Vale ${cell.raw}; las celdas de arriba y abajo lo calculan con ${sheet.cells[toKey(r - 1, c)].raw}.`,
        });
      }
    }

    // Constants inside formulas, once per column and formula shape.
    const seen = new Map<string, Finding>();
    for (const [key, t] of trees) {
      if (!t) continue;
      const odd = [...walk(t)].filter((n): n is Extract<Node, { t: 'num' }> => n.t === 'num' && !COMMON.has(n.v));
      if (!odd.length) continue;
      const group = `${key.replace(/\d+$/, '')}|${forms.get(key)}`;
      const prev = seen.get(group);
      if (prev) {
        prev.more!.push(key);
        continue;
      }
      const f: Finding = {
        kind: 'constant', severity: 'info', sheetId: sheet.id, key,
        title: `Número fijo dentro de la fórmula: ${odd.map((n) => n.src).join(', ')}`,
        detail: `${sheet.cells[key].raw}. Si es un coeficiente o una tolerancia, conviene ponerlo en su propia celda con nombre, para verlo y cambiarlo en un solo lugar.`,
        more: [],
      };
      seen.set(group, f);
      findings.push(f);
    }

    // References to empty cells (a frequent sign of a shifted range).
    const emptyRefs = new Map<string, string[]>();
    for (const [key] of trees) {
      for (const ref of refsOf(key)) {
        const target = ref.sheet.cells[ref.key];
        if (!target || target.raw.trim() === '') emptyRefs.set(key, [...(emptyRefs.get(key) ?? []), ref.key]);
      }
    }
    const emptyGroups = new Map<string, Finding>();
    for (const [key, targets] of emptyRefs) {
      const group = `${key.replace(/\d+$/, '')}|${forms.get(key)}`;
      const prev = emptyGroups.get(group);
      if (prev) {
        prev.more!.push(key);
        continue;
      }
      const f: Finding = {
        kind: 'empty-ref', severity: 'info', sheetId: sheet.id, key,
        title: `Usa celdas vacías: ${[...new Set(targets)].join(', ')}`,
        detail: `${sheet.cells[key].raw}. Una celda vacía vale 0: si falta un dato, el resultado sale como si fuera cero.`,
        more: [],
      };
      emptyGroups.set(group, f);
      findings.push(f);
    }

    // Links to other files, and formulas Cells shows with Excel's last value.
    const external = [...trees].filter(([, t]) => t && [...walk(t)].some((n) => n.t === 'ext')).map(([k]) => k);
    if (external.length) {
      findings.push({
        kind: 'external', severity: 'warn', sheetId: sheet.id, key: external[0],
        title: `${external.length} fórmula${external.length === 1 ? ' lee' : 's leen'} otro archivo`,
        detail: 'Muestran el último valor que guardó Excel: si el otro archivo cambió, estos valores pueden estar desactualizados.',
        more: external.slice(1),
      });
    }
    const approx = [...evaluation.approx].filter((id) => id.startsWith(`${sheet.id}!`)).map((id) => id.slice(sheet.id.length + 1)).filter((k) => !external.includes(k));
    if (approx.length) {
      findings.push({
        kind: 'approx', severity: 'info', sheetId: sheet.id, key: approx[0],
        title: `${approx.length} fórmula${approx.length === 1 ? '' : 's'} que Cells todavía no calcula`,
        detail: 'Se muestra el último resultado guardado por Excel o Google Sheets.',
        more: approx.slice(1),
      });
    }
  }

  return sortFindings(findings);
}

/** Errors first, then warnings, then notes (stable within each). */
export function sortFindings(findings: Finding[]): Finding[] {
  const rank: Record<Severity, number> = { error: 0, warn: 1, info: 2 };
  return findings.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
