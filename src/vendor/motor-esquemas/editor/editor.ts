// Editor de nodos: un esquema que se arma escribiendo. Los nodos se agregan con el cuadro rápido
// (doble clic en el fondo, la tecla N o el botón +), se editan y se borran con el clic derecho, y las
// entradas se conectan solas por nombre o arrastrando un cable desde una salida hasta una tarjeta.
// Cada cambio se calcula en vivo y se puede deshacer (Ctrl+Z) y rehacer (Ctrl+Y).

import { normalizarConfig, type Configuracion } from '../config/configuracion';
import { abrirMenu, type SeccionMenu } from '../menu/menu';
import { estadoFinal, historial, resultadosDe, salidaMarco } from '../tarjeta/marco';
import { crearEscena, type Escena, type OpcionesEscena } from '../tarjeta/escena';
import { formatoDe } from '../tarjeta/tarjeta';
import { dibujar as dibujarNotacion } from '../notacion/render';
import type { ValorCalculo } from '../calculo/general';
import { esFraccion, textoDeFraccion, type Elemento } from '../tarjeta/valores';
import { ErrorFormula, leerFormula as leerFormulaPropia, simbolo, valorEscrito } from './formula';
import { aEscena, leerCondicion, MAXIMO_DE_VUELTAS, nuevoId, renombrarEntrada, textoDeNodo, type CalculoDeAfuera, type EntradaPrograma, type MarcoEditor, type NodoEditor, type Programa, type Problema, type Resultado } from './programa';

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
  /** secciones que se suman al menú de un nodo o de una entrada del programa («entrada:nombre»), con el clic derecho */
  menuNodo?: (id: string, editor: Editor) => SeccionMenu[];
  /** secciones que se suman al menú de un marco (Iterar o Para cada) */
  menuMarco?: (id: string, editor: Editor) => SeccionMenu[];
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
    const marcos = borrado ? limpiar(programa.marcos ?? [], nodos) : programa.marcos;
    return cambiar({ ...programa, nodos, marcos });
  };
  /** los marcos sin lo que ya no existe: un marco que queda vacío se va, también del que lo contiene (si dice sus estados, queda: se está armando) */
  const limpiar = (marcos: MarcoEditor[], nodos = programa.nodos): MarcoEditor[] => {
    const ids = new Set([...nodos.map((n) => n.id), ...marcos.map((m) => m.id)]);
    const r = marcos.map((m) => (m.nodos.every((x) => ids.has(x)) ? m : { ...m, nodos: m.nodos.filter((x) => ids.has(x)) })).filter((m) => m.nodos.length || m.estados?.length);
    return r.length === marcos.length ? r : limpiar(r, nodos);
  };
  const conMarcos = (f: (ms: MarcoEditor[]) => MarcoEditor[]) => cambiar({ ...programa, marcos: limpiar(f(structuredClone(programa.marcos ?? []))) });
  /** el marco donde está un nodo u otro marco */
  const marcoDe = (id: string) => (programa.marcos ?? []).find((m) => m.nodos.includes(id));
  /** pasa un nodo o un marco a otro marco (null: afuera de todos) */
  const mover = (ms: MarcoEditor[], id: string, a: string | null) => ms.map((m) => {
    const nodos = m.nodos.filter((x) => x !== id);
    return { ...m, nodos: m.id === a ? [...nodos, id] : nodos };
  });
  /** pasa un nodo o un marco a un marco nuevo, que queda donde estaba */
  const envolver = (id: string, nuevo: Partial<MarcoEditor>) => conMarcos((ms) => {
    const marco: MarcoEditor = { id: nuevoId(), nodos: [id], ...nuevo };
    return [...ms.map((m) => ({ ...m, nodos: m.nodos.map((x) => (x === id ? marco.id : x)) })), marco];
  });
  /** un marco, como se lo nombra en los menús: su título, o lo que calcula */
  const nombreDeMarco = (m: MarcoEditor): string => m.titulo ?? (m.nodos.flatMap((x) => {
    const n = programa.nodos.find((y) => y.id === x);
    const hijo = (programa.marcos ?? []).find((y) => y.id === x);
    return n ? [nombreDe(n) ?? '?'] : hijo ? [nombreDeMarco(hijo)] : [];
  }).join(', ') || (m.tipo === 'paraCada' ? 'Para cada' : 'Iterar'));
  /** lo que sale de un marco y se puede usar afuera: id y cómo se lo nombra en un menú */
  const salenDe = (m: MarcoEditor): [string, string][] => {
    const de = `del marco «${nombreDeMarco(m)}»`;
    if (m.tipo === 'paraCada') return m.resultado ? [[resultadosDe(m.id), `lista de resultados ${de}`]] : [];
    const estados = ultimo.escena.marcos?.find((x) => x.id === m.id)?.estados.map((x) => x.id) ?? [];
    return [
      ...estados.map((x): [string, string] => [estadoFinal(m.id, x), `valor final de ${x} ${de}`]),
      [salidaMarco(m.id, 'vueltas'), `vueltas ${de}`], [salidaMarco(m.id, 'motivo'), `motivo ${de}`],
      ...estados.map((x): [string, string] => [historial(m.id, x), `historial de ${x} ${de}`]),
    ];
  };
  /** si `id` está adentro de `m`, directamente o en un marco de adentro */
  const contiene = (m: MarcoEditor, id: string): boolean => m.nodos.some((x) => x === id || (programa.marcos ?? []).some((y) => y.id === x && contiene(y, id)));
  /** «Meter en un marco» y «Sacar», iguales para un nodo y para un marco */
  const accionesDeMarco = (id: string): SeccionMenu['items'] => {
    const suyo = marcoDe(id);
    const propio = (programa.marcos ?? []).find((m) => m.id === id);
    const n = programa.nodos.find((x) => x.id === id);
    const items: SeccionMenu['items'] = [];
    if (suyo) items.push({ tipo: 'accion', etiqueta: `Sacar del marco «${nombreDeMarco(suyo)}»`, accion: () => conMarcos((ms) => mover(ms, id, marcoDe(suyo.id)?.id ?? null)) });
    // la lista: el primer dato que es una lista; el resultado de cada vuelta: el nodo, o cómo termina el marco
    const lista = programa.nodos.map((x) => { try { const y = leerFormula(textoDeNodo(x)); return y.lista ? y.nombre : null; } catch { return null; } }).find((x) => !!x) ?? undefined;
    items.push(
      { tipo: 'accion', etiqueta: 'Meter en un marco Iterar nuevo', accion: () => envolver(id, { tolerancia: 1e-9, maximo: 100 }) },
      { tipo: 'accion', etiqueta: 'Meter en un marco Para cada nuevo', accion: () => envolver(id, { tipo: 'paraCada', lista, elemento: 'x', resultado: n ? id : salenDe(propio!)[0]?.[0] }) },
      ...(programa.marcos ?? []).filter((m) => m !== suyo && m !== propio && !(propio && contiene(propio, m.id))).map((m) => ({
        tipo: 'accion' as const, etiqueta: `Meter en el marco «${nombreDeMarco(m)}»`, accion: () => conMarcos((ms) => mover(ms, id, m.id)),
      })),
    );
    return items;
  };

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
  /** un valor de prueba, como se escribe en el menú: 3,5 · [6; 7] · 3 + 4i */
  const textoDeValor = (v: ValorCalculo | undefined): string => {
    const n = (x: number) => String(x).replace('.', ',');
    if (v === undefined) return '';
    if (typeof v === 'number') return n(v);
    if (typeof v === 'string') return v;
    if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
    if (esFraccion(v)) return textoDeFraccion(v);
    if (Array.isArray(v)) return `[${(v as (Elemento | Elemento[])[]).map((x) => (Array.isArray(x) ? x.map(textoDeValor).join(' ') : textoDeValor(x))).join('; ')}]`;
    return `${n(v.re)} ${v.im < 0 ? '-' : '+'} ${n(Math.abs(v.im))}i`;
  };
  /** una entrada del programa: su nombre, su valor de prueba, su unidad y su descripción */
  function menuEntrada(id: string): SeccionMenu[] {
    const nombre = id.slice('entrada:'.length);
    const entradas = programa.entradas ?? [];
    const i = entradas.findIndex((x) => x.nombre === nombre);
    if (i < 0) return [];
    const en = entradas[i];
    const poner = (xs: EntradaPrograma[]) => cambiar({ ...programa, entradas: xs.length ? xs : undefined });
    const con = (parcial: Partial<EntradaPrograma>) => poner(entradas.map((x, j) => (j === i ? { ...x, ...parcial } : x)));
    const correr = (d: number) => {
      const xs = [...entradas];
      xs.splice(i + d, 0, ...xs.splice(i, 1));
      poner(xs);
    };
    const items: SeccionMenu['items'] = [
      { tipo: 'texto', etiqueta: 'Nombre', valor: en.nombre, alCambiar: (t) => {
        const nuevo = t.trim();
        let vale = !!nuevo && !entradas.some((x, j) => j !== i && x.nombre === nuevo);
        try {
          const l = leerFormula(nuevo);
          vale &&= l.variables.length === 1 && l.variables[0] === nuevo;
        } catch {
          vale = false;
        }
        if (!vale) {
          mensaje.textContent = `No se cambió el nombre: «${nuevo}» no es el nombre de una variable, o ya lo tiene otra entrada.`;
          return;
        }
        if (nuevo === en.nombre) return;
        // también en todo lo que la usa: las fórmulas, los marcos y las salidas
        let r: Programa;
        try {
          r = renombrarEntrada(programa, en.nombre, nuevo, calculoPropio);
        } catch (e) {
          mensaje.textContent = `No se cambió el nombre: ${e instanceof Error ? e.message : 'no se entiende'}.`;
          return;
        }
        cambiar(r);
      } },
      { tipo: 'texto', etiqueta: 'Valor de prueba', valor: textoDeValor(en.prueba), ayuda: '3,5   ·   [6; 7; 27]   ·   3 + 4i', alCambiar: (t) => {
        if (!t.trim()) return void con({ prueba: undefined });
        try {
          const v = valorEscrito(leerFormula(t.trim()));
          if (v === undefined) throw new ErrorFormula('tiene que ser un valor, no una fórmula');
          con({ prueba: v });
        } catch (e) {
          mensaje.textContent = `No se cambió el valor de prueba: ${e instanceof Error ? e.message : 'no se entiende'}.`;
        }
      } },
      { tipo: 'texto', etiqueta: 'Unidad', valor: en.unidad ?? '', ayuda: 'm, t/m, kN…', alCambiar: (t) => con({ unidad: t || undefined }) },
      { tipo: 'texto', etiqueta: 'Descripción', valor: en.descripcion ?? '', alCambiar: (t) => con({ descripcion: t || undefined }) },
    ];
    if (i > 0) items.push({ tipo: 'accion', etiqueta: 'Pasar antes', accion: () => correr(-1) });
    if (i < entradas.length - 1) items.push({ tipo: 'accion', etiqueta: 'Pasar después', accion: () => correr(1) });
    return [
      { titulo: `Entrada ${i + 1} del programa`, items }, ...(agregados.menuNodo?.(id, editor) ?? []),
      { items: [{ tipo: 'accion', etiqueta: 'Borrar esta entrada', accion: () => poner(entradas.filter((_, j) => j !== i)) }] },
    ];
  }
  /** los tramos de un nodo: cada valor con su condición, para cambiarlos, ordenarlos, sacarlos o agregar otro */
  function menuTramos(n: NodoEditor, variables: string[]): SeccionMenu[] {
    const con = (f: (t: NonNullable<NodoEditor['tramos']>) => NonNullable<NodoEditor['tramos']>) => conNodo(n.id, (m) => ({ ...m, tramos: f(structuredClone(m.tramos!)) }));
    const condicion = `${variables[0] ?? 'x'} > 0`;
    if (!n.tramos) {
      const i = n.texto.indexOf('=');
      if (n.alto || i < 0 || !variables.length) return [];
      const [nombre, valor] = [n.texto.slice(0, i).trim(), n.texto.slice(i + 1).trim()];
      return [{ titulo: 'Tramos', items: [{ tipo: 'accion', etiqueta: 'Escribir por tramos', accion: () => conNodo(n.id, (m) => ({ ...m, texto: nombre, tramos: { casos: [{ valor, condicion }], siNo: '0' } })) }] }];
    }
    const { casos, siNo } = n.tramos;
    const deCada = casos.map((c, i): SeccionMenu => ({ titulo: `Tramo ${i + 1}`, items: [
      { tipo: 'texto', etiqueta: 'Vale', valor: c.valor, ayuda: '2x', alCambiar: (t) => con((x) => ((x.casos[i].valor = t), x)) },
      { tipo: 'texto', etiqueta: 'Si', valor: c.condicion, ayuda: 'x < 10', alCambiar: (t) => con((x) => ((x.casos[i].condicion = t), x)) },
      ...(i > 0 ? [{ tipo: 'accion' as const, etiqueta: `Subir el tramo ${i + 1}`, accion: () => con((x) => (x.casos.splice(i - 1, 0, ...x.casos.splice(i, 1)), x)) }] : []),
      ...(i < casos.length - 1 ? [{ tipo: 'accion' as const, etiqueta: `Bajar el tramo ${i + 1}`, accion: () => con((x) => (x.casos.splice(i + 1, 0, ...x.casos.splice(i, 1)), x)) }] : []),
      ...(casos.length > 1 ? [{ tipo: 'accion' as const, etiqueta: `Sacar el tramo ${i + 1}`, accion: () => con((x) => (x.casos.splice(i, 1), x)) }] : []),
    ] }));
    return [...deCada, { titulo: 'Si no', items: [
      { tipo: 'texto', etiqueta: 'Vale', valor: siNo, ayuda: '20', alCambiar: (t) => con((x) => ({ ...x, siNo: t })) },
      { tipo: 'accion', etiqueta: 'Agregar un tramo', accion: () => con((x) => ({ ...x, casos: [...x.casos, { valor: '0', condicion }] })) },
      { tipo: 'accion', etiqueta: 'Pasar a una fórmula sola', accion: () => conNodo(n.id, (m) => ({ ...m, texto: textoDeNodo(m), tramos: undefined })) },
      { tipo: 'nota', texto: 'Se miran en orden: vale el primero cuya condición se cumple.' },
    ] }];
  }
  function menuNodo(id: string): SeccionMenu[] {
    if (id.startsWith('entrada:')) return menuEntrada(id);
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
      { tipo: 'texto', etiqueta: n.tramos ? 'Nombre' : dato ? 'Dato' : n.alto ? 'Condición' : 'Fórmula', valor: n.texto, ayuda: n.tramos ? 'y' : dato ? 'x = 3' : n.alto ? 'n = 1' : 'y = 2·x + 1', alCambiar: (t) => conNodo(id, (m) => ({ ...m, texto: t })) },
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
    if (n.tramos || (l && !dato)) secciones.push(...menuTramos(n, l?.variables ?? []));
    // entradas: cada variable, conectada por nombre o a mano
    if (l && !dato && l.variables.length) {
      const otros: [string, string][] = [
        ...(programa.entradas ?? []).map((x): [string, string] => [`entrada:${x.nombre}`, `${x.nombre}  (entrada del programa)`]),
        ...programa.nodos.filter((x) => x.id !== id && !x.alto).map((x): [string, string] => [x.id, `${nombreDe(x) ?? '?'}  (${x.texto})`]),
        // lo que sale de los otros marcos: el valor final de cada estado, las vueltas, el motivo y los historiales
        ...(programa.marcos ?? []).filter((m) => !contiene(m, id)).flatMap(salenDe),
      ];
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
      const suyo = marcoDe(id);
      const items = accionesDeMarco(id);
      // adentro de un Iterar, un nodo puede ser una condición de alto
      // (afuera, si ya lo es, solo dice si se cumple)
      if (n.alto || (suyo && suyo.tipo !== 'paraCada')) items.push({ tipo: 'casilla', etiqueta: 'Es una condición de alto (n = 1, abs(x − 2) < 0,001)', valor: !!n.alto, alCambiar: (z) => {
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
      items.push({ tipo: 'nota', texto: 'Adentro de un marco, una ecuación que vuelve a calcular una variable de afuera (x = (x + a/x)/2, con x = 1 afuera) es un estado: se repite vuelta tras vuelta. En un Iterar, k es la vuelta; en un Para cada, x es el elemento e i su posición (los nombres se cambian con el clic derecho en el marco).' });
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
    const hijos = (programa.marcos ?? []).filter((x) => m.nodos.includes(x.id));
    const anidar: SeccionMenu = { titulo: 'Un marco adentro de otro', items: accionesDeMarco(id) };
    // al deshacerlo, lo de adentro queda donde estaba el marco
    const deshacerlo: SeccionMenu['items'][number] = { tipo: 'accion', etiqueta: 'Deshacer el marco (dejar sus ecuaciones afuera)', accion: () => conMarcos((ms) => ms.filter((x) => x.id !== id).map((x) => ({ ...x, nodos: x.nodos.flatMap((y) => (y === id ? m.nodos : [y])) }))) };
    /** cambia el nombre de una salida del marco (vacío: sin nombre) */
    const nombrar = (que: 'vueltas' | 'motivo' | 'historial' | 'final', estado: string, t: string) => con((x) => {
      const nombre = t.trim() || undefined;
      const s = { ...(x.salidas ?? {}) };
      if (que === 'vueltas' || que === 'motivo') s[que] = nombre;
      else {
        const { [estado]: _, ...otros } = s[que] ?? {};
        s[que] = nombre ? { ...otros, [estado]: nombre } : Object.keys(otros).length ? otros : undefined;
      }
      return { ...x, salidas: Object.values(s).some((y) => y) ? (JSON.parse(JSON.stringify(s)) as MarcoEditor['salidas']) : undefined };
    });
    /** un nombre escrito en el marco (el elemento, la posición, la vuelta, un estado), si se puede usar */
    const nombreValido = (t: string): string | null => {
      try {
        const l = leerFormula(t.trim());
        if (l.variables.length === 1 && l.variables[0] === t.trim()) return t.trim();
      } catch {
        /* se avisa abajo */
      }
      mensaje.textContent = `«${t.trim()}» no es el nombre de una variable.`;
      return null;
    };
    const conNombreDe = (que: 'elemento' | 'posicion' | 'vuelta') => (t: string) => {
      const nombre = t.trim() ? nombreValido(t) : undefined;
      if (nombre !== null) con((x) => ({ ...x, [que]: nombre }));
    };
    // lo que sale del marco, como salida del programa (si el marco está afuera de los otros)
    const paraSalidas: SeccionMenu[] = marcoDe(id) ? [] : [{ titulo: 'Salidas del programa', items: salenDe(m).map(([de, que]): SeccionMenu['items'][number] => {
      const sal = programa.salidas?.find((x) => x.de === de);
      const corto = que.split(' del marco ')[0];
      return { tipo: 'texto', etiqueta: corto[0].toUpperCase() + corto.slice(1), valor: sal?.nombre ?? '', ayuda: 'un nombre (vacío: no es salida)', alCambiar: (t) => {
        const resto = (programa.salidas ?? []).filter((x) => x.de !== de);
        const nombre = t.trim();
        if (nombre && resto.some((x) => x.nombre === nombre)) {
          mensaje.textContent = `Ya hay una salida del programa que se llama «${nombre}».`;
          return;
        }
        const salidas = nombre ? [...resto, { nombre, variable: nombre, de }] : resto;
        cambiar({ ...programa, salidas: salidas.length ? salidas : undefined });
      } };
    }) }].filter((x) => x.items.length);
    const deLaAppEnMenu = agregados.menuMarco?.(id, editor) ?? [];
    // Para cada: la lista, el nombre del elemento, lo que se junta de cada vuelta y el nombre de la lista que sale
    if (m.tipo === 'paraCada') return [{ titulo: 'Editar el marco Para cada', items: [
      { tipo: 'texto', etiqueta: 'Título', valor: m.titulo ?? '', alCambiar: (t) => con((x) => ({ ...x, titulo: t || undefined })) },
      { tipo: 'texto', etiqueta: 'Lista', valor: m.lista ?? '', ayuda: 'N   ·   2·N   ·   [6; 7; 27]', alCambiar: (t) => con((x) => ({ ...x, lista: t.trim() || undefined })) },
      { tipo: 'texto', etiqueta: 'Elemento', valor: m.elemento ?? 'x', alCambiar: conNombreDe('elemento') },
      { tipo: 'texto', etiqueta: 'Posición', valor: m.posicion ?? '', ayuda: 'i', alCambiar: conNombreDe('posicion') },
      { tipo: 'casilla', etiqueta: 'De una matriz, recorrer elemento por elemento (no por filas)', valor: m.recorre === 'elementos', alCambiar: (z) => con((x) => ({ ...x, recorre: z ? 'elementos' : undefined })) },
      { tipo: 'lista', etiqueta: 'Resultado de cada vuelta', valor: m.resultado ?? '', opciones: [['', '(ninguno)'], ...m.nodos.flatMap((x) => programa.nodos.filter((y) => y.id === x && !y.alto).map((y): [string, string] => [x, textoDeNodo(y)])), ...hijos.flatMap(salenDe)], alCambiar: (r) => con((x) => ({ ...x, resultado: r || undefined })) },
      { tipo: 'texto', etiqueta: 'Nombre de la lista que sale', valor: m.salida ?? '', ayuda: 'P', alCambiar: (t) => con((x) => ({ ...x, salida: t.trim() || undefined })) },
      deshacerlo,
    ] }, ...paraSalidas, anidar, ...deLaAppEnMenu];
    // los estados que tiene; los que dice el marco (no los que se reconocen solos) se pueden sacar
    const estados = ultimo.escena.marcos?.find((x) => x.id === id)?.estados.map((x) => x.id) ?? [];
    return [{ titulo: 'Editar el marco', items: [
      { tipo: 'texto', etiqueta: 'Título', valor: m.titulo ?? '', alCambiar: (t) => con((x) => ({ ...x, titulo: t || undefined })) },
      { tipo: 'texto', etiqueta: 'Hasta que', valor: m.condicion ?? '', ayuda: 'n = 1   ·   abs(x − 2) < 0,001   ·   ES.PAR(n)', alCambiar: (t) => {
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
      { tipo: 'numero', etiqueta: 'Máximo de vueltas', valor: m.maximo ?? 100, min: 1, max: MAXIMO_DE_VUELTAS, paso: 1, alCambiar: (z) => con((x) => ({ ...x, maximo: z ?? 100 })) },
      { tipo: 'texto', etiqueta: 'Nombre de la vuelta', valor: m.vuelta ?? '', ayuda: 'k', alCambiar: conNombreDe('vuelta') },
      { tipo: 'casilla', etiqueta: 'Parar si los valores se repiten (un ciclo)', valor: !!m.ciclo, alCambiar: (z) => con((x) => ({ ...x, ciclo: z || undefined })) },
      deshacerlo,
    ] },
    { titulo: 'Estados', items: [
      { tipo: 'texto', etiqueta: 'Agregar un estado', valor: '', ayuda: 'x', alCambiar: (t) => {
        const nombre = t.trim() ? nombreValido(t) : null;
        if (nombre && !estados.includes(nombre)) con((x) => ({ ...x, estados: [...(x.estados ?? []), nombre] }));
      } },
      ...(m.estados ?? []).map((e): SeccionMenu['items'][number] => ({ tipo: 'accion', etiqueta: `Sacar el estado «${e}»`, accion: () => con((x) => {
        const quedan = (x.estados ?? []).filter((y) => y !== e);
        const { [e]: _, ...otros } = x.iniciales ?? {};
        return { ...x, estados: quedan.length ? quedan : undefined, iniciales: Object.keys(otros).length ? otros : undefined };
      }) })),
    ] },
    { titulo: 'Valores iniciales', items: [
      ...estados.map((e) => ({ tipo: 'texto' as const, etiqueta: e, valor: m.iniciales?.[e] ?? '', ayuda: m.iniciales?.[e] === undefined && !ultimo.incompletos[id]?.some((x) => x.estado === e && x.falta.includes('inicial')) ? `el de «${e}» afuera` : '1   ·   a/2   ·   b', alCambiar: (t: string) => con((x) => {
        const { [e]: _, ...otros } = x.iniciales ?? {};
        const nuevos = t.trim() ? { ...otros, [e]: t.trim() } : otros;
        return { ...x, iniciales: Object.keys(nuevos).length ? nuevos : undefined };
      }) })),
      { tipo: 'nota', texto: 'Un número, una fórmula o el nombre de otra variable de afuera. Vacío: el del nodo de afuera que se llama igual.' },
    ] },
    { titulo: 'Nombres para usar afuera', items: [
      { tipo: 'texto', etiqueta: 'Vueltas', valor: m.salidas?.vueltas ?? '', ayuda: 'un nombre (vacío: no sale)', alCambiar: (t) => nombrar('vueltas', '', t) },
      { tipo: 'texto', etiqueta: 'Motivo', valor: m.salidas?.motivo ?? '', ayuda: 'un nombre (vacío: no sale)', alCambiar: (t) => nombrar('motivo', '', t) },
      ...estados.flatMap((e): SeccionMenu['items'] => [
        { tipo: 'texto', etiqueta: `Valor final de ${e}`, valor: m.salidas?.final?.[e] ?? '', ayuda: e, alCambiar: (t) => nombrar('final', e, t) },
        { tipo: 'texto', etiqueta: `Historial de ${e}`, valor: m.salidas?.historial?.[e] ?? '', ayuda: 'un nombre (vacío: no sale)', alCambiar: (t) => nombrar('historial', e, t) },
      ]),
    ] }, ...paraSalidas, anidar, ...deLaAppEnMenu];
  }
  function menuFondo(x: number, y: number): SeccionMenu[] {
    return [{ titulo: 'Editor', items: [
      { tipo: 'accion', etiqueta: 'Agregar un nodo aquí…', accion: () => abrirRapido(x, y) },
      { tipo: 'accion', etiqueta: 'Agregar una entrada del programa', accion: () => {
        // la primera letra que nadie usa
        const usados = new Set([...(programa.entradas ?? []).map((e) => e.nombre), ...programa.nodos.map(nombreDe)]);
        const nombre = [...'abcdfghjlmnpqrstuvwxyz'].find((c) => !usados.has(c)) ?? `a_${(programa.entradas ?? []).length}`;
        cambiar({ ...programa, entradas: [...(programa.entradas ?? []), { nombre, prueba: 1 }] });
      } },
      { tipo: 'accion', etiqueta: 'Agregar un marco Iterar', accion: () => conMarcos((ms) => [...ms, { id: nuevoId(), nodos: [], estados: ['x'], tolerancia: 1e-9, maximo: 100 }]) },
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
    if (!destino || desde === haciaTarjeta) return;
    let vars: string[] = [];
    try {
      vars = leerFormula(textoDeNodo(destino)).variables;
    } catch {
      return;
    }
    // (una entrada, o lo que sale de un marco: el valor final «marco:x» se llama como su estado)
    const nombre = origen ? nombreDe(origen) : desde.split(':')[1] ?? null;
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
    arrastre = { desde: pt.dataset.sale ?? pt.dataset.nodo, linea, capa };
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

  raiz.addEventListener('pointercancel', () => {
    arrastre?.capa.remove();
    arrastre = null;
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
  /** guarda un cambio que el esquema ya muestra, sin volver a dibujarlo */
  function anotar(p: Programa) {
    programa = p;
    historia.splice(posicion + 1);
    historia.push(JSON.stringify(programa));
    posicion = historia.length - 1;
    bDes.disabled = false;
    bReh.disabled = true;
    alCambiar?.(programa);
  }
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
      // el gráfico del recorrido se guarda con su marco; el esquema ya lo muestra: no hace falta armarlo de nuevo
      alCambiarRecorrido: (id, r) => {
        anotar({ ...programa, marcos: (programa.marcos ?? []).map((x) => (x.id === id ? (JSON.parse(JSON.stringify({ ...x, recorrido: r ?? undefined })) as MarcoEditor) : x)) });
        resto.alCambiarRecorrido?.(id, r);
      },
      // con `mover`, los nodos se mueven a mano y sus posiciones se guardan con el programa
      mover: resto.mover,
      alMover: (pos) => {
        anotar({ ...programa, posiciones: pos });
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
