// Menú contextual de los nodos (clic derecho, pulsación larga, o Mayús+F10 y la tecla de menú con el teclado).
// Cada nodo (tarjeta, gráfico, el fondo del esquema) arma sus propias secciones: así cada uno tiene
// sus propiedades individuales sin sumar botones al widget. Es la base para editar nodos más adelante.

export type ItemMenu =
  | { tipo: 'opciones'; etiqueta: string; valor: string; opciones: [string, string][]; alCambiar: (v: string) => void }
  | { tipo: 'casilla'; etiqueta: string; valor: boolean; alCambiar: (v: boolean) => void }
  | { tipo: 'numero'; etiqueta: string; valor: number | null; min?: number; max?: number; paso?: number; vacio?: string; alCambiar: (v: number | null) => void }
  | { tipo: 'texto'; etiqueta: string; valor: string; ayuda?: string; alCambiar: (v: string) => void }
  | { tipo: 'accion'; etiqueta: string; accion: () => void; antes?: Node }
  | { tipo: 'nota'; texto: string; severidad?: 'error' | 'aviso' | 'info' }
  | { tipo: 'lista'; etiqueta: string; valor: string; opciones: [string, string][]; alCambiar: (v: string) => void };

export interface SeccionMenu {
  titulo?: string;
  items: ItemMenu[];
}

let abierto: HTMLElement | null = null;
let alCerrar: (() => void) | null = null;

export function cerrarMenu(): void {
  abierto?.remove();
  abierto = null;
  const f = alCerrar;
  alCerrar = null;
  f?.();
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  e.append(...hijos);
  return e;
}

/**
 * Recuerda dónde está el foco, para devolverlo. Si mientras tanto el esquema se volvió a armar, va al mismo
 * nodo en el esquema nuevo (por su id); si ese nodo ya no está (se sacó un gráfico), al nodo del que salía; y
 * si no, a lo que lo contiene, así el teclado (Ctrl+Z) sigue llegando.
 */
function recordarFoco(): (soloEn?: Node) => void {
  const previo = document.activeElement as HTMLElement | null;
  if (!previo || previo === document.body) return () => {};
  const contienen: HTMLElement[] = [];
  for (let e = previo.parentElement; e && e !== document.body; e = e.parentElement) contienen.push(e);
  const nodo = previo.closest<HTMLElement>('[data-n], [data-out]');
  const atributo = nodo?.dataset.n !== undefined ? 'n' : 'out';
  const id = nodo?.dataset[atributo];
  const ids = id === undefined ? [] : [id, id.replace(/·gráfico$/, '')];
  return (soloEn) => {
    const queda = contienen.find((e) => e.isConnected);
    if (soloEn && !(queda ?? previo).contains(soloEn)) return;
    if (previo.isConnected) return previo.focus({ preventScroll: true });
    if (!queda) return;
    for (const x of ids)
      for (const e of queda.querySelectorAll<HTMLElement>(`[data-${atributo}]`)) {
        if (e.dataset[atributo] !== x) continue;
        const destino = e.tabIndex >= 0 ? e : e.querySelector<HTMLElement>('[tabindex="0"]');
        if (destino) return destino.focus({ preventScroll: true });
      }
    queda.closest<HTMLElement>('[tabindex]')?.focus({ preventScroll: true });
  };
}

/** el foco no quedó en ningún lado: las teclas no le llegan a nadie */
const sinFoco = () => !document.activeElement || document.activeElement === document.body;

let n = 0;

/**
 * Abre el menú en (x, y) de la ventana, dentro de `contexto` (para que tome la piel y el tema de ese
 * esquema). Los cambios se aplican al momento; Escape o un clic afuera lo cierran y devuelven el foco.
 */
