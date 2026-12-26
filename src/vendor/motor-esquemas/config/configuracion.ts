// Configuración de los esquemas: todo lo que una app (o el usuario) puede personalizar.
// Cada opción tiene un rango cerrado, para que ninguna combinación rompa el diseño:
// las proporciones de cada piel (bandas, trazos, radios) no se tocan; se eligen piel, tamaños
// dentro de un margen, espaciado, paleta, qué piezas se muestran y las notaciones.

import { CONVENCIONES, eleccionesPorDefecto, type Elecciones } from '../notacion/convenciones';
import { FUENTES } from '../notacion/fuentes';

export type Piel = 'r2' | 'r3' | 'r4';
export type ModoTarjeta = 'h' | 'v';
export type Tema = 'claro' | 'oscuro' | 'sistema';
export type Densidad = 'compacta' | 'normal' | 'amplia';
export type Paleta = 'viva' | 'sobria' | 'personalizada';
export type EstiloCables = 'piel' | 'curvos' | 'rectos';
export type TrazoCurvo = 'piel' | 'libre' | 'suave' | 'carril' | 'diagonal' | 'recto';

export interface Configuracion {
  piel: Piel;
  /** modo general; cada tarjeta se puede cambiar aparte con clic derecho */
  modo: ModoTarjeta;
  tema: Tema;
  /** id de la fuente de las ecuaciones (ver FUENTES) */
  fuente: string;
  /** notación elegida para cada tema que tiene más de una (ver CONVENCIONES) */
  notaciones: Elecciones;
  /** tamaño de las ecuaciones, de 0,8 a 1,4 (1 = 22 px) */
  escala: number;
  densidad: Densidad;
  paleta: Paleta;
  /** seis colores para las variables, solo con la paleta personalizada (nunca rojo ni azul) */
  colores: string[];
  /** «piel»: rectos en R2, curvos en R3 y R4 */
  cables: EstiloCables;
  /**
   * Cómo cambian de altura los cables. «piel» (por defecto): «suave» en R3 y «recto» en R2 y R4.
   * «suave»: curvas en S que ocupan todo el hueco y tienen la misma forma (dos cables que no tienen que
   * cruzarse no se cruzan); si el hueco es angosto para lo que suben, se ensancha. «libre», la S de antes;
   * «carril», cada cable en su carril, con
   * esquinas redondas (los cruces quedan a 90°); «diagonal», cada cable en su carril con un tramo a 60°;
   * «recto», en carril y con los menos quiebres posibles: un cable que salta capas va derecho a una sola
   * altura y cambia de altura una sola vez, y una diferencia de menos de 6 px va en una recta. También
   * vale para R2 (con chaflanes).
   */
  trazo: TrazoCurvo;
  /**
   * Un trazo por color, para imprimir en blanco y negro: cada color de la paleta lleva su trazo en los
   * cables (lleno, guiones, puntos, guion y punto, guiones largos, guion y dos puntos)
   */
  trazosPorColor: boolean;
  /** códigos de ecuación (EC‑01) en la franja del título */
  codigos: boolean;
  unidades: boolean;
  verifica: boolean;
  /** cuántos renglones (horizontal) o columnas del lomo (vertical) puede ocupar un título antes de que crezca la tarjeta */
  tituloMax: number;
  /** si el esquema no entra a lo ancho, achicarlo (hasta 72 %) en vez de desplazarlo */
  ajustarAncho: boolean;
  /** sumar a cada tarjeta un nodo «Proceso de cálculo» (paso a paso), conectado por cable a su salida */
  pasos: boolean;
  /** qué muestra cada tarjeta: la ecuación, o además el cálculo con los números puestos */
  calculo: 'ecuacion' | 'numeros';
  /** acercar o alejar la escena entera (de 0,3 a 2); con un zoom distinto de 1 no se achica para entrar a lo ancho */
  zoom: number;
}

export const PIELES: { id: Piel; nombre: string; nota: string }[] = [
  { id: 'r2', nombre: 'R2 · Plano técnico', nota: 'Papel con grilla, doble marco, rótulo con código, cables rectos a 45°.' },
  { id: 'r3', nombre: 'R3 · Circuito', nota: 'Tarjetas redondeadas y flotantes, título en L con la salida, cables curvos.' },
  { id: 'r4', nombre: 'R4 · Eslabones', nota: 'Marco teñido con juntas en inglete y la ecuación como ventana.' },
];

/**
 * Paletas de las variables: [claro, oscuro] por color, en orden fijo. Ninguna usa rojo ni azul.
 * Validadas (luminosidad, saturación, separación con daltonismo y con visión normal, contraste)
 * sobre #ffffff en claro y #14202b en oscuro.
 */
