// Exportar a PDF: arma una hoja con el esquema completo y, debajo, el proceso de cálculo paso a paso,
// y abre el diálogo de impresión del navegador («Guardar como PDF»). No usa bibliotecas: la hoja es
// HTML y SVG, así que el PDF sale vectorial (texto seleccionable, curvas nítidas).

export interface Hoja {
  titulo: string;
  /** el esquema ya dibujado (se copia tal cual) */
  esquema: HTMLElement;
  /** el proceso de cálculo (si no se pasa, la hoja lleva solo el esquema) */
  procesos?: HTMLElement;
  /** fecha u otra línea debajo del título */
  pie?: string;
}

/** Arma la hoja para imprimir (sin imprimir): sirve también para las pruebas y las capturas. */
export function armarHoja(h: Hoja): HTMLElement {
  const hoja = document.createElement('div');
  hoja.className = 'hoja-impresion';
  const cab = document.createElement('header');
  cab.className = 'hoja-cab';
  const t = document.createElement('h1');
  t.textContent = h.titulo;
  cab.append(t);
  if (h.pie) {
    const p = document.createElement('p');
    p.textContent = h.pie;
    cab.append(p);
  }
  // la hoja toma el tema, la paleta y la escala del esquema
  hoja.setAttribute('style', h.esquema.getAttribute('style') ?? '');
  if (h.esquema.dataset.tema) hoja.dataset.tema = h.esquema.dataset.tema;
  const piel = ['r2', 'r3', 'r4'].find((r) => h.esquema.classList.contains(r));
  const esquema = h.esquema.cloneNode(true) as HTMLElement;
  esquema.querySelectorAll('.esc-ajustes, .esc-panel, .esc-aviso, .mnu, .grf-sensor, .grf-tip, .esc-pasos').forEach((e) => e.remove());
  esquema.classList.add('hoja-esquema');
  hoja.append(cab, esquema);
  if (h.procesos) {
    const p = h.procesos.cloneNode(true) as HTMLElement;
    p.hidden = false;
    p.classList.add('hoja-procesos');
    if (piel) p.classList.add(piel);
    hoja.append(p);
  }
  return hoja;
}

/** Abre el diálogo de impresión con la hoja; al cerrarlo, la hoja se quita. */
export function imprimir(h: Hoja): void {
  const hoja = armarHoja(h);
  document.body.append(hoja);
  document.documentElement.classList.add('imprimiendo');
  const fin = () => {
    hoja.remove();
    document.documentElement.classList.remove('imprimiendo');
    removeEventListener('afterprint', fin);
  };
  addEventListener('afterprint', fin);
  print();
}