export function abrirMenu(x: number, y: number, titulo: string, secciones: SeccionMenu[], contexto: HTMLElement = document.body): HTMLElement {
  cerrarMenu();
  const volver = recordarFoco();
  const menu = el('div', 'mnu');
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', `Propiedades de ${titulo}`);
  menu.append(el('div', 'mnu-tit', titulo));
  for (const s of secciones) {
    const sec = el('div', 'mnu-sec');
    if (s.titulo) sec.append(el('div', 'mnu-sec-tit', s.titulo));
    for (const it of s.items) sec.append(item(it, volver));
    menu.append(sec);
  }
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cerrarMenu();
    }
  });
  // el menú va sobre toda la página (así ningún contenedor lo recorta), con la piel, el tema y la
  // paleta del esquema del que sale
  const esc = contexto.closest<HTMLElement>('.esc') ?? contexto;
  for (const c of ['r2', 'r3', 'r4']) if (esc.classList.contains(c)) menu.classList.add(c);
  if (esc.dataset.tema) menu.dataset.tema = esc.dataset.tema;
  const estilo = esc.getAttribute('style');
  if (estilo) menu.setAttribute('style', estilo.replace(/zoom:[^;]*;?/g, ''));
  menu.style.position = 'fixed';
  document.body.append(menu);
  const r = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  abierto = menu;
  alCerrar = () => volver();
  menu.querySelector<HTMLElement>('input, select, button')?.focus();
  setTimeout(() => {
    const fuera = (e: Event) => {
      if (abierto && !abierto.contains(e.target as Node)) {
        document.removeEventListener('pointerdown', fuera, true);
        cerrarMenu();
        // (un clic en el fondo del esquema saca el foco del nodo: vuelve cuando el navegador ya lo movió)
        setTimeout(() => sinFoco() && volver(e.target as Node));
      }
    };
    document.addEventListener('pointerdown', fuera, true);
  });
  return menu;
}

function item(it: ItemMenu, volver: () => void): HTMLElement {
  const id = `mnu${++n}`;
  switch (it.tipo) {
    case 'opciones': {
      const g = el('div', 'mnu-opciones');
      g.setAttribute('role', 'radiogroup');
      g.setAttribute('aria-label', it.etiqueta);
      for (const [v, t] of it.opciones) {
        const b = el('button', 'mnu-op', t);
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(v === it.valor));
        b.onclick = () => {
          g.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
          it.alCambiar(v);
        };
        g.append(b);
      }
      return el('div', 'mnu-fila', el('span', 'mnu-et', it.etiqueta), g);
    }
    case 'casilla': {
      const c = el('input');
      c.type = 'checkbox';
      c.checked = it.valor;
      c.onchange = () => it.alCambiar(c.checked);
      return el('label', 'mnu-fila mnu-casilla', c, el('span', '', it.etiqueta));
    }
    case 'numero': {
      const c = el('input');
      c.type = 'number';
      c.id = id;
      if (it.min !== undefined) c.min = String(it.min);
      if (it.max !== undefined) c.max = String(it.max);
      c.step = String(it.paso ?? 'any');
      c.value = it.valor === null ? '' : String(it.valor);
      c.placeholder = it.vacio ?? '';
      c.onchange = () => {
        const v = c.value.trim() === '' ? null : Number(c.value.replace(',', '.'));
        it.alCambiar(v === null || Number.isFinite(v) ? v : null);
      };
      const l = el('label', 'mnu-et', it.etiqueta);
      l.htmlFor = id;
      return el('div', 'mnu-fila', l, c);
    }
    case 'texto': {
      const c = el('input');
      c.type = 'text';
      c.id = id;
      c.value = it.valor;
      if (it.ayuda) c.placeholder = it.ayuda;
      c.onchange = () => it.alCambiar(c.value);
      const l = el('label', 'mnu-et', it.etiqueta);
      l.htmlFor = id;
      return el('div', 'mnu-fila', l, c);
    }
    case 'lista': {
      const c = el('select');
      c.id = id;
      for (const [v, t] of it.opciones) c.append(new Option(t, v, false, v === it.valor));
      c.onchange = () => it.alCambiar(c.value);
      const l = el('label', 'mnu-et', it.etiqueta);
      l.htmlFor = id;
      return el('div', 'mnu-fila', l, c);
    }
    case 'nota': {
      const p = el('p', `mnu-nota ${it.severidad ?? ''}`, it.texto);
      return p;
    }
    case 'accion': {
      const b = el('button', 'mnu-accion', ...(it.antes ? [it.antes] : []), it.etiqueta);
      b.type = 'button';
      b.onclick = () => {
        cerrarMenu();
        it.accion();
        // (la acción pudo volver a armar el esquema)
        if (sinFoco()) volver();
      };
      return b;
    }
  }
}