export const PALETAS: Record<Exclude<Paleta, 'personalizada'>, [string, string][]> = {
  viva: [['#1d9e75', '#30ad83'], ['#c26a00', '#d8822e'], ['#6d5fd3', '#8a82ec'], ['#008c9e', '#1ba3b3'], ['#9a7b00', '#b89a37'], ['#b0408a', '#d474aa']],
  sobria: [['#17805e', '#2a9a75'], ['#a85a10', '#c47a30'], ['#5b4fc0', '#7e75db'], ['#00889c', '#16949f'], ['#806700', '#a48a30'], ['#963878', '#c06898']],
};

export const CONFIG_POR_DEFECTO: Configuracion = {
  piel: 'r3',
  modo: 'h',
  tema: 'sistema',
  fuente: 'stix',
  notaciones: eleccionesPorDefecto(),
  escala: 1,
  densidad: 'normal',
  paleta: 'viva',
  colores: PALETAS.viva.map(([c]) => c),
  cables: 'piel',
  trazo: 'piel',
  trazosPorColor: false,
  codigos: true,
  unidades: true,
  verifica: true,
  tituloMax: 2,
  ajustarAncho: true,
  pasos: false,
  calculo: 'ecuacion',
  zoom: 1,
};

// ---------------------------------------------------------------- colores

