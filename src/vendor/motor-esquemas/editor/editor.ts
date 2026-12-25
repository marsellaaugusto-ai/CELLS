// Editor de nodos: un esquema que se arma escribiendo. Los nodos se agregan con el cuadro rápido
// (doble clic en el fondo, la tecla N o el botón +), se editan y se borran con el clic derecho, y las
// entradas se conectan solas por nombre o arrastrando un cable desde una salida hasta una tarjeta.
// Cada cambio se calcula en vivo y se puede deshacer (Ctrl+Z) y rehacer (Ctrl+Y).

import { normalizarConfig, type Configuracion } from '../config/configuracion';
import { abrirMenu, type SeccionMenu } from '../menu/menu';
import { crearEscena, type Escena, type OpcionesEscena } from '../tarjeta/escena';
import { formatoDe } from '../tarjeta/tarjeta';
import { dibujar as dibujarNotacion } from '../notacion/render';
import type { ValorCalculo } from '../calculo/general';
import { ErrorFormula, leerFormula as leerFormulaPropia, simbolo, valorEscrito } from './formula';
import { aEscena, leerCondicion, nuevoId, textoDeNodo, type CalculoDeAfuera, type MarcoEditor, type NodoEditor, type Programa, type Problema, type Resultado } from './programa';

/** Cómo quedó el editor después de un cambio, para lo que agrega la app. */
export interface EstadoEditor {
  programa: Programa;
  /** el valor de cada nodo, por id (números, complejos, listas, matrices, textos, VERDADERO/FALSO) */
  valores: Record<string, ValorCalculo>;
  problemas: Problema[];
  escena: Escena;
}

/** Los lugares del editor para lo propio de la app: un gráfico, comparar valores, plantillas… */
export interface AgregadosEditor {
  /** al final de la barra, después de los botones del editor (plantillas, por ejemplo): se llama una vez */
  barra?: (lugar: HTMLElement, editor: Editor) => void;
  /** debajo del esquema (un gráfico, una tabla para comparar valores): se llama al empezar y con cada cambio */
  panel?: (lugar: HTMLElement, estado: EstadoEditor, editor: Editor) => void;
  /** secciones que se suman al menú de un nodo (clic derecho) */
  menuNodo?: (id: string, editor: Editor) => SeccionMenu[];
  /** secciones que se suman al menú del fondo */
  menuFondo?: (editor: Editor) => SeccionMenu[];
}

export interface OpcionesEditor extends Omit<OpcionesEscena, 'edicion'> {
  /** se llama con cada cambio (para guardar el programa) */
  alCambiar?: (p: Programa) => void;
  /** el título del esquema: lo usan el PDF, la revisión y los lectores de pantalla; se conserva al editar */
  titulo?: string;
  /** para una app con su propio cálculo: cómo leer sus fórmulas y cómo calcular cada nodo */
  calculoPropio?: CalculoDeAfuera;
  /** lo que agrega la app: en la barra, debajo del esquema y en los menús */
  agregados?: AgregadosEditor;
}

export interface Editor {
  raiz: HTMLElement;
  programa(): Programa;
  /** agrega un nodo escrito como texto («x = 3», «y = 2x + 1»); devuelve el error, si lo hay */
  agregar(texto: string, extra?: Partial<NodoEditor>): string | null;
  /** cambia el programa entero (una plantilla); se puede deshacer. Devuelve el error, si lo hay */
  cargar(p: Programa): string | null;
  /** cómo quedó después del último cambio: el programa, sus valores y sus problemas */
  estado(): EstadoEditor;
  deshacer(): void;
  rehacer(): void;
  redibujar(): void;
  escena(): Escena;
}

/** la escala real de un elemento en pantalla (un CSS zoom o un transform de algún contenedor) */
const escalaDe = (e: HTMLElement) => (e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1);
const SVG = 'http://www.w3.org/2000/svg';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  e.append(...hijos);
  return e;
}

