// The levels above the cell (book, sheet, zone) drawn with motor-esquemas, from levels.ts: a block
// card per sheet or zone (its summary instead of an equation), a card per formula inside a zone,
// what comes from elsewhere as pills, and touching a card or a pill says where it goes.

import { crearEscena, nodoDesdeCells, simboloCells, txt, type Color, type Configuracion, type Dato, type DatosTarjeta, type Escena, type Nodo } from '../vendor/motor-esquemas';
import '../vendor/motor-esquemas/estilos';
import type { Value, Workbook } from '../model/types';
import { withReadableCalls } from './analyticCalls';
import { parseFormula } from './parse';
import { texToPlain } from './names';
import { rawName } from './motor';
import type { LevelModel, Target } from './levels';

export interface LevelMounted {
  el: HTMLElement;
  ready: Promise<void>;
  escena: Escena;
  dispose(): void;
}

/** A LaTeX symbol as the engine's typed symbol (\text{Hoja 1} → Hoja 1, T_{1} → T_1). */
export function plainSymbol(tex: string): string {
  return texToPlain(tex.replace(/\\(?:text|mathrm|mathit)\{([^}]*)\}/g, '$1')).replace(/[{}]/g, '').replace(/\\[,;: ]/g, ' ').trim();
}

/** A cell's formula as the engine's tree, each cell it reads by its name (or its address). */
export function formulaNode(wb: Workbook, values: Record<string, Record<string, Value>>, sheetId: string, key: string): Nodo | null {
  const sheet = wb.sheets.find((s) => s.id === sheetId);
  const raw = sheet?.cells[key]?.raw;
  if (!sheet || !raw?.startsWith('=')) return null;
  const byName = new Map(wb.sheets.map((s) => [s.name, s]));
  const name = (sheetName: string | undefined, k: string) => {
    const s = (sheetName && byName.get(sheetName)) || sheet;
    return rawName(wb, s, values[s.id] ?? {}, k).symbol ?? k;
  };
  const textOf = (r: { sheet?: string; key: string }) => {
    const v = values[(r.sheet ? byName.get(r.sheet) : sheet)?.id ?? '']?.[r.key];
    return typeof v === 'string' ? v : null;
  };
  try {
    return nodoDesdeCells(
      withReadableCalls(parseFormula(raw), textOf),
      {
        ref: (r) => simboloCells(name(r.sheet, r.key)),
        rango: (r) => ({ celdas: [txt(`${r.from}:${r.to}`)] }),
        texto: (r) => textOf(r) ?? undefined,
      },
      { separador: ';' },
    );
  } catch {
    return null;
  }
}

export function mountLevel(
  slot: HTMLElement,
  wb: Workbook,
  values: Record<string, Record<string, Value>>,
  model: LevelModel,
  opts: { look: Partial<Configuracion>; theme?: 'light' | 'dark'; onOpen(t: Target): void; onLook?(c: Configuracion): void },
): LevelMounted {
  const targets = new Map<string, Target>();
  const datos: Dato[] = model.pills.map((p) => {
    if (p.target) targets.set(p.id, p.target);
    const num = Number(p.value.replace(/\./g, '').replace(',', '.'));
    return {
      id: p.id,
      simbolo: p.tex ? simboloCells(plainSymbol(p.tex)) : txt(p.label),
      valor: p.value && Number.isFinite(num) && /^[-\d.,]+$/.test(p.value) ? num : p.value,
      ayuda: p.label,
      // another zone or another sheet: it comes from elsewhere
      externo: !p.tex,
    };
  });
  const block = model.kind === 'formula' ? null : model.kind;
  const tarjetas: DatosTarjeta[] = model.cards.map((c, i) => {
    targets.set(c.id, c.target);
    const eq = c.cell ? formulaNode(wb, values, c.cell.sheetId, c.cell.key) : null;
    const symbol = block ? txt(c.title) : simboloCells(plainSymbol(c.symbol));
    return {
      id: c.id,
      titulo: c.title,
      codigo: c.code,
      color: `c${i % 6}` as Color,
      entradas: c.inputs.map((x) => ({ de: x.id, simbolo: txt(x.label) })),
      ecuacion: eq ?? txt(c.summary || plainSymbol(c.tex ?? c.symbol)),
      resultado: { simbolo: symbol, valor: c.result },
      ...(eq ? {} : { bloque: { nivel: block ?? 'zona', resumen: [c.summary, c.tex ? plainSymbol(c.tex) : ''].filter(Boolean).join(' · ') } }),
      ...(c.cell ? { celda: { ref: c.cell.key } } : {}),
    };
  });
  const escena = crearEscena(
    { datos, tarjetas },
    {
      ...opts.look,
      pieles: ['r2', 'r3'],
      tema: opts.theme === 'dark' ? 'oscuro' : 'claro',
      desplazar: false,
      recalcular: false,
      alCambiarConfig: opts.onLook,
      alTocar: (id) => {
        const t = targets.get(id);
        if (t) opts.onOpen(t);
      },
    },
  );
  slot.replaceChildren(escena.raiz);
  return { el: escena.raiz, ready: escena.listo, escena, dispose: () => escena.raiz.remove() };
}
