// Panel de personalización: el mismo para la página de estudio y para cualquier app que use el motor.
// Muestra todas las opciones de `Configuracion`, y cada cambio pasa por `normalizarConfig`,
// así que lo que el panel deja elegir nunca rompe el diseño.

import { CONVENCIONES } from '../notacion/convenciones';
import { FUENTES } from '../notacion/fuentes';
import { CONFIG_POR_DEFECTO, motivoRechazo, normalizarConfig, PALETAS, PIELES, type Configuracion } from './configuracion';

export interface OpcionesPanel {
  /** mostrar la sección de notaciones (por defecto, sí) */
  notaciones?: boolean;
  /** valores a los que vuelve «Restablecer» (por defecto, los del motor) */
  base?: Partial<Configuracion>;
  /** qué pieles se ofrecen (por defecto, todas): CELLS usa R2 y R3 en el esquema y R4 en los programas */
  pieles?: Configuracion['piel'][];
}

export interface Panel {
  elemento: HTMLElement;
  /** pone el panel al día con una configuración que cambió desde afuera */
  mostrar(c: Configuracion): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  e.append(...hijos);
  return e;
}

let contador = 0;

export function crearPanel(inicial: Configuracion, alCambiar: (c: Configuracion, avisos: string[]) => void, opciones: OpcionesPanel = {}): Panel {
  const id = `pnl${++contador}`;
  let config = inicial;
  const raiz = el('form', 'pnl');
  raiz.setAttribute('aria-label', 'Personalizar los esquemas');
  raiz.addEventListener('submit', (e) => e.preventDefault());
  const avisos = el('p', 'pnl-avisos');
  avisos.setAttribute('aria-live', 'polite');

  const cambiar = (parcial: Partial<Configuracion>) => {
    const r = normalizarConfig({ ...config, ...parcial });
    config = r.config;
    avisos.textContent = r.avisos.join(' · ');
    dibujar();
    alCambiar(config, r.avisos);
  };

  /** grupo de botones excluyentes (como radio), accesible con teclado */
  const botones = <T extends string>(nombre: string, valores: [T, string, string?][], actual: T, fijar: (v: T) => void) => {
    const g = el('div', 'pnl-barra');
    g.setAttribute('role', 'radiogroup');
    g.setAttribute('aria-label', nombre);
    for (const [v, t, nota] of valores) {
      const b = el('button', '', t);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(v === actual));
      if (nota) b.title = nota;
      b.onclick = () => fijar(v);
      g.append(b);
    }
    return el('div', 'pnl-campo', el('span', 'pnl-nombre', nombre), g);
  };
  const casilla = (nombre: string, valor: boolean, fijar: (v: boolean) => void) => {
    const c = el('input');
    c.type = 'checkbox';
    c.checked = valor;
    c.onchange = () => fijar(c.checked);
    return el('label', 'pnl-casilla', c, nombre);
  };
  const seccion = (titulo: string, ...hijos: Node[]) => el('fieldset', 'pnl-seccion', el('legend', '', titulo), ...hijos);

  function dibujar() {
    const c = config;
    const escala = el('input');
    escala.type = 'range';
    escala.min = '0.8';
    escala.max = '1.4';
    escala.step = '0.05';
    escala.value = String(c.escala);
    escala.id = `${id}-escala`;
    const valorEscala = el('output', 'pnl-valor', `${Math.round(c.escala * 100)} %`);
    escala.oninput = () => (valorEscala.textContent = `${Math.round(Number(escala.value) * 100)} %`);
    escala.onchange = () => cambiar({ escala: Number(escala.value) });
    const fuente = el('select');
    fuente.id = `${id}-fuente`;
    fuente.append(...FUENTES.map((f) => new Option(f.nombre, f.id, false, f.id === c.fuente)));
    fuente.onchange = () => cambiar({ fuente: fuente.value });

    const colores = el('div', 'pnl-colores');
    if (c.paleta === 'personalizada') {
      c.colores.forEach((col, i) => {
        const e = el('input');
        e.type = 'color';
        e.value = col;
        e.setAttribute('aria-label', `Color ${i + 1} de las variables`);
        e.onchange = () => {
          const motivo = motivoRechazo(e.value);
          if (motivo) {
            avisos.textContent = `${motivo}. Elegí otro.`;
            e.value = col;
            return;
          }
          const nuevos = [...c.colores];
          nuevos[i] = e.value;
          cambiar({ colores: nuevos });
        };
        colores.append(e);
      });
    } else {
      for (const [claro, oscuro] of PALETAS[c.paleta]) {
        const m = el('span', 'pnl-muestra');
        m.style.background = `light-dark(${claro}, ${oscuro})`;
        colores.append(m);
      }
    }

    const partes: Node[] = [
      seccion('Aspecto',
        botones('Piel', PIELES.filter((p) => !opciones.pieles || opciones.pieles.includes(p.id)).map((p) => [p.id, p.nombre, p.nota]), c.piel, (v) => cambiar({ piel: v })),
        botones('Modo de las tarjetas', [['h', 'Horizontal'], ['v', 'Vertical']], c.modo, (v) => cambiar({ modo: v })),
        botones('Tema', [['sistema', 'Como el sistema'], ['claro', 'Claro'], ['oscuro', 'Oscuro']], c.tema, (v) => cambiar({ tema: v })),
      ),
      seccion('Ecuaciones',
        el('label', 'pnl-campo', el('span', 'pnl-nombre', 'Fuente'), fuente),
        el('label', 'pnl-campo', el('span', 'pnl-nombre', 'Tamaño'), el('span', 'pnl-fila', escala, valorEscala)),
      ),
      seccion('Espacio y títulos',
        botones('Espaciado', [['compacta', 'Compacto'], ['normal', 'Normal'], ['amplia', 'Amplio']], c.densidad, (v) => cambiar({ densidad: v })),
        botones('Renglones o columnas del título antes de agrandar la tarjeta', [['1', '1'], ['2', '2'], ['3', '3']], String(c.tituloMax) as '1' | '2' | '3', (v) => cambiar({ tituloMax: Number(v) })),
        casilla('Achicar el esquema si no entra a lo ancho', c.ajustarAncho, (v) => cambiar({ ajustarAncho: v })),
      ),
      seccion('Colores de las variables',
        botones('Paleta', [['viva', 'Viva'], ['sobria', 'Sobria'], ['personalizada', 'Propia']], c.paleta, (v) => cambiar({ paleta: v })),
        colores,
        el('p', 'pnl-nota', 'Sin rojos ni azules: en cálculo estructural, rojo es tracción y azul es compresión.'),
      ),
      seccion('Cables y piezas',
        botones('Cables', [['piel', 'Según la piel'], ['curvos', 'Curvos'], ['rectos', 'Rectos a 45°']], c.cables, (v) => cambiar({ cables: v })),
        casilla('Un trazo por color (para imprimir en blanco y negro)', c.trazosPorColor, (v) => cambiar({ trazosPorColor: v })),
        casilla('Códigos de ecuación (EC‑01)', c.codigos, (v) => cambiar({ codigos: v })),
        casilla('Unidades', c.unidades, (v) => cambiar({ unidades: v })),
        casilla('«Verifica» junto al resultado', c.verifica, (v) => cambiar({ verifica: v })),
      ),
      seccion('Proceso de cálculo',
        botones('En cada tarjeta', [['ecuacion', 'La ecuación'], ['numeros', 'Con los números']], c.calculo, (v) => cambiar({ calculo: v })),
        casilla('Un nodo con el proceso paso a paso para cada tarjeta, conectado a su salida', c.pasos, (v) => cambiar({ pasos: v })),
        el('p', 'pnl-nota', 'Clic derecho en un esquema o en una tarjeta: exportar a PDF el esquema con su proceso de cálculo.'),
      ),
    ];

    if (opciones.notaciones !== false) {
      const temas = [...new Set(CONVENCIONES.map((x) => x.tema))];
      const grupos = temas.map((t) => el('div', 'pnl-grupo', el('span', 'pnl-tema', t), ...CONVENCIONES.filter((x) => x.tema === t).map((conv) => {
        const s = el('select');
        s.dataset.conv = conv.id;
        s.append(...conv.opciones.map((o) => new Option(`${o.nombre}: ${o.muestra}`, o.id, false, c.notaciones[conv.id] === o.id)));
        s.onchange = () => cambiar({ notaciones: { ...c.notaciones, [conv.id]: s.value } });
        const l = el('label', 'pnl-conv', el('span', '', conv.nombre), s);
        if (conv.nota) l.title = conv.nota;
        return l;
      })));
      partes.push(el('details', 'pnl-notaciones', el('summary', '', 'Notaciones'), el('div', 'pnl-grupos', ...grupos)));
    }

    // copiar y pegar la configuración: así una app la guarda o la comparte
    const texto = el('textarea', 'pnl-json');
    texto.rows = 3;
    texto.setAttribute('aria-label', 'Configuración en JSON');
    texto.value = JSON.stringify(c);
    const aplicar = el('button', '', 'Aplicar lo pegado');
    aplicar.type = 'button';
    aplicar.onclick = () => {
      try {
        cambiar(JSON.parse(texto.value));
      } catch {
        avisos.textContent = 'Lo pegado no es una configuración en JSON.';
      }
    };
    const restablecer = el('button', '', 'Restablecer');
    restablecer.type = 'button';
    restablecer.onclick = () => {
      config = normalizarConfig({ ...CONFIG_POR_DEFECTO, ...opciones.base }).config;
      cambiar({});
    };
    partes.push(el('details', 'pnl-avanzado', el('summary', '', 'Guardar o compartir la configuración'), texto, el('div', 'pnl-fila', aplicar)), el('div', 'pnl-fila', restablecer), avisos);
    const abierto = new Set([...raiz.querySelectorAll('details[open]')].map((d) => d.className));
    raiz.replaceChildren(...partes);
    raiz.querySelectorAll('details').forEach((d) => (d.open = abierto.has(d.className)));
  }

  dibujar();
  return {
    elemento: raiz,
    mostrar(c) {
      config = c;
      dibujar();
    },
  };
}
