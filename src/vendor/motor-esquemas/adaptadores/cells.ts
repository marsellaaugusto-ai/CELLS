// Adaptador para CELLS: arma el esquema del motor (DatosEscena) a partir de las celdas de una hoja.
//
// No importa nada de CELLS. Recibe los datos con la forma que CELLS ya tiene:
// - el árbol de cada fórmula, tal como lo devuelve su lector (`equations/parse.ts`);
// - el símbolo del diccionario de variables, tal como se escribió («b», «J_alma», «alfa», «Total»);
// - el valor calculado, la unidad y los hallazgos de su revisión.
// CELLS junta eso para las celdas del esquema (las de la fórmula elegida y las que la alimentan) y
// llama a `escenaDesdeCells`. La traducción de fórmulas también sirve sola: `nodoDesdeCells`.

import type { Color, Nodo } from '../notacion/arbol';
import { abs, casos, delim, fila, fn, fr, integral, lista, n, op, par, raiz, rel, sem, sim, sub, suma, sup, txt, v } from '../notacion/arbol';
import { leerFormula, simbolo as simboloDeNombre } from '../editor/formula';
import type { DatosEscena, Dato } from '../tarjeta/escena';
import { MAXIMO_A_LA_VISTA, type Complejo, type Valor } from '../tarjeta/valores';
import type { DatosTarjeta, Estado, FacetaCelda, TablaBusqueda } from '../tarjeta/tarjeta';

/** El árbol de una fórmula de CELLS (misma forma que `Node` en `equations/parse.ts`). */
export type NodoCells =
  | { t: 'num'; v: number; src?: string }
  | { t: 'str'; v: string }
  | { t: 'bool'; v: boolean }
  | { t: 'ref'; sheet?: string; key: string; absCol?: boolean; absRow?: boolean }
  | { t: 'range'; sheet?: string; from: string; to: string }
  | { t: 'ext'; text: string }
  | { t: 'name'; name: string }
  | { t: 'fn'; f: string; args: NodoCells[] }
  | { t: 'op'; o: string; a: NodoCells; b: NodoCells }
  | { t: 'neg'; a: NodoCells }
  | { t: 'pct'; a: NodoCells }
  | { t: 'par'; a: NodoCells }
  | { t: 'err'; v: string };

export interface CeldaCells {
  /** id de la hoja */
  hoja: string;
  /** dirección dentro de la hoja: B7 */
  clave: string;
  /** cómo se muestra la dirección: B7, o 'Hoja 2'!B7 si es de otra hoja */
  ref?: string;
  /** símbolo del diccionario como se escribió; sin símbolo, la celda se nombra por su dirección */
  simbolo?: string;
  /** qué es («Ancho del alma»): título de la tarjeta */
  etiqueta?: string;
  /** el árbol de su fórmula; sin fórmula, la celda es un dato */
  formula?: NodoCells;
  /** su valor; un complejo puede venir como {re, im} o como texto («3+2i», «1,5−2i») */
  valor?: number | string | Complejo;
  unidad?: string;
  /** el estado de una verificación (verifica, no verifica, revisar); si falta, se lee del valor */
  verifica?: Estado;
  hallazgos?: FacetaCelda['hallazgos'];
  /** una búsqueda (BUSCARV, INDICE…): su tabla y la fila y columna que eligió */
  tabla?: TablaBusqueda;
  /** qué hacer si la verificación no se cumple */
  queHacer?: string;
}

/**
 * El estado de una celda de verificación: el que trae, o el que dice su valor («verifica», «no
 * verifica», «revisar», «OK», «no cumple»… sin importar mayúsculas ni tildes).
 */
export function estadoDeCelda(c: Pick<CeldaCells, 'valor' | 'verifica'>): Estado | undefined {
  if (c.verifica !== undefined) return c.verifica;
  if (typeof c.valor !== 'string') return undefined;
  const t = c.valor.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^(no verifica|no cumple|no ok|falla)$/.test(t)) return false;
  if (/^(verifica|cumple|ok|bien)$/.test(t)) return true;
  if (/^(revisar|a revisar|ver|verificar|\?)$/.test(t)) return 'revisar';
  return undefined;
}