/** Tono (0–360), saturación y luminosidad (0–1) de un color #rgb o #rrggbb. */
export function hsl(hex: string): { h: number; s: number; l: number } | undefined {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return undefined;
  const t = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(t.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

/**
 * ¿Sirve como color de variable? No se aceptan rojos ni azules (en cálculo estructural, rojo es
 * tracción y azul es compresión), ni colores tan claros u oscuros que no se lean sobre el papel.
 * Devuelve el motivo del rechazo, o undefined si sirve.
 */
export function motivoRechazo(hex: string): string | undefined {
  const c = hsl(hex);
  if (!c) return `«${hex}» no es un color #rrggbb`;
  if (c.s >= 0.25 && (c.h >= 345 || c.h < 15)) return `«${hex}» es rojo: en cálculo estructural, rojo es tracción`;
  if (c.s >= 0.25 && c.h >= 200 && c.h < 240) return `«${hex}» es azul: en cálculo estructural, azul es compresión`;
  if (c.l > 0.72) return `«${hex}» es demasiado claro para leerse sobre el papel`;
  if (c.l < 0.18) return `«${hex}» es demasiado oscuro: se confunde con la tinta`;
  return undefined;
}

// ---------------------------------------------------------------- normalización

const uno = <T extends string>(v: unknown, permitidos: readonly T[], porDefecto: T): T => (permitidos.includes(v as T) ? (v as T) : porDefecto);
const limitar = (v: unknown, min: number, max: number, porDefecto: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : porDefecto);
const si = (v: unknown, porDefecto: boolean) => (typeof v === 'boolean' ? v : porDefecto);

/**
 * Completa y corrige una configuración parcial (por ejemplo, la guardada por una app o pegada por el
 * usuario). Lo que no es válido vuelve al valor por defecto y queda anotado en `avisos`.
 */
export function normalizarConfig(entrada: unknown): { config: Configuracion; avisos: string[] } {
  const x = (entrada && typeof entrada === 'object' ? entrada : {}) as Partial<Record<keyof Configuracion, unknown>> & { elecciones?: unknown };
  const d = CONFIG_POR_DEFECTO;
  const avisos: string[] = [];
  const notaciones = { ...d.notaciones };
  const pedidas = (x.notaciones ?? x.elecciones ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(pedidas)) {
    const c = CONVENCIONES.find((y) => y.id === k);
    if (!c) avisos.push(`no hay una notación «${k}»`);
    else if (!c.opciones.some((o) => o.id === v)) avisos.push(`«${String(v)}» no es una opción de «${c.nombre}»`);
    else notaciones[k] = v as string;
  }
  let colores = d.colores;
  if (Array.isArray(x.colores)) {
    colores = d.colores.map((porDefecto, i) => {
      const c = x.colores && (x.colores as unknown[])[i];
      if (typeof c !== 'string') return porDefecto;
      const motivo = motivoRechazo(c);
      if (motivo) {
        avisos.push(`color ${i + 1}: ${motivo}; queda ${porDefecto}`);
        return porDefecto;
      }
      return c.startsWith('#') ? c : `#${c}`;
    });
  }
  if (x.fuente !== undefined && !FUENTES.some((f) => f.id === x.fuente)) avisos.push(`no hay una fuente «${String(x.fuente)}»`);
  const config: Configuracion = {
    piel: uno(x.piel, ['r2', 'r3', 'r4'], d.piel),
    modo: uno(x.modo, ['h', 'v'], d.modo),
    tema: uno(x.tema, ['claro', 'oscuro', 'sistema'], d.tema),
    fuente: FUENTES.some((f) => f.id === x.fuente) ? (x.fuente as string) : d.fuente,
    notaciones,
    escala: Math.round(limitar(x.escala, 0.8, 1.4, d.escala) * 100) / 100,
    densidad: uno(x.densidad, ['compacta', 'normal', 'amplia'], d.densidad),
    paleta: uno(x.paleta, ['viva', 'sobria', 'personalizada'], d.paleta),
    colores,
    cables: uno(x.cables, ['piel', 'curvos', 'rectos'], d.cables),
    trazo: uno(x.trazo, ['piel', 'libre', 'suave', 'carril', 'diagonal', 'recto'], d.trazo),
    trazosPorColor: si(x.trazosPorColor, d.trazosPorColor),
    codigos: si(x.codigos, d.codigos),
    unidades: si(x.unidades, d.unidades),
    verifica: si(x.verifica, d.verifica),
    tituloMax: Math.round(limitar(x.tituloMax, 1, 3, d.tituloMax)),
    ajustarAncho: si(x.ajustarAncho, d.ajustarAncho),
    pasos: si(x.pasos, d.pasos),
    calculo: uno(x.calculo, ['ecuacion', 'numeros'], d.calculo),
    zoom: Math.round(limitar(x.zoom, 0.3, 2, d.zoom) * 100) / 100,
  };
  if (typeof x.escala === 'number' && config.escala !== x.escala) avisos.push(`la escala va de 0,8 a 1,4; queda ${String(config.escala).replace('.', ',')}`);
  return { config, avisos };
}

/** El trazo de los cables: el elegido, o el de la piel (suave en R3; recto, con carriles, en R2 y R4). */
export const trazoDe = (c: Configuracion): Exclude<TrazoCurvo, 'piel'> => (c.trazo !== 'piel' ? c.trazo : c.piel === 'r3' ? 'suave' : 'recto');

/** Cables que corresponden a la configuración. */
export const cablesDe = (c: Configuracion): 'curvos' | 'rectos' => (c.cables === 'piel' ? (c.piel === 'r2' ? 'rectos' : 'curvos') : c.cables);

/** Variables CSS que fija la configuración sobre la raíz de un esquema. */
export function variablesDe(c: Configuracion): Record<string, string> {
  const v: Record<string, string> = {
    '--escala': String(c.escala),
    '--tit-max': String(c.tituloMax),
    '--dens': c.densidad === 'compacta' ? '0.75' : c.densidad === 'amplia' ? '1.3' : '1',
  };
  const pares: [string, string][] = c.paleta === 'personalizada' ? c.colores.map((x) => [x, `color-mix(in oklab, ${x} 85%, white)`]) : PALETAS[c.paleta];
  pares.forEach(([claro, oscuro], i) => (v[`--g${i}`] = `light-dark(${claro}, ${oscuro})`));
  return v;
}

/** Aplica la configuración visual a un elemento (la raíz de un esquema o de una galería de tarjetas). */
export function aplicarConfig(raiz: HTMLElement, c: Configuracion): void {
  raiz.classList.remove('r2', 'r3', 'r4');
  raiz.classList.add('esc', c.piel);
  raiz.classList.toggle('sin-codigos', !c.codigos);
  raiz.classList.toggle('trazos-por-color', c.trazosPorColor);
  raiz.classList.toggle('sin-unidades', !c.unidades);
  raiz.classList.toggle('sin-verifica', !c.verifica);
  if (c.tema === 'sistema') delete raiz.dataset.tema;
  else raiz.dataset.tema = c.tema;
  for (const [k, v] of Object.entries(variablesDe(c))) raiz.style.setProperty(k, v);
  const f = FUENTES.find((x) => x.id === c.fuente) ?? FUENTES[0];
  raiz.style.setProperty('--fuente-mat', `'${f.familia}'`);
}

// ---------------------------------------------------------------- guardar

/** Lee una configuración guardada en el navegador (con la clave que elija la app). */
export function leerConfig(clave: string): Configuracion {
  try {
    return normalizarConfig(JSON.parse(localStorage.getItem(clave) ?? '{}')).config;
  } catch {
    return normalizarConfig({}).config;
  }
}

export function guardarConfig(clave: string, c: Configuracion): void {
  try {
    localStorage.setItem(clave, JSON.stringify(c));
  } catch {
    /* sin almacenamiento (modo privado, cuota llena): la configuración vale solo para esta visita */
  }
}
