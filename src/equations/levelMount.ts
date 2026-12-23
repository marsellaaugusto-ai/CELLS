// The levels above the cell (book, sheet, zone) drawn with motor-esquemas, from levels.ts: a card
// per sheet, zone or block, data as pills, and touching a card or a pill says where it goes.

import '../vendor/motor-esquemas/esquema.css';
import { crearEsquema, colorear, type DefDato, type DefTarjeta, type Esquema } from '../vendor/motor-esquemas';
import { loadKatex, texToHtml } from '../notation/katex';
import { nextFrames } from './snapshot';
import type { LevelModel, Target } from './levels';
import type { MotorLook } from './motorMount';

export interface LevelMounted {
  el: HTMLElement;
  ready: Promise<void>;
  esquema(): Esquema | null;
  dispose(): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function mountLevel(slot: HTMLElement, model: LevelModel, opts: { look: MotorLook; onOpen(t: Target): void }): LevelMounted {
  const box = document.createElement('div');
  box.className = 'cm-diagram';
  slot.replaceChildren(box);
  let esq: Esquema | null = null;
  let gone = false;
  const ready = (async () => {
    const katex = await loadKatex();
    if (gone) return;
    const tex = (t: string) => texToHtml(katex, t, false);
    const colors = colorear(model.cards.map((c) => ({ id: c.id, entradas: c.inputs.map((x) => x.id) })));
    const symbolOf = new Map<string, string>();
    model.cards.forEach((c) => symbolOf.set(c.id, c.symbol));
    model.pills.forEach((p) => p.tex && symbolOf.set(p.id, p.tex));
    const nameHtml = (id: string, label: string) => (symbolOf.has(id) ? tex(symbolOf.get(id)!) : esc(label));
    const targets = new Map<string, Target>();

    const datos: DefDato[] = model.pills.map((p) => {
      const el = document.createElement('span');
      el.className = 'cm-dato';
      el.innerHTML = `${p.tex ? tex(p.tex) : `<b>${esc(p.label)}</b>`}${p.value ? `<span class="cm-eq">${p.tex ? '=' : '·'}</span><b class="cm-val">${esc(p.value)}</b>` : ''}`;
      if (p.target) targets.set(p.id, p.target);
      return { id: p.id, el, color: colors.get(p.id) ?? null, ayuda: p.label };
    });
    const tarjetas: DefTarjeta[] = model.cards.map((c) => {
      targets.set(c.id, c.target);
      const ec = document.createElement('span');
      ec.className = 'cm-ec';
      ec.innerHTML = c.tex ? tex(`\\displaystyle ${c.symbol} = ${c.tex}`) : `<span class="cm-summary">${esc(c.summary)}</span>`;
      const res = document.createElement('span');
      res.className = 'cm-res cm-note';
      res.textContent = c.result;
      return {
        id: c.id,
        titulo: c.title,
        codigo: c.code,
        entradas: c.inputs.map((x) => ({ id: x.id, html: nameHtml(x.id, x.label) })),
        ecuacion: ec,
        resultado: res,
        salida: tex(c.symbol),
        color: colors.get(c.id) ?? null,
        clases: ['cm-nivel'],
      };
    });
    esq = crearEsquema(datos, tarjetas, {
      piel: opts.look.piel,
      modo: opts.look.modo,
      division: opts.look.division,
      clase: 'cm-esquema',
      alTocar: (id) => {
        const t = targets.get(id);
        if (t) opts.onOpen(t);
      },
    });
    box.append(esq.el);
    await document.fonts?.ready;
    await nextFrames(3);
  })();
  return {
    el: box,
    ready,
    esquema: () => esq,
    dispose: () => {
      gone = true;
      box.remove();
    },
  };
}