export interface EsquemaCells {
  celdas: CeldaCells[];
  /** nombre de hoja → id de hoja, para las referencias a otra hoja («'Hoja 2'!B7») */
  hojas?: Record<string, string>;
  /** símbolo común de un rango grande (la columna «x» de E2:E8 se escribe xᵢ); si no, el de su primera celda */
  simboloRango?: (hoja: string, desde: string, hasta: string) => string | undefined;
  /**
   * Los valores de un rango leído entero, para que sea una píldora con sus números (barras o mapa de
   * calor si es grande) aunque sus celdas no estén en `celdas`. null si no son todos números.
   */
  valoresRango?: (hoja: string, desde: string, hasta: string) => number[] | number[][] | null;
  /** nombres de función propios: FUNCIÓN (como la escribe CELLS) → cómo se muestra */
  nombres?: Record<string, string>;
  /** separador de argumentos: «,» o «;» (con coma decimal, CELLS escribe «redondear(a + b; 9)») */
  separador?: ',' | ';';
  /**
   * DERIVAR, DERIVADA, INTEGRAR y EVALUAR reciben la función como texto («x^2*B4»): con esta opción, la
   * función va en una tarjeta propia, f(x) = …, alimentada por las celdas que nombra, y la fórmula de la
   * celda la usa por su nombre (f′(x₀), ∫ₐᵇ f(x) dx, f(x₀)). Sin ella, la función se escribe adentro.
   */
  funcionesAparte?: boolean;
  /**
   * El árbol del texto de una función («x²·B4»), leído por la app con su propio lector. La celda donde está
   * el texto conserva su cable. Sin esto (o si devuelve null), lo lee el motor.
   */
  leerFuncion?: (texto: string) => NodoCells | null | undefined;
}

/** Lee un complejo escrito como texto: «3+2i», «1,5 − 2i», «−i», «4j». null si no es un complejo. */
export function complejoDeTexto(t: string): Complejo | null {
  const s = t.replace(/\s/g, '').replace(/−/g, '-').replace(/,/g, '.');
  const num = '[-+]?(?:\\d+\\.?\\d*(?:[eE][-+]?\\d+)?)';
  const m = new RegExp(`^(${num})?(?:([-+])(\\d+\\.?\\d*(?:[eE][-+]?\\d+)?)?)?[ij]$`).exec(s);
  if (m) {
    // «a+bi» (con parte real) o «bi» sola
    if (m[2] !== undefined) return { re: Number(m[1] ?? 0), im: Number(`${m[2]}${m[3] ?? '1'}`) };
    const solo = m[1] ?? '1';
    return { re: 0, im: solo === '-' ? -1 : solo === '+' ? 1 : Number(solo) };
  }
  return null;
}
const valorDeCelda = (v: CeldaCells['valor']): Valor | undefined => (typeof v === 'string' ? complejoDeTexto(v) ?? v : v);

// ---------------------------------------------------------------- símbolos del diccionario

const GRIEGAS: Record<string, string> = {
  alfa: 'α', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', tita: 'θ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', fi: 'φ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};
const griega = (s: string) => GRIEGAS[s] ?? GRIEGAS[s.toLowerCase()];

/** Un subíndice: dígitos como número, palabras como etiqueta recta (J_alma → J con «alma»). */
function subindice(s: string, c?: Color): Nodo {
  if (/^\d+$/.test(s)) return n(s);
  const g = griega(s);
  if (g) return { t: 'letra', s: g, c };
  return /^[a-zA-Z]$/.test(s) ? { t: 'letra', s, c } : { t: 'etq', s, c };
}

/**
 * El símbolo de una celda, como lo escribió la persona en el diccionario de CELLS:
 * «J_alma» → J con subíndice alma; «Kzt» → K con subíndice zt; «alfa» → α; «b'» → b′;
 * una palabra («Total», «Precio») va recta, como texto.
 */
export function simboloCells(texto: string, c?: Color): Nodo {
  const s = texto.trim();
  const conSub = /^([^_\s]+)_\{?([^}]+)\}?$/.exec(s);
  if (conSub) {
    const base = griega(conSub[1]) ?? conSub[1];
    const b: Nodo = base.length === 1 ? { t: 'letra', s: base, c } : { t: 'letra', s: base, alf: 'rm', c };
    return { t: 'ind', base: b, sub: subindice(conSub[2], c) };
  }
  const g = griega(s);
  if (g) return { t: 'letra', s: g, c };
  const palabra = /^([A-Za-zα-ωΑ-Ω])([A-Za-z0-9]{1,3})?('*)$/.exec(s);
  if (palabra) {
    const base: Nodo = { t: 'letra', s: palabra[1], c };
    const conIndice: Nodo = palabra[2] ? { t: 'ind', base, sub: subindice(palabra[2], c) } : base;
    return palabra[3] ? fila(conIndice, sim('′'.repeat(palabra[3].length))) : conIndice;
  }
  return { t: 'letra', s, alf: 'rm', c };
}

/** Una celda sin nombre se escribe por su dirección, recta: B7. */
const porDireccion = (clave: string, c?: Color): Nodo => ({ t: 'letra', s: clave, alf: 'rm', c });

// ---------------------------------------------------------------- fórmulas