/** cuánto dura la pulsación larga (ms) y cuánto se puede correr el dedo sin que deje de serlo (px) */
export const PULSACION_LARGA = 500;
export const TEMBLOR_DEL_DEDO = 8;
/** los toques que ya tomó un elemento: el de más adentro abre su menú, no también el de afuera */
const tomados = new WeakSet<Event>();
/** la pulsación en curso: `abrio`, si ya abrió su menú */
let pulsacion: { id: number; abrio: boolean; cancelar: () => void } | null = null;

/**
 * La pulsación larga abre el menú, con el dedo o el lápiz: Safari en iPad no manda «contextmenu». Donde sí
 * se manda (Android), abre el que llega primero.
 */
function conPulsacionLarga(e: HTMLElement, armar: (x: number, y: number) => void): void {
  e.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' || ev.pointerType === '' || tomados.has(ev)) return;
    tomados.add(ev);
    const t = ev.target as HTMLElement;
    // (con dos dedos es un pellizco)
    if (pulsacion) return pulsacion.cancelar();
    if (!ev.isPrimary || t.closest('input, textarea, select, .mnu')) return;
    const [x, y, id] = [ev.clientX, ev.clientY, ev.pointerId];
    const mover = (m: PointerEvent) => {
      if (m.pointerId === id && Math.hypot(m.clientX - x, m.clientY - y) > TEMBLOR_DEL_DEDO) esta.cancelar();
    };
    const soltar = (m: PointerEvent) => {
      if (m.pointerId !== id || !m.isTrusted && m.type === 'pointercancel' && esta.abrio) return;
      esta.cancelar();
      // el clic que sigue al levantar el dedo no es un clic
      if (esta.abrio) setTimeout(() => window.removeEventListener('click', sinClic, true), 400);
    };
    const sinClic = (c: MouseEvent) => {
      if ((c.target as HTMLElement).closest?.('.mnu')) return;
      c.preventDefault();
      c.stopPropagation();
    };
    const reloj = setTimeout(() => {
      esta.abrio = true;
      window.addEventListener('click', sinClic, true);
      // lo que hubiera empezado con el mismo toque (arrastrar un nodo, un dato o un cable) se abandona
      t.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id, bubbles: true }));
      // el foco va al nodo, como con el clic derecho: así vuelve a él al cerrar
      if (e.tabIndex >= 0) e.focus({ preventScroll: true });
      armar(x, y);
    }, PULSACION_LARGA);
    const esta = {
      id,
      abrio: false,
      cancelar() {
        clearTimeout(reloj);
        window.removeEventListener('pointermove', mover);
        window.removeEventListener('pointerup', soltar);
        window.removeEventListener('pointercancel', soltar);
        if (pulsacion === esta) pulsacion = null;
      },
    };
    pulsacion = esta;
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
  });
}

/** Conecta el clic derecho (la pulsación larga, Mayús+F10 o la tecla de menú) de un elemento con su menú. */
export function conMenu(e: HTMLElement, armar: (x: number, y: number) => void): void {
  conPulsacionLarga(e, armar);
  e.addEventListener('contextmenu', (ev) => {
    if ((ev.target as HTMLElement).closest('.mnu')) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (pulsacion?.abrio) return; // (la pulsación larga ya lo abrió)
    pulsacion?.cancelar();
    armar(ev.clientX, ev.clientY);
  });
  e.addEventListener('keydown', (ev) => {
    if ((ev.key === 'F10' && ev.shiftKey) || ev.key === 'ContextMenu') {
      if (ev.target !== e) return;
      ev.preventDefault();
      const r = e.getBoundingClientRect();
      armar(r.left + 12, r.top + 12);
    }
  });
}