export function crearEditor(inicial: Programa, opciones: OpcionesEditor = {}): Editor {
  const { alCambiar, titulo, calculoPropio, agregados = {}, ...resto } = opciones;
  // las fórmulas se leen con el lector de la app, si tiene uno
  const leerFormula = calculoPropio?.leer ?? leerFormulaPropia;
  let config: Configuracion = normalizarConfig(resto).config;
  let programa: Programa = structuredClone(inicial);
  const historia: string[] = [JSON.stringify(programa)];
  let posicion = 0;
  let escena!: Escena;
  let ultimo: Resultado;

  const raiz = el('div', 'edt');
  raiz.tabIndex = -1;
  const barra = el('div', 'edt-barra');
  barra.setAttribute('role', 'toolbar');
  barra.setAttribute('aria-label', 'Editor de nodos');
  const boton = (ic: SVGSVGElement, nombre: string, accion: () => void) => {
    const b = el('button', 'edt-boton', ic);
    b.type = 'button';
    b.dataset.globo = nombre;
    b.setAttribute('aria-label', nombre);
    b.onclick = accion;
    return b;
  };
  const icono2 = (d: string) => {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 16 16');
    s.setAttribute('class', 'grf-icono');
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    s.append(p);
    return s;
  };
  const bMas = boton(icono2('M8 3v10M3 8h10'), 'Agregar un nodo (N)', () => abrirRapido());
  const bDes = boton(icono2('M5.5 4 2.5 7l3 3M3 7h7a3.5 3.5 0 0 1 0 7H8'), 'Deshacer (Ctrl+Z)', () => deshacer());
  const bReh = boton(icono2('M10.5 4l3 3-3 3M13 7H6a3.5 3.5 0 0 0 0 7h2'), 'Rehacer (Ctrl+Y)', () => rehacer());
  barra.append(bMas, bDes, bReh);
  // los lugares de la app: el de la barra y el de debajo del esquema
  const lugarBarra = el('div', 'edt-barra-app');
  const lugarPanel = el('div', 'edt-panel');
  if (agregados.barra) barra.append(lugarBarra);
  const lugar = el('div', 'edt-esquema');
  const avisos = el('ul', 'edt-problemas');
  avisos.setAttribute('aria-live', 'polite');
  const mensaje = el('p', 'edt-mensaje');
  mensaje.setAttribute('aria-live', 'polite');
  raiz.append(barra, lugar, mensaje, avisos);
  if (agregados.panel) raiz.append(lugarPanel);
  const deLaApp = (e: Event) => lugarBarra.contains(e.target as Node) || lugarPanel.contains(e.target as Node);

  // ---------------------------------------------------------------- cambios con historia
  function cambiar(nuevo: Programa): string | null {
    try {
      aEscena(nuevo, config.notaciones, formatoDe(config.notaciones), calculoPropio);
    } catch (e) {
      const m = e instanceof ErrorFormula ? e.message : 'no se pudo aplicar el cambio';
      mensaje.textContent = `No se hizo el cambio: ${m}.`;
      return m;
    }
    programa = nuevo;
    historia.splice(posicion + 1);
    historia.push(JSON.stringify(programa));
    posicion = historia.length - 1;
    mensaje.textContent = '';
    dibujar();
    alCambiar?.(programa);
    return null;
  }
  const conNodo = (id: string, f: (n: NodoEditor) => NodoEditor | null) => {
    let borrado = false;
    const nodos = programa.nodos.flatMap((n) => {
      if (n.id !== id) return [n];
      const r = f({ ...n });
      borrado = !r;
      return r ? [r] : [];
    });
    const marcos = borrado ? (programa.marcos ?? []).map((m) => ({ ...m, nodos: m.nodos.filter((x) => x !== id) })).filter((m) => m.nodos.length) : programa.marcos;
    return cambiar({ ...programa, nodos, marcos });
  };
  const conMarcos = (f: (ms: MarcoEditor[]) => MarcoEditor[]) => cambiar({ ...programa, marcos: f(structuredClone(programa.marcos ?? [])).filter((m) => m.nodos.length) });

  function deshacer() {
    if (posicion === 0) return;
    posicion--;
    programa = JSON.parse(historia[posicion]);
    dibujar();
    alCambiar?.(programa);
  }
  function rehacer() {
    if (posicion >= historia.length - 1) return;
    posicion++;
    programa = JSON.parse(historia[posicion]);
    dibujar();
    alCambiar?.(programa);
  }

  function agregar(texto: string, extra: Partial<NodoEditor> = {}): string | null {
    try {
      leerFormula(texto);
    } catch (e) {
      const m = e instanceof Error ? e.message : 'no se pudo leer';
      mensaje.textContent = `No se agregó: ${m}.`;
      return m;
    }
    return cambiar({ ...programa, nodos: [...programa.nodos, { id: nuevoId(), texto, ...extra }] });
  }

  // ---------------------------------------------------------------- menús de cada nodo y del fondo
  const nombreDe = (n: NodoEditor) => {
    try {
      return leerFormula(textoDeNodo(n)).nombre;
    } catch {
      return null;
    }
  };
  function menuNodo(id: string): SeccionMenu[] {
    const n = programa.nodos.find((x) => x.id === id);
    if (!n) return [];
    let l: ReturnType<typeof leerFormula> | null = null;
    try {
      l = leerFormula(textoDeNodo(n));
    } catch {
      /* se puede corregir desde el campo */
    }
    const dato = !n.alto && !!l && valorEscrito(l) !== undefined;
    const items: SeccionMenu['items'] = [
      { tipo: 'texto', etiqueta: dato ? 'Dato' : 'Fórmula', valor: n.texto, ayuda: dato ? 'x = 3' : 'y = 2·x + 1', alCambiar: (t) => conNodo(id, (m) => ({ ...m, texto: t })) },
    ];
    if (!dato) items.push({ tipo: 'texto', etiqueta: 'Título', valor: n.titulo ?? '', alCambiar: (t) => conNodo(id, (m) => ({ ...m, titulo: t || undefined })) });
    items.push({ tipo: 'texto', etiqueta: 'Unidad', valor: n.unidad ?? '', ayuda: 'm, t/m, kN…', alCambiar: (t) => conNodo(id, (m) => ({ ...m, unidad: t || undefined })) });
    // un dato: su valor de prueba (reemplaza al escrito para probar el programa)
    const nombre = l?.nombre ?? null;
    if (dato && nombre && l?.constante !== null) items.push({ tipo: 'numero', etiqueta: 'Valor de prueba', valor: programa.prueba?.[nombre] ?? null, vacio: 'el escrito', alCambiar: (z) => {
      const prueba = { ...(programa.prueba ?? {}) };
      if (z === null) delete prueba[nombre];
      else prueba[nombre] = z;
      cambiar({ ...programa, prueba: Object.keys(prueba).length ? prueba : undefined });
    } });
    // una salida del programa con nombre: una píldora al final de su cable
    if (nombre && !n.alto) {
      const sal = programa.salidas?.find((x) => x.variable === nombre);
      items.push({ tipo: 'texto', etiqueta: 'Salida del programa', valor: sal?.nombre ?? '', ayuda: 'un nombre (vacío: no es salida)', alCambiar: (t) => {
        const resto = (programa.salidas ?? []).filter((x) => x.variable !== nombre);
        cambiar({ ...programa, salidas: t.trim() ? [...resto, { nombre: t.trim(), variable: nombre }] : resto.length ? resto : undefined });
      } });
    }
    const secciones: SeccionMenu[] = [{ titulo: 'Editar', items }];
    // entradas: cada variable, conectada por nombre o a mano
    if (l && !dato && l.variables.length) {
      const otros = programa.nodos.filter((x) => x.id !== id).map((x) => [x.id, `${nombreDe(x) ?? '?'}  (${x.texto})`] as [string, string]);
      secciones.push({ titulo: 'Entradas', items: l.variables.map((x) => ({
        tipo: 'lista' as const, etiqueta: x, valor: n.vinculos?.[x] ?? '', opciones: [['', 'por nombre'] as [string, string], ...otros],
        alCambiar: (de: string) => conNodo(id, (m) => {
          const v = { ...(m.vinculos ?? {}) };
          if (de) v[x] = de;
          else delete v[x];
          return { ...m, vinculos: Object.keys(v).length ? v : undefined };
        }),
      })) });
    }
    // marcos Iterar: meter o sacar la ecuación
    if (l || n.alto) {
      const marcos = programa.marcos ?? [];
      const suyo = marcos.find((m) => m.nodos.includes(id));
      const items: SeccionMenu['items'] = suyo
        ? [{ tipo: 'accion', etiqueta: suyo.titulo ? `Sacar del marco «${suyo.titulo}»` : 'Sacar del marco', accion: () => conMarcos((ms) => ms.map((m) => ({ ...m, nodos: m.nodos.filter((x) => x !== id) }))) }]
        : [
            { tipo: 'accion', etiqueta: 'Meter en un marco Iterar nuevo', accion: () => conMarcos((ms) => [...ms, { id: nuevoId(), nodos: [id], tolerancia: 1e-9, maximo: 100 }]) },
            { tipo: 'accion', etiqueta: 'Meter en un marco Para cada nuevo', accion: () => {
              // la lista: el primer dato que es una lista
              const lista = programa.nodos.map((x) => { try { const y = leerFormula(textoDeNodo(x)); return y.lista ? y.nombre : null; } catch { return null; } }).find((x) => !!x) ?? undefined;
              conMarcos((ms) => [...ms, { id: nuevoId(), tipo: 'paraCada', nodos: [id], lista, elemento: 'x', resultado: id }]);
            } },
            ...marcos.map((m) => ({ tipo: 'accion' as const, etiqueta: m.titulo ? `Meter en el marco «${m.titulo}»` : `Meter en el marco de ${m.nodos.map((x) => nombreDe(programa.nodos.find((n) => n.id === x)!) ?? '?').join(', ')}`, accion: () => conMarcos((ms) => ms.map((x) => (x.id === m.id ? { ...x, nodos: [...x.nodos, id] } : x))) })),
          ];
      // adentro de un Iterar, un nodo puede ser una condición de alto
      if (suyo && suyo.tipo !== 'paraCada') items.push({ tipo: 'casilla', etiqueta: 'Es una condición de alto (n = 1, abs(x − 2) < 0,001)', valor: !!n.alto, alCambiar: (z) => {
        if (z) {
          try {
            leerCondicion(n.texto, {}, undefined, calculoPropio?.leer);
          } catch (e) {
            mensaje.textContent = `No es una condición: ${e instanceof Error ? e.message : 'no se entiende'}.`;
            return;
          }
        }
        conNodo(id, (m) => ({ ...m, alto: z || undefined }));
      } });
      items.push({ tipo: 'nota', texto: 'Adentro de un marco, una ecuación que vuelve a calcular una variable de afuera (x = (x + a/x)/2, con x = 1 afuera) es un estado: se repite vuelta tras vuelta. En un Iterar, k es la vuelta; en un Para cada, x es el elemento e i su posición.' });
      secciones.push({ titulo: 'Iterar', items });
    }
    secciones.push(...(agregados.menuNodo?.(id, editor) ?? []));
    secciones.push({ items: [{ tipo: 'accion', etiqueta: 'Borrar este nodo', accion: () => conNodo(id, () => null) }] });
    return secciones;
  }
  function menuMarco(id: string): SeccionMenu[] {
    const m = (programa.marcos ?? []).find((x) => x.id === id);
    if (!m) return [];
    const con = (f: (x: MarcoEditor) => MarcoEditor) => conMarcos((ms) => ms.map((x) => (x.id === id ? f(x) : x)));
    // Para cada: la lista, el nombre del elemento, el nodo que da el resultado y el nombre de la lista que sale
    if (m.tipo === 'paraCada') return [{ titulo: 'Editar el marco Para cada', items: [
      { tipo: 'texto', etiqueta: 'Título', valor: m.titulo ?? '', alCambiar: (t) => con((x) => ({ ...x, titulo: t || undefined })) },
      { tipo: 'texto', etiqueta: 'Lista', valor: m.lista ?? '', ayuda: 'un dato como N = [6; 7; 27]', alCambiar: (t) => con((x) => ({ ...x, lista: t.trim() || undefined })) },
      { tipo: 'texto', etiqueta: 'Elemento', valor: m.elemento ?? 'x', alCambiar: (t) => con((x) => ({ ...x, elemento: t.trim() || undefined })) },
      { tipo: 'lista', etiqueta: 'Resultado de cada vuelta', valor: m.resultado ?? '', opciones: [['', '(ninguno)'], ...m.nodos.map((x) => [x, programa.nodos.find((y) => y.id === x)?.texto ?? x] as [string, string])], alCambiar: (r) => con((x) => ({ ...x, resultado: r || undefined })) },
      { tipo: 'texto', etiqueta: 'Nombre de la lista que sale', valor: m.salida ?? '', ayuda: 'P', alCambiar: (t) => con((x) => ({ ...x, salida: t.trim() || undefined })) },
      { tipo: 'accion', etiqueta: 'Deshacer el marco (dejar sus ecuaciones afuera)', accion: () => conMarcos((ms) => ms.filter((x) => x.id !== id)) },
    ] }];
    return [{ titulo: 'Editar el marco', items: [
      { tipo: 'texto', etiqueta: 'Título', valor: m.titulo ?? '', alCambiar: (t) => con((x) => ({ ...x, titulo: t || undefined })) },
      { tipo: 'texto', etiqueta: 'Hasta que', valor: m.condicion ?? '', ayuda: 'n = 1   ·   abs(x − 2) < 0,001', alCambiar: (t) => {
        if (t.trim()) {
          try {
            leerCondicion(t, {}, undefined, calculoPropio?.leer);
          } catch (e) {
            mensaje.textContent = `No se cambió la condición: ${e instanceof Error ? e.message : 'no se entiende'}.`;
            return;
          }
        }
        con((x) => ({ ...x, condicion: t.trim() || undefined }));
      } },
      { tipo: 'numero', etiqueta: 'Tolerancia', valor: m.tolerancia ?? null, min: 0, vacio: 'no mirar', alCambiar: (z) => con((x) => ({ ...x, tolerancia: z })) },
      { tipo: 'numero', etiqueta: 'Máximo de vueltas', valor: m.maximo ?? 100, min: 1, max: 1000, paso: 1, alCambiar: (z) => con((x) => ({ ...x, maximo: z ?? 100 })) },
      { tipo: 'accion', etiqueta: 'Deshacer el marco (dejar sus ecuaciones afuera)', accion: () => conMarcos((ms) => ms.filter((x) => x.id !== id)) },
    ] }];
  }
  function menuFondo(x: number, y: number): SeccionMenu[] {
    return [{ titulo: 'Editor', items: [
      { tipo: 'accion', etiqueta: 'Agregar un nodo aquí…', accion: () => abrirRapido(x, y) },
      { tipo: 'accion', etiqueta: 'Deshacer', accion: deshacer },
      { tipo: 'accion', etiqueta: 'Rehacer', accion: rehacer },
    ] }, ...(agregados.menuFondo?.(editor) ?? [])];
  }

  // ---------------------------------------------------------------- cuadro rápido
  function abrirRapido(x?: number, y?: number) {
    raiz.querySelector('.edt-rapido')?.remove();
    const caja = el('form', 'edt-rapido');
    const campo = el('input');
    campo.type = 'text';
    campo.placeholder = 'x = 3   ·   y = 2x + 1   ·   f = q_v·H^4/(8·E·ΣJ)';
    campo.setAttribute('aria-label', 'Nuevo nodo: un dato (x = 3) o una ecuación (y = 2x + 1)');
    const ayuda = el('p', 'edt-ayuda', 'Enter agrega; Escape cierra. Las variables se conectan solas con el nodo que se llama igual.');
    caja.append(campo, ayuda);
    const R = raiz.getBoundingClientRect();
    const z = escalaDe(raiz);
    if (x !== undefined && y !== undefined) {
      caja.style.left = `${Math.max(8, Math.min((x - R.left) / z, R.width / z - 380))}px`;
      caja.style.top = `${Math.max(48, (y - R.top) / z)}px`;
    }
    caja.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!campo.value.trim()) return;
      const error = agregar(campo.value.trim());
      if (error) ayuda.textContent = `No se agregó: ${error}.`;
      else caja.remove();
    });
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        caja.remove();
        raiz.focus();
      }
    });
    raiz.append(caja);
    campo.focus();
  }

  // ---------------------------------------------------------------- arrastrar un cable para conectar
  function conectar(desde: string, haciaTarjeta: string, x: number, y: number) {
    const destino = programa.nodos.find((n) => n.id === haciaTarjeta);
    const origen = programa.nodos.find((n) => n.id === desde);
    if (!destino || !origen || desde === haciaTarjeta) return;
    let vars: string[] = [];
    try {
      vars = leerFormula(textoDeNodo(destino)).variables;
    } catch {
      return;
    }
    const nombre = nombreDe(origen);
    const elegir = (variable: string) => conNodo(haciaTarjeta, (m) => ({ ...m, vinculos: { ...(m.vinculos ?? {}), [variable]: desde } }));
    if (nombre && vars.includes(nombre)) return elegir(nombre);
    if (vars.length === 1) return elegir(vars[0]);
    if (!vars.length) {
      mensaje.textContent = 'Esa tarjeta no tiene variables para conectar.';
      return;
    }
    // varias variables: se elige cuál
    abrirMenu(x, y, 'Conectar a…', [{ items: vars.map((v) => ({ tipo: 'accion' as const, etiqueta: '', antes: dibujarNotacion(simbolo(v), config.notaciones), accion: () => elegir(v) })) }], escena.raiz);
  }
  let arrastre: { desde: string; linea: SVGLineElement; capa: SVGSVGElement } | null = null;
  raiz.addEventListener('pointerdown', (e) => {
    const pt = (e.target as Element).closest?.('.pt.sale') as SVGElement | null;
    if (!pt || !pt.dataset.nodo) return;
    e.preventDefault();
    const capa = document.createElementNS(SVG, 'svg');
    capa.setAttribute('class', 'edt-arrastre');
    const linea = document.createElementNS(SVG, 'line');
    const b = pt.getBoundingClientRect();
    const R = raiz.getBoundingClientRect();
    const z = escalaDe(raiz);
    const [x0, y0] = [((b.left + b.right) / 2 - R.left) / z, ((b.top + b.bottom) / 2 - R.top) / z];
    for (const [k, v] of Object.entries({ x1: x0, y1: y0, x2: x0, y2: y0 })) linea.setAttribute(k, String(v));
    linea.setAttribute('stroke', pt.getAttribute('stroke') ?? 'currentColor');
    capa.append(linea);
    raiz.append(capa);
    arrastre = { desde: pt.dataset.nodo, linea, capa };
    raiz.setPointerCapture(e.pointerId);
  });
  raiz.addEventListener('pointermove', (e) => {
    if (!arrastre) return;
    const R = raiz.getBoundingClientRect();
    const z = escalaDe(raiz);
    arrastre.linea.setAttribute('x2', String((e.clientX - R.left) / z));
    arrastre.linea.setAttribute('y2', String((e.clientY - R.top) / z));
  });
  raiz.addEventListener('pointerup', (e) => {
    if (!arrastre) return;
    const a = arrastre;
    arrastre = null;
    a.capa.remove();
    const debajo = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.tj');
    if (debajo?.dataset.n) conectar(a.desde, debajo.dataset.n, e.clientX, e.clientY);
  });

  // ---------------------------------------------------------------- teclado y doble clic
  raiz.addEventListener('keydown', (e) => {
    const enCampo = (e.target as HTMLElement).closest('input, textarea, select');
    if (enCampo || deLaApp(e)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) rehacer();
      else deshacer();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      rehacer();
    } else if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      abrirRapido();
    } else if (e.key === 'Delete') {
      const id = (e.target as HTMLElement).closest<HTMLElement>('.tj, .dato')?.dataset;
      const nodo = id?.n ?? id?.out;
      if (nodo) conNodo(nodo, () => null);
    }
  });
  raiz.addEventListener('dblclick', (e) => {
    if (deLaApp(e)) return;
    if ((e.target as HTMLElement).closest('.tj, .dato, .grf-marco, .mrc, input, button')) return;
    abrirRapido(e.clientX, e.clientY);
  });

  // ---------------------------------------------------------------- dibujo
  function dibujar() {
    const r = aEscena(programa, config.notaciones, formatoDe(config.notaciones), calculoPropio);
    ultimo = r;
    // cada cambio arma la escena de nuevo: lo plegado y lo abierto a mano se conserva
    const antes = escena as Escena | undefined;
    const [plegadas, abiertos] = antes ? [antes.plegadas, antes.abiertos] : [resto.plegadas, resto.abiertos];
    escena = crearEscena(r.escena, {
      // (las opciones de la escena que dio la app: chispa, alTocar, conPanel…)
      ...resto,
      ...config,
      elecciones: undefined,
      plegadas,
      abiertos,
      edicion: { menuNodo, menuFondo, menuMarco },
      alCambiarConfig: (c) => {
        config = c;
        resto.alCambiarConfig?.(c);
      },
      // con `mover`, los nodos se mueven a mano y sus posiciones se guardan con el programa
      mover: resto.mover,
      alMover: (pos) => {
        programa = { ...programa, posiciones: pos };
        historia.splice(posicion + 1);
        historia.push(JSON.stringify(programa));
        posicion = historia.length - 1;
        bDes.disabled = false;
        alCambiar?.(programa);
        resto.alMover?.(pos);
      },
    });
    // cada cambio arma el esquema de nuevo: conserva su título
    if (titulo) escena.raiz.dataset.titulo = titulo;
    lugar.replaceChildren(escena.raiz);
    mostrarProblemas(r.problemas);
    bDes.disabled = posicion === 0;
    bReh.disabled = posicion >= historia.length - 1;
    if (raiz.isConnected) requestAnimationFrame(() => escena.redibujar());
    agregados.panel?.(lugarPanel, estado(), editor);
  }
  const estado = (): EstadoEditor => ({ programa, valores: ultimo.resultados, problemas: ultimo.problemas, escena });
  function mostrarProblemas(ps: Problema[]) {
    avisos.replaceChildren(...ps.map((p) => el('li', '', p.texto)));
    ps.forEach((p) => escena.raiz.querySelector(`[data-n="${p.nodo}"], [data-out="${p.nodo}"]`)?.classList.add('con-problema'));
    if (!programa.nodos.length) avisos.append(el('li', 'edt-vacio', 'Doble clic en el fondo (o la tecla N) para agregar el primer nodo: un dato como «x = 3» o una ecuación como «y = 2x + 1».'));
  }
  const editor: Editor = {
    raiz,
    programa: () => programa,
    agregar,
    cargar: (p) => cambiar(structuredClone(p)),
    estado,
    deshacer,
    rehacer,
    redibujar: () => escena.redibujar(),
    escena: () => escena,
  };
  dibujar();
  agregados.barra?.(lugarBarra, editor);
  return editor;
}