/** Lo que necesita el traductor para nombrar referencias y rangos. */
export interface Nombrador {
  ref: (r: { sheet?: string; key: string }) => Nodo;
  /** un rango: sus celdas (si son pocas, se escriben una por una) o un símbolo con índice */
  rango: (r: { sheet?: string; from: string; to: string }) => { celdas: Nodo[] } | { indice: Nodo; desde: string; hasta: string };
  /** el texto de una celda, si lo que tiene es un texto: la función o la variable de DERIVAR, INTEGRAR… */
  texto?: (r: { sheet?: string; key: string }) => string | undefined;
  /** el árbol del texto de una función, si la app lo lee; si no, lo lee el motor */
  arbol?: (texto: string) => NodoCells | null | undefined;
}

const sinPar = (x: NodoCells): NodoCells => (x.t === 'par' ? sinPar(x.a) : x);
const RELACION: Record<string, string> = { '=': '=', '<>': '≠', '<': '<', '>': '>', '<=': '≤', '>=': '≥' };
const NOMBRES: Record<string, string> = {
  MAX: 'máx', MIN: 'mín', AVERAGE: 'prom', ROUND: 'redondear', ROUNDUP: 'redondear↑', ROUNDDOWN: 'redondear↓', INT: 'ent',
  TRUNC: 'trunc', MOD: 'mod', SIGN: 'sg', ASIN: 'arcsen', ACOS: 'arccos', ATAN: 'arctg', ATAN2: 'arctg', SINH: 'senh',
  COSH: 'cosh', TANH: 'tgh', AND: 'y', OR: 'o', NOT: 'no', RADIANS: 'rad', DEGREES: 'grados', COUNT: 'cant', MEDIAN: 'mediana',
  IMREAL: 'Re', IMAGINARY: 'Im', IMARGUMENT: 'arg', IMCONJUGATE: 'conj', IMSQRT: 'raíz', IMEXP: 'exp', IMLN: 'ln',
  FLOOR: 'piso', CEILING: 'techo', ROUNDTO: 'redondear',
};
/**
 * Los nombres en español de las funciones de CELLS (como se escriben en la hoja), llevados al nombre
 * canónico que usa el traductor: RESIDUO → MOD, ES.PAR → ISEVEN, IM.REAL → IMREAL, COMPLEJO → COMPLEX…
 */
const EN_CASTELLANO: Record<string, string> = {
  SUMA: 'SUM', PRODUCTO: 'PRODUCT', RAIZ: 'SQRT', RAÍZ: 'SQRT', POTENCIA: 'POWER', SENO: 'SIN', SEN: 'SIN', SI: 'IF',
  PROMEDIO: 'AVERAGE', REDONDEAR: 'ROUND', 'REDONDEAR.MAS': 'ROUNDUP', 'REDONDEAR.MENOS': 'ROUNDDOWN', REDONDEA: 'ROUND',
  ENTERO: 'INT', TRUNCAR: 'TRUNC', RESIDUO: 'MOD', SIGNO: 'SIGN', ASENO: 'ASIN', Y: 'AND', O: 'OR', NO: 'NOT',
  RADIANES: 'RADIANS', GRADOS: 'DEGREES', CONTAR: 'COUNT', MEDIANA: 'MEDIAN', 'ES.PAR': 'ISEVEN', 'ES.IMPAR': 'ISODD',
  ESPAR: 'ISEVEN', ESIMPAR: 'ISODD', 'IM.REAL': 'IMREAL', IMAGINARIO: 'IMAGINARY', 'IM.IMAGINARIO': 'IMAGINARY', COMPLEJO: 'COMPLEX',
  'IM.ABS': 'IMABS', 'IM.ANGULO': 'IMARGUMENT', 'IM.CONJUGADA': 'IMCONJUGATE', 'IM.RAIZ2': 'IMSQRT', 'IM.EXP': 'IMEXP', 'IM.LN': 'IMLN',
  'MULTIPLO.INFERIOR': 'FLOOR', 'MULTIPLO.SUPERIOR': 'CEILING', 'REDONDEAR.A': 'ROUNDTO',
  // las de cálculo: su nombre canónico es el que se escribe en la hoja; CELLS las guarda en inglés
  NDERIV: 'DERIVAR', DERIVATIVE: 'DERIVADA', INTEGRATE: 'INTEGRAR', EVALEXPR: 'EVALUAR',
};
/** Opciones de la traducción: nombres de función propios y el separador de argumentos. */
export interface OpcionesTraduccion {
  nombres?: Record<string, string>;
  separador?: ',' | ';';
  /**
   * Una función escrita como texto (DERIVAR, INTEGRAR…): si la app la abre aparte, devuelve el símbolo
   * con que se la nombra (f) después de leerla con `leer`; null para escribirla adentro.
   */
  funcion?: (leer: () => Nodo, variable: Nodo) => Nodo | null;
}

