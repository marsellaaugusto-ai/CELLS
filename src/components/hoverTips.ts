// What a tool does, said in a tip when the mouse rests on it: after a few seconds still over a
// button, a menu, a field or a tab, a card under it shows its description (its `title`, or the
// label of a button drawn only with an icon). The browser's own tooltip is held back meanwhile,
// so the two don't show at once. Installed once per window (the app's, and each one apart).

/** How long the mouse rests on a tool before its tip shows. */
export const TIP_DELAY_MS = 3000;
/** A badge on the sheet (a matrix's name) says what it means sooner. An element can set its own wait with data-tip-delay. */
export const BADGE_TIP_MS = 2000;

const TOOLS = 'button, [role="button"], [role="menuitem"], [role="menuitemradio"], [role="tab"], [role="switch"], select, input, a[href], label, [data-tip]';

/** The description of a tool, or '' when it has none worth showing. */
export function tipOf(el: Element): string {
  const title = (el as HTMLElement).dataset.tipTitle ?? el.getAttribute('title') ?? '';
  if (title.trim()) return title.trim();
  const own = (el as HTMLElement).dataset.tip;
  if (own) return own;
  // A button drawn only with an icon: its label says what it is.
  const label = el.getAttribute('aria-label') ?? '';
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  return label && (!text || text.length <= 2) ? label : '';
}

export function installTips(doc: Document): () => void {
  const win = doc.defaultView;
  if (!win) return () => {};
  let on: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let tip: HTMLDivElement | null = null;

  const hide = () => {
    clearTimeout(timer);
    tip?.remove();
    tip = null;
    if (on) {
      // The title goes back (unless the app gave the tool a new one meanwhile).
      const t = on.dataset.tipTitle;
      if (t !== undefined && !on.hasAttribute('title')) on.setAttribute('title', t);
      delete on.dataset.tipTitle;
      if (on.dataset.tipLabel) {
        on.removeAttribute('aria-label');
        delete on.dataset.tipLabel;
      }
    }
    on = null;
  };

  const show = (el: HTMLElement) => {
    const text = tipOf(el);
    if (!text || !el.isConnected) return;
    tip = doc.createElement('div');
    tip.className = 'hover-tip';
    tip.setAttribute('role', 'tooltip');
    tip.textContent = text;
    doc.body.appendChild(tip);
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left + r.width / 2 - t.width / 2, win.innerWidth - t.width - 8));
    const below = r.bottom + 8 + t.height < win.innerHeight;
    tip.style.left = `${left}px`;
    tip.style.top = `${below ? r.bottom + 8 : Math.max(8, r.top - t.height - 8)}px`;
  };

  const over = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const el = (e.target as Element | null)?.closest?.(TOOLS) as HTMLElement | null;
    if (el === on) return;
    hide();
    if (!el || !tipOf(el)) return;
    on = el;
    const title = el.getAttribute('title');
    if (title) {
      // Held back while the mouse is on it; a button with only an icon keeps its name for readers.
      el.dataset.tipTitle = title;
      el.removeAttribute('title');
      if (!el.hasAttribute('aria-label') && !(el.textContent ?? '').trim()) {
        el.setAttribute('aria-label', title);
        el.dataset.tipLabel = '1';
      }
    }
    const wait = Number(el.dataset.tipDelay);
    timer = setTimeout(() => show(el), Number.isFinite(wait) && wait > 0 ? wait : TIP_DELAY_MS);
  };
  const out = (e: PointerEvent) => {
    const to = e.relatedTarget as Node | null;
    if (on && !(to && on.contains(to))) hide();
  };

  doc.addEventListener('pointerover', over, true);
  doc.addEventListener('pointerout', out, true);
  doc.addEventListener('pointerdown', hide, true);
  doc.addEventListener('keydown', hide, true);
  win.addEventListener('scroll', hide, true);
  win.addEventListener('blur', hide);
  return () => {
    hide();
    doc.removeEventListener('pointerover', over, true);
    doc.removeEventListener('pointerout', out, true);
    doc.removeEventListener('pointerdown', hide, true);
    doc.removeEventListener('keydown', hide, true);
    win.removeEventListener('scroll', hide, true);
    win.removeEventListener('blur', hide);
  };
}
