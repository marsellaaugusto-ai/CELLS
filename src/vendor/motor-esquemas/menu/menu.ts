// Menú contextual de los nodos (clic derecho, o Mayús+F10 y la tecla de menú con el teclado).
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

let n = 0;

/**
 * Abre el menú en (x, y) de la ventana, dentro de `contexto` (para que tome la piel y el tema de ese
 * esquema). Los cambios se aplican al momento; Escape o un clic afuera lo cierran y devuelven el foco.
 */
export function abrirMenu(x: number, y: number, titulo: string, secciones: SeccionMenu[], contexto: HTMLElement = document.body): HTMLElement {
  cerrarMenu();
  const previo = document.activeElement as HTMLElement | null;
  const menu = el('div', 'mnu');
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', `Propiedades de ${titulo}`);
  menu.append(el('div', 'mnu-tit', titulo));
  for (const s of secciones) {
    const sec = el('div', 'mnu-sec');
    if (s.titulo) sec.append(el('div', 'mnu-sec-tit', s.titulo));
    for (const it of s.items) sec.append(item(it));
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
  alCerrar = () => previo?.focus?.();
  menu.querySelector<HTMLElement>('input, select, button')?.focus();
  setTimeout(() => {
    const fuera = (e: Event) => {
      if (abierto && !abierto.contains(e.target as Node)) {
        document.removeEventListener('pointerdown', fuera, true);
        cerrarMenu();
      }
    };
    document.addEventListener('pointerdown', fuera, true);
  });
  return menu;
}

function item(it: ItemMenu): HTMLElement {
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
      };
      return b;
    }
  }
}

/** Conecta el clic derecho (y Mayús+F10 o la tecla de menú) de un elemento con su menú. */
export function conMenu(e: HTMLElement, armar: (x: number, y: number) => void): void {
  e.addEventListener('contextmenu', (ev) => {
    if ((ev.target as HTMLElement).closest('.mnu')) return;
    ev.preventDefault();
    ev.stopPropagation();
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