/** Las funciones de cálculo, que reciben la función como texto, y dónde puede ir su variable. */
type DeCalculo = 'DERIVAR' | 'DERIVADA' | 'INTEGRAR' | 'EVALUAR';
const DE_CALCULO: Record<DeCalculo, { numeros: number; variableDesde: number }> = {
  // (desde qué argumento, después de la función, un texto es la variable: DERIVADA y EVALUAR la aceptan
  // antes del número)
  DERIVAR: { numeros: 2, variableDesde: 1 },
  DERIVADA: { numeros: 1, variableDesde: 0 },
  INTEGRAR: { numeros: 2, variableDesde: 2 },
  EVALUAR: { numeros: 1, variableDesde: 0 },
};
/** La variable, si no se dice cuál es: la primera de estas que usa la función. */
const VARIABLES_COMUNES = ['x', 't', 'y', 'z'];
const INFINITO = /^([-−+]?)\s*(?:inf|infinito|infinity|∞)$/i;

/** Una dirección en el texto de una función: B4, $B$4, Hoja2!B4 o 'Hoja 2'!B4. */
const DIRECCION = /(?:('(?:[^']|'')+'|[\p{L}_][\p{L}\w.]*)!)?(?!LOG10\s*\()\$?\b([A-Z]{1,3})\$?(\d+)\b/gu;

/** Lee el texto de una función o de un límite. Las direcciones pasan por el lector como nombres, y vuelven a ser referencias. */
function leerTexto(t: string, nom?: Nombrador, o: OpcionesTraduccion = {}, variable?: string) {
  const refs: { sheet?: string; key: string }[] = [];
  const texto = t.trim().replace(/^=/, '').replace(DIRECCION, (_, hoja: string | undefined, col: string, num: string) => {
    refs.push({ ...(hoja ? { sheet: hoja.replace(/^'|'$/g, '').replace(/''/g, "'") } : {}), key: `${col}${num}` });
    return `ωω_${refs.length - 1}`;
  });
  // «xy» es x·y, y con «,» como separador de la hoja una coma separa argumentos aunque esté entre cifras
  return leerFormula(texto, {}, (nombre, simb) => (nom && nombre.startsWith('ωω_') ? nom.ref(refs[Number(nombre.slice(3))]) : simb), { letras: [...VARIABLES_COMUNES, ...(variable ? [variable] : [])], coma: o.separador === ',' ? 'argumentos' : 'decimal' });
}

/** Los nombres que usa una función: los de su texto, o los de su árbol si no llegó como texto. */
function nombresDeFuncion(texto: string | undefined, y: NodoCells | undefined): string[] {
  if (texto !== undefined) {
    try {
      return leerTexto(texto).variables;
    } catch {
      return [];
    }
  }
  if (!y) return [];
  if (y.t === 'name') return [y.name];
  if (y.t === 'fn') return y.args.flatMap((z) => nombresDeFuncion(undefined, z));
  if (y.t === 'op') return [...nombresDeFuncion(undefined, y.a), ...nombresDeFuncion(undefined, y.b)];
  return y.t === 'neg' || y.t === 'par' || y.t === 'pct' ? nombresDeFuncion(undefined, y.a) : [];
}

/**
 * Las funciones de cálculo de CELLS, con la variable al final y optativa:
 * - DERIVAR(f; x₀; [orden]; [variable]), la derivada en un punto: f′(x₀), f″(x₀);
 * - DERIVADA(f; [orden]; [variable]), la derivada escrita: df/dx, d²f/dx²;
 * - INTEGRAR(f; desde; hasta; [variable]): ∫ f dx, con «inf» y «-inf» como ∞ y −∞;
 * - EVALUAR(f; x₀; [variable]): f(x₀).
 * La función llega como texto («x^2*B4») o en una celda que tiene ese texto; las celdas que nombra son
 * referencias.
 */
function deCalculo(f: DeCalculo, args: NodoCells[], nom: Nombrador, o: OpcionesTraduccion): Nodo {
  const T = (y: NodoCells) => nodoDesdeCells(y, nom, o);
  const textoDe = (y: NodoCells | undefined) => (y?.t === 'str' ? y.v : y?.t === 'ref' ? nom.texto?.(y) : undefined);
  const [y, ...resto] = args.map((z) => sinPar(z));
  const textoF = textoDe(y);
  const arbolF = textoF === undefined ? y : nom.arbol?.(textoF) ?? undefined;

  // cuál de los otros argumentos es la variable: un texto que es un nombre, o el que está en su lugar
  const { numeros, variableDesde } = DE_CALCULO[f];
  const esNombre = (z: NodoCells) => {
    const s = textoDe(z)?.trim();
    return !!s && /^[A-Za-zα-ωΑ-Ω]\w*$/.test(s) && !INFINITO.test(s);
  };
  let k = resto.findIndex((z, i) => i >= variableDesde && esNombre(z));
  if (k < 0 && resto[numeros]?.t === 'name') k = numeros;
  // (EVALUAR con un solo argumento más: es el punto, no la variable)
  if (f === 'EVALUAR' && resto.length < 2) k = -1;
  const dada = k < 0 ? undefined : resto[k];
  // (un argumento salteado llega como un texto vacío)
  const valores = resto.filter((_, i) => i !== k).map((z) => (z.t === 'str' && !z.v.trim() ? undefined : z));
  if (dada?.t === 'ref') nom.ref(dada);
  const nombres = arbolF ? nombresDeFuncion(undefined, arbolF) : nombresDeFuncion(textoF, y);
  const nombreVariable = dada ? (dada.t === 'name' ? dada.name : textoDe(dada)!.trim()) : VARIABLES_COMUNES.find((x) => nombres.includes(x)) ?? 'x';
  const variable = simboloDeNombre(nombreVariable);

  const leer = (): Nodo => {
    if (!y) return fila();
    if (textoF === undefined) return T(y);
    // la función está en una celda: la celda también entra
    if (y.t === 'ref') nom.ref(y);
    if (arbolF) return T(arbolF);
    try {
      return leerTexto(textoF, nom, o, nombreVariable).derecha;
    } catch {
      // un texto que no se entiende se muestra como está
      return txt(`«${textoF}»`);
    }
  };
  const nombre = o.funcion?.(leer, variable) ?? null;
  const cuerpo = nombre ? fila(nombre, par(variable)) : leer();
  const en = (x: Nodo, punto: Nodo) => sub(delim('', '|', x), fila(variable, rel('='), punto));
  /** un número: un límite, el punto o el orden; «inf» es ∞, y otro texto se lee como una fórmula («pi/2») */
  const numero = (z: NodoCells | undefined): Nodo => {
    if (!z) return fila();
    if (z.t === 'neg') return fila(op('−'), numero(sinPar(z.a)));
    const s = z.t === 'str' ? z.v : z.t === 'name' ? z.name : undefined;
    const inf = s === undefined ? null : INFINITO.exec(s.trim());
    if (inf) return inf[1] === '-' || inf[1] === '−' ? fila(op('−'), sim('∞')) : sim('∞');
    if (z.t !== 'str') return T(z);
    try {
      return leerTexto(z.v, nom, o).derecha;
    } catch {
      return T(z);
    }
  };
  // el orden: un número, o una celda (dⁿf/dxⁿ, con la n que dice la celda)
  const orden = f === 'DERIVAR' ? valores[1] : f === 'DERIVADA' ? valores[0] : undefined;
  const derivada = (g: Nodo) => (!orden || orden.t === 'num' ? sem('derivada', [g, variable], orden ? { orden: orden.v } : {}) : sem('derivada', [g, variable, numero(orden)]));
  switch (f) {
    case 'DERIVADA': return derivada(nombre ?? par(cuerpo));
    case 'DERIVAR': {
      if (!nombre) return en(derivada(par(cuerpo)), numero(valores[0]));
      const v1 = !orden ? 1 : orden.t === 'num' ? orden.v : null;
      const primas = v1 !== null && [1, 2, 3].includes(v1) ? sim('′'.repeat(v1)) : par(numero(orden));
      return fila(sup(nombre, primas), par(numero(valores[0])));
    }
    case 'INTEGRAR': return fila(integral(numero(valores[0]), numero(valores[1])), sem('integral-d', [cuerpo, variable]));
    case 'EVALUAR': return nombre ? fila(nombre, par(numero(valores[0]))) : en(cuerpo, numero(valores[0]));
  }
}

/** Traduce una fórmula de CELLS al árbol del motor. */
export function nodoDesdeCells(x: NodoCells, nom: Nombrador, o: OpcionesTraduccion = {}): Nodo {
  const T = (y: NodoCells) => nodoDesdeCells(y, nom, o);
  // los argumentos, separados por coma o por punto y coma
  const argumentos = (args: NodoCells[]) => (o.separador === ';' ? fila(...args.flatMap((a, i) => (i ? [sim(';'), T(a)] : [T(a)]))) : lista(...args.map(T)));
  /** los términos de una suma: los rangos chicos se abren en sus celdas; los grandes, con ∑ */
  const terminos = (args: NodoCells[], operador: string, grande: (i?: Nodo) => Nodo): Nodo => {
    const h: Nodo[] = [];
    for (const a of args) {
      const partes: Nodo[] = [];
      if (a.t === 'range') {
        const r = nom.rango(a);
        if ('celdas' in r) partes.push(...r.celdas);
        // ∑ xᵢ con la i debajo (si el símbolo tiene índice); sin índice, la ∑ sola: el rango se escribe una vez
        else partes.push(fila(grande(tieneIndiceI(r.indice) ? v('i') : undefined), r.indice));
      } else partes.push(T(a));
      for (const p of partes) {
        if (h.length) h.push(op(operador));
        h.push(p);
      }
    }
    return fila(...h);
  };
  switch (x.t) {
    case 'num': return n(x.v);
    case 'str': return txt(`«${x.v}»`);
    case 'bool': return txt(x.v ? 'verdadero' : 'falso');
    case 'ref': return nom.ref(x);
    case 'range': {
      const r = nom.rango(x);
      return 'celdas' in r ? lista(...r.celdas) : r.indice;
    }
    case 'ext': return txt(x.text);
    case 'name': return simboloCells(x.name);
    case 'err': return txt(x.v);
    case 'neg': return fila(op('−'), T(x.a));
    case 'pct': return fila(T(x.a), sim('%'));
    case 'par': return par(T(x.a));
    case 'op': {
      if (x.o === '/') return fr(T(sinPar(x.a)), T(sinPar(x.b)));
      if (x.o === '^') {
        // la base lleva paréntesis si es compuesta; el exponente, nunca (va arriba)
        const base = sinPar(x.a);
        const simple = base.t === 'num' || base.t === 'ref' || base.t === 'name' || base.t === 'fn';
        return sup(simple ? T(base) : par(T(base)), T(sinPar(x.b)));
      }
      if (RELACION[x.o]) return fila(T(x.a), rel(RELACION[x.o]), T(x.b));
      const o = x.o === '*' ? '·' : x.o === '-' ? '−' : x.o;
      return fila(T(x.a), op(o), T(x.b));
    }
    case 'fn': {
      const a = x.args;
      const f = EN_CASTELLANO[x.f.toUpperCase()] ?? x.f.toUpperCase();
      // un nombre propio de la app gana sobre todo
      const propio = o.nombres?.[x.f] ?? o.nombres?.[x.f.toUpperCase()];
      if (propio) return fila(fn(propio), par(argumentos(a)));
      if (f in DE_CALCULO) return deCalculo(f as DeCalculo, a, nom, o);
      const uno = a[0] ? T(sinPar(a[0])) : fila();
      switch (f) {
        case 'SUM': return terminos(a, '+', (i) => suma(i));
        case 'PRODUCT': return terminos(a, '·', (i) => ({ t: 'grande', s: '∏', abajo: i }));
        case 'SQRT': return raiz(uno);
        case 'ABS': return abs(uno);
        case 'POWER': return sup(a[0] && sinPar(a[0]).t !== 'ref' && sinPar(a[0]).t !== 'num' ? par(uno) : uno, a[1] ? T(sinPar(a[1])) : fila());
        case 'EXP': return sup(sem('e'), uno);
        case 'LN': return sem('ln', [uno]);
        case 'LOG10': return fila(fn('log'), par(uno));
        case 'LOG': return a.length > 1 ? fila(sub(fn('log'), T(a[1])), par(uno)) : fila(fn('log'), par(uno));
        case 'SIN': return sem('trig', [uno], { f: 'sen' });
        case 'COS': return sem('trig', [uno], { f: 'cos' });
        case 'TAN': return sem('trig', [uno], { f: 'tg' });
        case 'PI': return sem('pi');
        case 'IF':
          return casos([a[1] ? T(a[1]) : fila(), fila(txt('si'), T(a[0]))], [a[2] ? T(a[2]) : n(0), txt('si no')]);
        // complejos: COMPLEJO(a; b) se escribe a + bi; IM.ABS como módulo
        case 'COMPLEX': {
          const b = a[1] ? T(sinPar(a[1])) : n(0);
          return fila(uno, op('+'), b, v('i'));
        }
        case 'IMABS': return abs(uno);
        // es par / es impar: se lee como una condición («si n es par»)
        case 'ISEVEN': return fila(uno, txt(' es par'));
        case 'ISODD': return fila(uno, txt(' es impar'));
        default:
          return fila(fn(NOMBRES[f] ?? x.f.toLowerCase()), par(argumentos(a)));
      }
    }
  }
}

/** Las referencias que usa una fórmula, en orden y sin repetir (los rangos, como rango). */
export function referenciasCells(x: NodoCells): ({ t: 'ref'; sheet?: string; key: string } | { t: 'range'; sheet?: string; from: string; to: string })[] {
  const out: ReturnType<typeof referenciasCells> = [];
  const vistas = new Set<string>();
  const ir = (y: NodoCells) => {
    if (y.t === 'ref' || y.t === 'range') {
      const k = y.t === 'ref' ? `${y.sheet ?? ''}!${y.key}` : `${y.sheet ?? ''}!${y.from}:${y.to}`;
      if (!vistas.has(k)) {
        vistas.add(k);
        out.push(y);
      }
    } else if (y.t === 'fn') y.args.forEach(ir);
    else if (y.t === 'op') {
      ir(y.a);
      ir(y.b);
    } else if (y.t === 'neg' || y.t === 'par' || y.t === 'pct') ir(y.a);
  };
  ir(x);
  return out;
}

// ---------------------------------------------------------------- direcciones

function partir(clave: string): { c: number; r: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(clave)!;
  let c = 0;
  for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64;
  return { c, r: Number(m[2]) };
}
function unir(c: number, r: number): string {
  let s = '';
  for (let k = c; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(65 + ((k - 1) % 26)) + s;
  return `${s}${r}`;
}
/** Las celdas de un rango, fila por fila. */
export function celdasDeRango(desde: string, hasta: string): string[] {
  const a = partir(desde);
  const b = partir(hasta);
  const out: string[] = [];
  for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++) for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) out.push(unir(c, r));
  return out;
}

/**
 * Los valores de un rango como vector (una sola fila o columna) o matriz (filas del rango), si todas sus
 * celdas tienen un número; si no, null.
 */
export function valoresDeRango(desde: string, hasta: string, valorDe: (clave: string) => number | string | undefined): number[] | number[][] | null {
  const a = partir(desde);
  const b = partir(hasta);
  const filas: number[][] = [];
  for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++) {
    const f: number[] = [];
    for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) {
      const x = valorDe(unir(c, r));
      const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x.replace(',', '.')) : NaN;
      if (!Number.isFinite(n)) return null;
      f.push(n);
    }
    filas.push(f);
  }
  if (filas.length === 1) return filas[0];
  if (filas.every((f) => f.length === 1)) return filas.map((f) => f[0]);
  return filas;
}

// ---------------------------------------------------------------- esquema

/** Hasta cuántas celdas un rango se escribe celda por celda (como en el esquema de CELLS). */
const RANGO_CHICO = 4;
const PALETA: Color[] = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'];

/**
 * El esquema de unas celdas de CELLS: cada fórmula es una tarjeta (con la faceta celda: su dirección y
 * los hallazgos de la revisión), cada celda sin fórmula que se usa es un dato, y los cables van de
 * donde sale cada valor a donde se usa. Un rango grande es un solo dato con índice (xᵢ).
 */
/** si el símbolo de un rango grande lleva la i de índice (xᵢ, o x₂,ᵢ) */
function tieneIndiceI(x: Nodo): boolean {
  if (x.t !== 'ind' || !x.sub) return false;
  const s = x.sub;
  return (s.t === 'letra' && s.s === 'i') || (s.t === 'fila' && s.h.some((y) => y.t === 'letra' && y.s === 'i'));
}

export function escenaDesdeCells(e: EsquemaCells): DatosEscena {
  const id = (hoja: string, clave: string) => `${hoja}!${clave}`;
  const porId = new Map(e.celdas.map((c) => [id(c.hoja, c.clave), c]));
  const hojaDe = (desde: CeldaCells, sheet?: string) => (sheet ? e.hojas?.[sheet] ?? sheet : desde.hoja);

  // colores en orden de aparición: primero las fórmulas (su resultado), después los datos
  const colores = new Map<string, Color>();
  const colorDe = (k: string) => {
    if (!colores.has(k)) colores.set(k, PALETA[colores.size % PALETA.length]);
    return colores.get(k)!;
  };
  const formulas = e.celdas.filter((c) => c.formula);
  formulas.forEach((c) => colorDe(id(c.hoja, c.clave)));

  const simboloDe = (k: string, clave: string): Nodo => {
    const c = porId.get(k);
    return c?.simbolo ? simboloCells(c.simbolo, colorDe(k)) : porDireccion(clave, colorDe(k));
  };

  const datos = new Map<string, Dato>();
  const agregarDato = (k: string, clave: string) => {
    if (datos.has(k) || porId.get(k)?.formula) return;
    const c = porId.get(k);
    datos.set(k, { id: k, simbolo: simboloDe(k, clave), valor: valorDeCelda(c?.valor) ?? '—', unidad: c?.unidad, color: colorDe(k) });
  };

  const funcionesAbiertas: DatosTarjeta[] = [];
  const funcionesPorCuerpo = new Map<string, { id: string; nombre: Nodo }>();
  const tarjetas: DatosTarjeta[] = formulas.map((c) => {
    const k = id(c.hoja, c.clave);
    const entradas: DatosTarjeta['entradas'] = [];
    // a dónde van las referencias que se leen: a la celda, o a la tarjeta de una función abierta aparte
    let destino = entradas;
    const entra = (de: string, simbolo: Nodo) => {
      if (!destino.some((x) => x.de === de)) destino.push({ de, simbolo });
    };
    const nom: Nombrador = {
      ref: (r) => {
        const kr = id(hojaDe(c, r.sheet), r.key);
        const s = simboloDe(kr, r.key);
        agregarDato(kr, r.key);
        entra(kr, s);
        return s;
      },
      texto: (r) => {
        const val = porId.get(id(hojaDe(c, r.sheet), r.key))?.valor;
        return typeof val === 'string' ? val : undefined;
      },
      arbol: e.leerFuncion,
      rango: (r) => {
        const hoja = hojaDe(c, r.sheet);
        const claves = celdasDeRango(r.from, r.to);
        if (claves.length <= RANGO_CHICO) return { celdas: claves.map((cl) => nom.ref({ sheet: r.sheet, key: cl })) };
        // rango grande: un solo dato con índice, xᵢ, que dice cuántos valores tiene
        const kr = id(hoja, `${r.from}:${r.to}`);
        const comun = e.simboloRango?.(hoja, r.from, r.to) ?? porId.get(id(hoja, claves[0]))?.simbolo;
        const base = comun ? simboloCells(comun, colorDe(kr)) : porDireccion(`${r.from}:${r.to}`, colorDe(kr));
        const indice: Nodo = base.t === 'ind' && !base.sup ? { ...base, sub: fila(base.sub!, sim(','), v('i')) } : base.t === 'letra' && base.alf !== 'rm' ? sub(base, v('i')) : base;
        if (!datos.has(kr)) {
          // el dato lleva los valores del rango: un vector (una fila o una columna) o una matriz; si alguna
          // celda no tiene un número, se dice cuántos valores son
          const arreglo = e.valoresRango?.(hoja, r.from, r.to) ?? valoresDeRango(r.from, r.to, (cl) => { const val = porId.get(id(hoja, cl))?.valor; return typeof val === 'object' ? undefined : val; });
          // un rango grande se ve compacto: barras (vector) o mapa de calor (matriz)
          const grande = arreglo && (arreglo.length > MAXIMO_A_LA_VISTA || (Array.isArray(arreglo[0]) && (arreglo[0] as number[]).length > MAXIMO_A_LA_VISTA));
          datos.set(kr, arreglo ? { id: kr, simbolo: base, valor: arreglo, color: colorDe(kr), ...(grande ? { vista: 'compacta' as const } : {}) } : { id: kr, simbolo: indice, valor: `${claves.length} valores`, color: colorDe(kr) });
        }
        entra(kr, indice);
        return { indice, desde: r.from, hasta: r.to };
      },
    };
    // una función escrita como texto (DERIVAR, INTEGRAR…), abierta en su propia tarjeta f(x) = …;
    // la misma función en otra celda usa la misma tarjeta
    const funcion = (leer: () => Nodo, variable: Nodo): Nodo | null => {
      if (!e.funcionesAparte) return null;
      const propias: DatosTarjeta['entradas'] = [];
      const antes = destino;
      destino = propias;
      const cuerpo = leer();
      destino = antes;
      const clave = JSON.stringify([cuerpo, variable]);
      let f = funcionesPorCuerpo.get(clave);
      if (!f) {
        const n = funcionesPorCuerpo.size;
        const fid = `funcion:${n}`;
        f = { id: fid, nombre: v('fgh'[n % 3], { c: colorDe(fid), ...(n >= 3 ? { sub: String(Math.floor(n / 3)) } : {}) }) };
        funcionesPorCuerpo.set(clave, f);
        funcionesAbiertas.push({ id: fid, titulo: `Función de ${c.ref ?? c.clave}`, color: colorDe(fid), entradas: propias, ecuacion: fila(f.nombre, par(variable), rel('='), cuerpo), resultado: { simbolo: fila(f.nombre, par(variable)) } });
      }
      entra(f.id, f.nombre);
      return f.nombre;
    };
    const derecha = nodoDesdeCells(c.formula!, nom, { nombres: e.nombres, separador: e.separador, funcion });
    const simbolo = c.simbolo ? simboloCells(c.simbolo, colorDe(k)) : porDireccion(c.clave, colorDe(k));
    return {
      id: k,
      titulo: c.etiqueta ?? (c.simbolo ? `Celda ${c.ref ?? c.clave}` : `Fórmula de ${c.ref ?? c.clave}`),
      color: colorDe(k),
      entradas,
      ecuacion: fila(simbolo, rel('='), derecha),
      // una celda de verificación muestra su estado (verifica, no verifica, revisar) en vez del texto
      resultado: estadoDeCelda(c) !== undefined ? { simbolo, verifica: estadoDeCelda(c), valor: typeof c.valor === 'number' ? c.valor : undefined, unidad: c.unidad, queHacer: c.queHacer } : { simbolo, valor: valorDeCelda(c.valor), unidad: c.unidad },
      ...(c.tabla ? { tabla: c.tabla } : {}),
      celda: { ref: c.ref ?? c.clave, hallazgos: c.hallazgos },
    };
  });

  return { datos: [...datos.values()], tarjetas: [...funcionesAbiertas, ...tarjetas] };
}
