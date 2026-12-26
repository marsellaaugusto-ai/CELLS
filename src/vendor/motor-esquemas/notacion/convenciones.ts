// Convenciones de notación elegibles. Cuando un tema tiene más de una notación formal en uso
// (vectores, matrices, derivadas, congruencias…), el usuario elige cuál ver. Los nodos semánticos
// del árbol (`sem`) se convierten en nodos de presentación según lo elegido.
// Fuentes y discusión de cada convención: docs/notaciones.md.

import { enAlfabeto, esGriegaMayuscula, type Alfabeto } from './alfabetos';
import {
  acento, apilar, casos, cor, delim, esp, fila, flecha, fn, lista, n, op, par, rel, sim, sub, sup, txt,
  type Nodo,
} from './arbol';
import { escribirNumero, type FormatoNumero } from './numeros';

export interface Opcion {
  id: string;
  nombre: string;
  /** cómo se ve, en texto plano, para el selector */
  muestra: string;
}

export interface Convencion {
  id: string;
  tema: string;
  nombre: string;
  opciones: Opcion[];
  porDefecto: string;
  nota?: string;
}

const o = (id: string, nombre: string, muestra: string): Opcion => ({ id, nombre, muestra });

export const CONVENCIONES: Convencion[] = [
  // ---------- generales
  { id: 'decimal', tema: 'Números', nombre: 'Separador decimal', porDefecto: 'coma', opciones: [o('coma', 'Coma', '3,14'), o('punto', 'Punto', '3.14')] },
  { id: 'miles', tema: 'Números', nombre: 'Separador de miles', porDefecto: 'fino', opciones: [o('fino', 'Medio espacio (RAE, SI)', '12 345'), o('punto', 'Punto', '12.345'), o('nada', 'Ninguno', '12345')] },
  { id: 'fraccion', tema: 'Números', nombre: 'Fracciones', porDefecto: 'apilada', opciones: [o('apilada', 'Apilada', 'a sobre b'), o('linea', 'En línea', 'a/b')] },
  { id: 'producto', tema: 'Números', nombre: 'Multiplicación', porDefecto: 'punto', opciones: [o('punto', 'Punto medio', 'a · b'), o('cruz', 'Cruz', 'a × b'), o('yuxta', 'Sin signo', 'ab')] },
  { id: 'maximo', tema: 'Números', nombre: 'Máximos', porDefecto: 'casos', opciones: [o('casos', 'Por casos', '{a si a ≥ b; b si a < b}'), o('funcion', 'Función', 'máx(a, b)')] },

  { id: 'constantes', tema: 'Letras', nombre: 'e, i, π y la d de los diferenciales', porDefecto: 'rectas', opciones: [o('rectas', 'Rectas (ISO 80000-2)', 'e, i, d'), o('italicas', 'Itálicas (tradicional)', '𝑒, 𝑖, 𝑑')] },
  { id: 'griegas', tema: 'Letras', nombre: 'Griegas mayúsculas', porDefecto: 'rectas', opciones: [o('rectas', 'Rectas (tradicional)', 'Γ, Δ, Σ'), o('italicas', 'Itálicas (ISO 80000-2)', '𝛤, 𝛥, 𝛴')] },
  { id: 'etiquetas', tema: 'Letras', nombre: 'Subíndices descriptivos', porDefecto: 'rectas', opciones: [o('rectas', 'Rectos (ISO 80000-2)', 'q_sup'), o('italicas', 'Itálicos', '𝑞_𝑠𝑢𝑝')], nota: 'Los subíndices que son índices (i, j, n) siempre van en itálica.' },
  { id: 'funciones', tema: 'Letras', nombre: 'Nombres trigonométricos', porDefecto: 'es', opciones: [o('es', 'En castellano', 'sen x, tg x'), o('int', 'Internacionales', 'sin x, tan x')] },
  { id: 'logaritmo', tema: 'Letras', nombre: 'Logaritmo natural', porDefecto: 'ln', opciones: [o('ln', 'ln (ISO 80000-2)', 'ln x'), o('log', 'log', 'log x')] },

  // ---------- conjuntos y lógica
  { id: 'subconjunto', tema: 'Conjuntos', nombre: 'Inclusión', porDefecto: 'iso', opciones: [o('iso', '⊆ incluido, ⊂ propio (ISO)', 'A ⊆ B, A ⊂ B'), o('clasica', '⊂ incluido, ⊊ propio', 'A ⊂ B, A ⊊ B')] },
  { id: 'complemento', tema: 'Conjuntos', nombre: 'Complemento', porDefecto: 'c', opciones: [o('c', 'Superíndice c', 'Aᶜ'), o('barra', 'Barra', 'Ā'), o('prima', 'Prima', 'A′'), o('diferencia', 'Diferencia', 'U ∖ A')] },
  { id: 'comprension', tema: 'Conjuntos', nombre: 'Por comprensión', porDefecto: 'barra', opciones: [o('barra', 'Barra', '{x ∈ A | P(x)}'), o('dospuntos', 'Dos puntos', '{x ∈ A : P(x)}')] },
  { id: 'naturales', tema: 'Conjuntos', nombre: 'Naturales y el cero', porDefecto: 'sin-cero', opciones: [o('sin-cero', 'ℕ empieza en 1; con cero, ℕ₀', 'ℕ = {1, 2, …}'), o('con-cero', 'ℕ incluye el 0 (ISO); sin cero, ℕ*', 'ℕ = {0, 1, …}')] },
  { id: 'numericos', tema: 'Conjuntos', nombre: 'Conjuntos numéricos', porDefecto: 'pizarra', opciones: [o('pizarra', 'De pizarra', 'ℝ, ℤ, ℂ'), o('negrita', 'Negrita', '𝐑, 𝐙, 𝐂')] },
  { id: 'intervalo', tema: 'Conjuntos', nombre: 'Intervalos abiertos', porDefecto: 'parentesis', opciones: [o('parentesis', 'Paréntesis', '(a, b]'), o('corchetes', 'Corchetes hacia afuera (Bourbaki, ISO)', ']a, b]')] },
  { id: 'negacion', tema: 'Lógica', nombre: 'Negación', porDefecto: 'neg', opciones: [o('neg', '¬', '¬p'), o('tilde', '∼', '∼p'), o('barra', 'Barra', 'p̄')] },
  { id: 'implicacion', tema: 'Lógica', nombre: 'Condicional', porDefecto: 'doble', opciones: [o('doble', '⇒', 'p ⇒ q'), o('simple', '→', 'p → q'), o('herradura', '⊃', 'p ⊃ q')] },
  { id: 'conjuncion', tema: 'Lógica', nombre: 'Conjunción', porDefecto: 'cuna', opciones: [o('cuna', '∧', 'p ∧ q'), o('et', '&', 'p & q'), o('punto', '·', 'p · q')] },

  // ---------- complejos
  { id: 'imaginaria', tema: 'Complejos', nombre: 'Unidad imaginaria', porDefecto: 'i', opciones: [o('i', 'i (matemática)', 'a + bi'), o('j', 'j (ingeniería eléctrica)', 'a + jb')] },
  { id: 'conjugado', tema: 'Complejos', nombre: 'Conjugado', porDefecto: 'barra', opciones: [o('barra', 'Barra', 'z̄'), o('asterisco', 'Asterisco', 'z*')] },
  { id: 'polar', tema: 'Complejos', nombre: 'Forma polar', porDefecto: 'exp', opciones: [o('exp', 'Exponencial', 'r e^{iθ}'), o('angulo', 'Fasorial', 'r ∠ θ'), o('cis', 'cis', 'r cis θ'), o('trig', 'Trigonométrica', 'r (cos θ + i sen θ)')] },
  { id: 'reim', tema: 'Complejos', nombre: 'Partes real e imaginaria', porDefecto: 'Re', opciones: [o('Re', 'Re, Im', 'Re z'), o('frak', 'Góticas', 'ℜ z')] },

  // ---------- teoría de números y aritmética modular
  { id: 'congruencia', tema: 'Números enteros', nombre: 'Congruencia', porDefecto: 'mod', opciones: [o('mod', 'Con (mod n)', 'a ≡ b (mod n)'), o('modsin', 'Con mod sin paréntesis', 'a ≡ b mod n'), o('sub', 'Subíndice', 'a ≡ₙ b')] },
  { id: 'enterosmod', tema: 'Números enteros', nombre: 'Enteros módulo n', porDefecto: 'cociente', opciones: [o('cociente', 'Cociente', 'ℤ/nℤ'), o('corto', 'Cociente corto', 'ℤ/n'), o('sub', 'Subíndice', 'ℤₙ')] },
  { id: 'mcd', tema: 'Números enteros', nombre: 'Máximo común divisor', porDefecto: 'mcd', opciones: [o('mcd', 'mcd (castellano)', 'mcd(a, b)'), o('gcd', 'gcd', 'gcd(a, b)'), o('par', 'Par', '(a, b)')] },
  { id: 'legendre', tema: 'Números enteros', nombre: 'Símbolo de Legendre', porDefecto: 'apilado', opciones: [o('apilado', 'Apilado', '(a sobre p)'), o('barra', 'Barra (DLMF)', '(a | p)'), o('linea', 'En línea', '(a/p)')] },
  { id: 'piso', tema: 'Números enteros', nombre: 'Parte entera', porDefecto: 'iverson', opciones: [o('iverson', 'Piso y techo', '⌊x⌋, ⌈x⌉'), o('gauss', 'Corchetes (Gauss)', '[x]'), o('E', 'E (francesa)', 'E(x)')] },
  { id: 'totiente', tema: 'Números enteros', nombre: 'Función φ de Euler', porDefecto: 'curva', opciones: [o('curva', 'φ', 'φ(n)'), o('recta', 'ϕ', 'ϕ(n)')] },

  // ---------- álgebra
  { id: 'normal', tema: 'Grupos', nombre: 'Subgrupo normal', porDefecto: 'igual', opciones: [o('igual', '⊴', 'N ⊴ G'), o('estricto', '⊲', 'N ⊲ G')] },
  { id: 'isomorfo', tema: 'Grupos', nombre: 'Isomorfismo', porDefecto: 'cong', opciones: [o('cong', '≅', 'G ≅ H'), o('simeq', '≃', 'G ≃ H')] },
  { id: 'ciclico', tema: 'Grupos', nombre: 'Grupo cíclico de orden n', porDefecto: 'C', opciones: [o('C', 'Cₙ', 'Cₙ'), o('Z', 'ℤ/nℤ', 'ℤ/nℤ')] },
  { id: 'lineal', tema: 'Grupos', nombre: 'Grupos lineales', porDefecto: 'sub', opciones: [o('sub', 'Subíndice', 'SL₂(ℤ)'), o('par', 'Dos argumentos', 'SL(2, ℤ)')] },
  { id: 'extension', tema: 'Galois', nombre: 'Extensión de cuerpos', porDefecto: 'barra', opciones: [o('barra', 'Barra', 'L/K'), o('dospuntos', 'Dos puntos (Stewart)', 'L:K'), o('incl', 'Inclusión', 'K ⊆ L')] },
  { id: 'galois', tema: 'Galois', nombre: 'Grupo de Galois', porDefecto: 'Gal', opciones: [o('Gal', 'Gal', 'Gal(L/K)'), o('Aut', 'Aut', 'Aut_K(L)'), o('G', 'G', 'G(L/K)')] },
  { id: 'fijo', tema: 'Galois', nombre: 'Cuerpo fijo', porDefecto: 'sup', opciones: [o('sup', 'Superíndice', 'L^H'), o('Fix', 'Fix', 'Fix(H)'), o('daga', 'Daga (Stewart)', 'H†')] },
  { id: 'modular', tema: 'Formas modulares', nombre: 'Variable del semiplano', porDefecto: 'tau', opciones: [o('tau', 'τ', 'f(τ)'), o('z', 'z', 'f(z)')] },

  // ---------- vectores y matrices
  { id: 'vector', tema: 'Vectores', nombre: 'Vectores', porDefecto: 'arpon', opciones: [o('flecha', 'Flecha', 'v⃗'), o('bfit', 'Negrita itálica (ISO)', '𝒗'), o('bf', 'Negrita recta', '𝐯'), o('arpon', 'Arpón', 'v⇀'), o('subrayado', 'Subrayado (a mano)', 'v̲')] },
  { id: 'versor', tema: 'Vectores', nombre: 'Versores', porDefecto: 'sombrero', opciones: [o('sombrero', 'Sombrero', 'û'), o('e', 'e con subíndice', 'e_u')] },
  { id: 'interno', tema: 'Vectores', nombre: 'Producto escalar', porDefecto: 'punto', opciones: [o('punto', 'Punto', 'u · v'), o('angulos', 'Ángulos', '⟨u, v⟩'), o('par', 'Paréntesis', '(u, v)'), o('braket', 'Dirac', '⟨u|v⟩'), o('trasp', 'Con traspuesta', 'uᵀv')] },
  { id: 'vectorial', tema: 'Vectores', nombre: 'Producto vectorial', porDefecto: 'cruz', opciones: [o('cruz', 'Cruz', 'u × v'), o('cuna', 'Cuña', 'u ∧ v')] },
  { id: 'norma', tema: 'Vectores', nombre: 'Norma', porDefecto: 'doble', opciones: [o('doble', 'Barras dobles', '‖v‖'), o('simple', 'Barras simples', '|v|')] },
  { id: 'einstein', tema: 'Vectores', nombre: 'Sumas sobre índices', porDefecto: 'explicita', opciones: [o('explicita', 'Con Σ', 'Σᵢ aᵢbᵢ'), o('einstein', 'Convenio de Einstein', 'aᵢbᵢ')] },
  { id: 'matsim', tema: 'Matrices', nombre: 'Símbolo de matriz', porDefecto: 'it', opciones: [o('it', 'Itálica', 'A'), o('bfit', 'Negrita itálica (ISO)', '𝑨'), o('bf', 'Negrita recta', '𝐀'), o('cor', 'Entre corchetes (ingeniería)', '[A]')] },
  { id: 'matdelim', tema: 'Matrices', nombre: 'Delimitador de matriz', porDefecto: 'corchetes', opciones: [o('corchetes', 'Corchetes', '[ ]'), o('parentesis', 'Paréntesis', '( )')] },
  { id: 'det', tema: 'Matrices', nombre: 'Determinante', porDefecto: 'barras', opciones: [o('barras', 'Barras', '|A|'), o('det', 'det', 'det A'), o('detpar', 'det con paréntesis', 'det(A)')] },
  { id: 'traspuesta', tema: 'Matrices', nombre: 'Traspuesta', porDefecto: 'T', opciones: [o('T', 'T recta', 'Aᵀ'), o('t', 't', 'Aᵗ'), o('prima', 'Prima', 'A′')] },
  { id: 'adjunta', tema: 'Matrices', nombre: 'Traspuesta conjugada', porDefecto: 'H', opciones: [o('H', 'H', 'Aᴴ'), o('daga', 'Daga', 'A†'), o('asterisco', 'Asterisco', 'A*')] },
  { id: 'identidad', tema: 'Matrices', nombre: 'Matriz identidad', porDefecto: 'I', opciones: [o('I', 'I', 'Iₙ'), o('uno', 'Uno de pizarra', '𝟙'), o('E', 'E (alemana)', 'E')] },

  // ---------- cálculo
  { id: 'derivada', tema: 'Cálculo', nombre: 'Derivadas', porDefecto: 'leibniz', opciones: [o('leibniz', 'Leibniz', 'dy/dx'), o('lagrange', 'Lagrange', 'y′'), o('newton', 'Newton (en el tiempo)', 'ẏ'), o('euler', 'Euler', 'Dₓy')] },
  { id: 'parcial', tema: 'Cálculo', nombre: 'Derivadas parciales', porDefecto: 'leibniz', opciones: [o('leibniz', 'Leibniz', '∂f/∂x'), o('sub', 'Subíndice', 'fₓ'), o('operador', 'Operador', '∂ₓf')] },
  { id: 'nabla', tema: 'Cálculo', nombre: 'Gradiente, divergencia, rotor', porDefecto: 'nabla', opciones: [o('nabla', 'Con ∇', '∇f, ∇·F, ∇×F, ∇²f'), o('nombres', 'Con nombres', 'grad f, div F, rot F, Δf')] },

  // ---------- probabilidad y combinatoria
  { id: 'binomial', tema: 'Combinatoria', nombre: 'Número combinatorio', porDefecto: 'apilado', opciones: [o('apilado', 'Apilado', '(n sobre k)'), o('C', 'C(n, k)', 'C(n, k)'), o('Cnk', 'Con índices', 'Cₙᵏ')] },
  { id: 'esperanza', tema: 'Probabilidad', nombre: 'Esperanza y probabilidad', porDefecto: 'E', opciones: [o('E', 'E y P', 'E[X], P(A)'), o('pizarra', 'De pizarra', '𝔼[X], ℙ(A)'), o('angulos', 'Ángulos (física)', '⟨X⟩')] },
];

export type Elecciones = Record<string, string>;

export function eleccionesPorDefecto(): Elecciones {
  return Object.fromEntries(CONVENCIONES.map((c) => [c.id, c.porDefecto]));
}

// ---------------------------------------------------------------- resolución

interface Ctx {
  e: Elecciones;
  formato: FormatoNumero;
}

const es = (ctx: Ctx, id: string, op: string) => (ctx.e[id] ?? CONVENCIONES.find((c) => c.id === id)?.porDefecto) === op;
const elegida = (ctx: Ctx, id: string) => ctx.e[id] ?? CONVENCIONES.find((c) => c.id === id)!.porDefecto;

/** Letra recta, ya convertida (no la vuelve a tocar la resolución de letras). */
const recta = (s: string): Nodo => ({ t: 'letra', s, alf: 'rm' });

/** Un argumento simple (una letra, un número o una letra con índices) no necesita paréntesis. */
function simple(x: Nodo): boolean {
  if (x.t === 'letra' || x.t === 'num' || x.t === 'etq') return true;
  if (x.t === 'ind') return simple(x.base);
  if (x.t === 'acento' || x.t === 'color') return simple(x.t === 'acento' ? x.base : x.n);
  if (x.t === 'sem') return ['vector', 'versor', 'matsim', 'i', 'e', 'pi', 'conjugado', 'numerico'].includes(x.k);
  return false;
}

const conPar = (x: Nodo) => (simple(x) ? x : par(x));

function constante(ctx: Ctx, s: string): Nodo {
  return es(ctx, 'constantes', 'rectas') ? recta(s) : { t: 'letra', s, alf: 'it' };
}

function nombreTrig(ctx: Ctx, f: string): string {
  if (es(ctx, 'funciones', 'es')) return f;
  const int: Record<string, string> = {
    sen: 'sin', tg: 'tan', cotg: 'cot', cosec: 'csc', arcsen: 'arcsin', arctg: 'arctan', senh: 'sinh', tgh: 'tanh',
  };
  return int[f] ?? f;
}

function conjuntoNumerico(ctx: Ctx, s: string): Nodo {
  return { t: 'letra', s, alf: es(ctx, 'numericos', 'pizarra') ? 'bb' : 'bf' };
}

const derecho = (ctx: Ctx): Nodo => constante(ctx, 'd');

function resolver(x: Extract<Nodo, { t: 'sem' }>, ctx: Ctx): Nodo {
  const [a, b, c] = x.a;
  const opt = x.o ?? {};
  switch (x.k) {
    // ---------- letras y constantes
    case 'e': return constante(ctx, 'e');
    case 'pi': return es(ctx, 'constantes', 'rectas') ? recta('π') : { t: 'letra', s: 'π', alf: 'it' };
    case 'i': {
      const s = es(ctx, 'imaginaria', 'j') ? 'j' : 'i';
      return constante(ctx, s);
    }
    case 'dif': return fila(derecho(ctx), a); // dx
    case 'conjunto-numerico': return conjuntoNumerico(ctx, String(opt.s));
    case 'trig': {
      const nombre = fn(nombreTrig(ctx, String(opt.f)));
      const cab = opt.pot !== undefined ? sup(nombre, n(Number(opt.pot))) : nombre;
      return fila(cab, esp(0.17), conPar(a));
    }
    case 'ln': return fila(fn(elegida(ctx, 'logaritmo')), esp(0.17), conPar(a));
    case 'producto': {
      const h: Nodo[] = [];
      x.a.forEach((y, i) => {
        if (i) {
          if (es(ctx, 'producto', 'punto')) h.push(op('·'));
          else if (es(ctx, 'producto', 'cruz')) h.push(op('×'));
          else h.push(esp(0.1));
        }
        h.push(y);
      });
      return { t: 'fila', h };
    }
    case 'max': {
      if (es(ctx, 'maximo', 'funcion')) return fila(fn('máx'), par(lista(a, b)));
      return casos([a, fila(txt('si'), esp(0.3), a, rel('≥'), b)], [b, fila(txt('si'), esp(0.3), a, rel('<'), b)]);
    }

    // ---------- conjuntos
    case 'subconjunto': {
      const propio = !!opt.propio;
      const s = es(ctx, 'subconjunto', 'iso') ? (propio ? '⊂' : '⊆') : propio ? '⊊' : '⊂';
      return fila(a, rel(opt.no ? (s === '⊆' ? '⊈' : '⊄') : s), b);
    }
    case 'complemento': {
      const e = elegida(ctx, 'complemento');
      if (e === 'barra') return acento('barra', a);
      if (e === 'prima') return sup(a, sim('′'));
      if (e === 'diferencia') return fila(b ?? { t: 'letra', s: 'U' }, op('∖'), a);
      return sup(a, recta('c'));
    }
    case 'comprension':
      return delim('{', '}', a, es(ctx, 'comprension', 'barra') ? rel('|') : rel(':'), b);
    case 'naturales': {
      const conCeroPorDefecto = es(ctx, 'naturales', 'con-cero');
      const N = conjuntoNumerico(ctx, 'N');
      if (opt.cero === undefined) return N;
      if (opt.cero) return conCeroPorDefecto ? N : sub(N, n(0));
      return conCeroPorDefecto ? sup(N, sim('∗')) : N;
    }
    case 'intervalo': {
      const bourbaki = es(ctx, 'intervalo', 'corchetes');
      const izqAbierto = opt.izq === 'abierto';
      const derAbierto = opt.der === 'abierto';
      const i = izqAbierto ? (bourbaki ? ']' : '(') : '[';
      const d = derAbierto ? (bourbaki ? '[' : ')') : ']';
      return delim(i as never, d as never, lista(a, b));
    }

    // ---------- lógica
    case 'no': {
      const e = elegida(ctx, 'negacion');
      if (e === 'barra') return acento('barra', a);
      return fila(sim(e === 'tilde' ? '∼' : '¬'), a);
    }
    case 'implica': return fila(a, rel(es(ctx, 'implicacion', 'doble') ? '⇒' : es(ctx, 'implicacion', 'simple') ? '→' : '⊃'), b);
    case 'y': return fila(a, op(es(ctx, 'conjuncion', 'cuna') ? '∧' : es(ctx, 'conjuncion', 'et') ? '&' : '·'), b);

    // ---------- complejos
    case 'conjugado': return es(ctx, 'conjugado', 'barra') ? acento('barra', a) : sup(a, sim('∗'));
    case 'Re': case 'Im': {
      const cab = es(ctx, 'reim', 'frak') ? { t: 'letra', s: x.k === 'Re' ? 'R' : 'I', alf: 'frak' } as Nodo : fn(x.k);
      return fila(cab, esp(0.17), conPar(a));
    }
    case 'polar': {
      const iota = resolver({ t: 'sem', k: 'i', a: [] }, ctx);
      const e = elegida(ctx, 'polar');
      if (e === 'angulo') return fila(a, rel('∠'), b);
      if (e === 'cis') return fila(a, esp(0.17), fn('cis'), esp(0.17), b);
      if (e === 'trig') {
        const sen = resolver({ t: 'sem', k: 'trig', a: [b], o: { f: 'sen' } }, ctx);
        const cos = resolver({ t: 'sem', k: 'trig', a: [b], o: { f: 'cos' } }, ctx);
        const im = es(ctx, 'imaginaria', 'j') ? fila(iota, sen) : fila(iota, esp(0.1), sen);
        return fila(a, esp(0.1), par(cos, op('+'), im));
      }
      return fila(a, sup(constante(ctx, 'e'), fila(iota, b)));
    }

    // ---------- números enteros
    case 'congruencia': {
      const e = elegida(ctx, 'congruencia');
      if (e === 'sub') return fila(a, { t: 'ind', base: rel('≡'), sub: c }, b);
      if (e === 'modsin') return fila(a, rel('≡'), b, esp(0.6), txt('mod'), esp(0.25), c);
      return fila(a, rel('≡'), b, esp(0.6), par(txt('mod'), esp(0.25), c));
    }
    case 'enteros-mod': {
      const Z = conjuntoNumerico(ctx, 'Z');
      const e = elegida(ctx, 'enterosmod');
      if (e === 'sub') return sub(Z, a);
      if (e === 'corto') return fila(Z, sim('/'), a);
      return fila(Z, sim('/'), a, Z);
    }
    case 'mcd': case 'mcm': {
      const e = elegida(ctx, 'mcd');
      if (e === 'par') return x.k === 'mcd' ? par(lista(a, b)) : cor(lista(a, b));
      const nombre = e === 'gcd' ? (x.k === 'mcd' ? 'gcd' : 'lcm') : x.k;
      return fila(fn(nombre), par(lista(a, b)));
    }
    case 'legendre': {
      const e = elegida(ctx, 'legendre');
      if (e === 'barra') return par(a, rel('|'), b);
      if (e === 'linea') return par(a, sim('/'), b);
      return par({ t: 'frac', num: a, den: b, forma: 'binom' });
    }
    case 'piso': case 'techo': {
      const e = elegida(ctx, 'piso');
      if (e === 'gauss' && x.k === 'piso') return cor(a);
      if (e === 'E' && x.k === 'piso') return fila(recta('E'), par(a));
      return x.k === 'piso' ? delim('⌊', '⌋', a) : delim('⌈', '⌉', a);
    }
    case 'totiente': return fila({ t: 'letra', s: es(ctx, 'totiente', 'curva') ? 'φ' : 'ϕ' }, par(a));
    case 'divide': return fila(a, rel(opt.no ? '∤' : '∣'), b);

    // ---------- grupos y Galois
    case 'normal': return fila(a, rel(es(ctx, 'normal', 'igual') ? '⊴' : '⊲'), b);
    case 'isomorfo': return fila(a, rel(es(ctx, 'isomorfo', 'cong') ? '≅' : '≃'), b);
    case 'ciclico': return es(ctx, 'ciclico', 'C') ? sub(recta('C'), a) : resolver({ t: 'sem', k: 'enteros-mod', a: [a] }, { ...ctx, e: { ...ctx.e, enterosmod: 'cociente' } });
    case 'lineal': {
      const nombre = fn(String(opt.g ?? 'SL'));
      return es(ctx, 'lineal', 'sub') ? fila(sub(nombre, a), par(b)) : fila(nombre, par(lista(a, b)));
    }
    case 'extension': {
      const e = elegida(ctx, 'extension');
      if (e === 'incl') return fila(b, rel('⊆'), a);
      return fila(a, e === 'barra' ? sim('/') : sim(':'), b);
    }
    case 'grado': return cor(a, sim(':'), b);
    case 'galois': {
      const e = elegida(ctx, 'galois');
      const ext = es(ctx, 'extension', 'dospuntos') ? fila(a, sim(':'), b) : fila(a, sim('/'), b);
      if (e === 'Aut') return fila(sub(fn('Aut'), b), par(a));
      if (e === 'G') return fila(recta('G'), par(ext));
      return fila(fn('Gal'), par(ext));
    }
    case 'fijo': {
      const e = elegida(ctx, 'fijo');
      if (e === 'Fix') return fila(fn('Fix'), par(b));
      if (e === 'daga') return sup(b, sim('†'));
      return sup(a, b);
    }
    case 'var-modular': return { t: 'letra', s: es(ctx, 'modular', 'tau') ? 'τ' : 'z', c: (opt.c as never) ?? undefined };

    // ---------- vectores
    case 'vector': {
      const e = elegida(ctx, 'vector');
      if (e === 'bfit' || e === 'bf') return conAlfabeto(a, e);
      if (e === 'arpon') return acento('arpon', a);
      if (e === 'subrayado') return acento('subrayado', a);
      return acento('vec', a);
    }
    case 'versor': return es(ctx, 'versor', 'sombrero') ? acento('sombrero', a) : sub(recta('e'), a);
    case 'interno': {
      const e = elegida(ctx, 'interno');
      if (e === 'angulos') return delim('⟨', '⟩', lista(a, b));
      if (e === 'par') return par(lista(a, b));
      if (e === 'braket') return delim('⟨', '⟩', a, rel('|'), b);
      if (e === 'trasp') return fila(resolver({ t: 'sem', k: 'traspuesta', a: [a] }, ctx), b);
      return fila(a, op('·'), b);
    }
    case 'vectorial': return fila(a, op(es(ctx, 'vectorial', 'cruz') ? '×' : '∧'), b);
    case 'norma': return es(ctx, 'norma', 'doble') ? delim('‖', '‖', a) : delim('|', '|', a);
    case 'einstein': // a = índice, b = término
      return es(ctx, 'einstein', 'einstein') ? b : fila({ t: 'grande', s: '∑', abajo: a }, b);

    // ---------- matrices
    case 'matsim': {
      const e = elegida(ctx, 'matsim');
      if (e === 'cor') return cor(a);
      if (e === 'bfit' || e === 'bf') return conAlfabeto(a, e);
      return a;
    }
    case 'matriz': { // a = nodo matriz
      if (opt.det) return delim('|', '|', a);
      return es(ctx, 'matdelim', 'corchetes') ? delim('[', ']', a) : delim('(', ')', a);
    }
    case 'det': {
      const e = elegida(ctx, 'det');
      // con barras o con det( ), un paréntesis propio del argumento sobra
      const interior = a.t === 'delim' && a.a === '(' && a.c === ')' ? a.cuerpo : a;
      if (e === 'barras') return delim('|', '|', interior);
      if (e === 'detpar') return fila(fn('det'), par(interior));
      return fila(fn('det'), esp(0.17), a);
    }
    case 'traspuesta': {
      const e = elegida(ctx, 'traspuesta');
      return sup(a, e === 'prima' ? sim('′') : recta(e));
    }
    case 'adjunta': {
      const e = elegida(ctx, 'adjunta');
      return sup(a, e === 'H' ? recta('H') : sim(e === 'daga' ? '†' : '∗'));
    }
    case 'identidad': {
      const e = elegida(ctx, 'identidad');
      if (e === 'uno') return { t: 'letra', s: '1', alf: 'bb' };
      const I = recta(e === 'E' ? 'E' : 'I');
      return a ? sub(I, a) : I;
    }

    // ---------- cálculo
    case 'derivada': { // a = función, b = variable; o.orden, o un tercer argumento si el orden es un símbolo (n)
      const simbolico = x.a[2];
      const k = simbolico ? NaN : Number(opt.orden ?? 1);
      const nk = simbolico ?? n(k);
      const e = elegida(ctx, 'derivada');
      const d = derecho(ctx);
      const potencia = (y: Nodo) => (k === 1 ? y : sup(y, nk));
      const esTiempo = b && b.t === 'letra' && b.s === 't';
      if (e === 'newton' && esTiempo && k <= 3) return acento(k === 1 ? 'punto' : k === 2 ? 'dospuntos' : 'trespuntos', a);
      if (e === 'lagrange' || (e === 'newton' && !esTiempo)) {
        const primas = k >= 1 && k <= 3 ? sim('′'.repeat(k)) : par(nk);
        return sup(a, primas);
      }
      if (e === 'euler') return fila(subsupD(b, k === 1 ? undefined : nk), a);
      return { t: 'frac', num: fila(potencia(d), a), den: fila(d, potencia(b)) };
    }
    case 'parcial': { // a = función, resto = variables (repetidas para órdenes altos)
      const vars = x.a.slice(1);
      const e = elegida(ctx, 'parcial');
      if (e === 'sub') return { t: 'ind', base: a, sub: fila(...vars) };
      if (e === 'operador') return fila(...vars.map((y) => sub(sim('∂'), y)), a);
      const grupos: [Nodo, number][] = [];
      for (const y of vars) {
        const ult = grupos[grupos.length - 1];
        if (ult && JSON.stringify(ult[0]) === JSON.stringify(y)) ult[1]++;
        else grupos.push([y, 1]);
      }
      const orden = vars.length;
      const num = fila(orden === 1 ? sim('∂') : sup(sim('∂'), n(orden)), a);
      const den = fila(...grupos.flatMap(([y, m]) => [sim('∂'), m === 1 ? y : sup(y, n(m))]));
      return { t: 'frac', num, den };
    }
    case 'grad': case 'div': case 'rot': case 'lap': {
      const nab = es(ctx, 'nabla', 'nabla');
      if (x.k === 'grad') return nab ? fila(sim('∇'), a) : fila(fn('grad'), esp(0.17), a);
      if (x.k === 'div') return nab ? fila(sim('∇'), op('·'), a) : fila(fn('div'), esp(0.17), a);
      if (x.k === 'rot') return nab ? fila(sim('∇'), op('×'), a) : fila(fn(es(ctx, 'funciones', 'es') ? 'rot' : 'curl'), esp(0.17), a);
      return nab ? fila(sup(sim('∇'), n(2)), a) : fila(sim('Δ'), a);
    }
    case 'integral-d': // a = integrando, b = variable
      return fila(a, esp(0.17), derecho(ctx), b);

    // ---------- combinatoria y probabilidad
    case 'binomial': {
      const e = elegida(ctx, 'binomial');
      if (e === 'C') return fila(recta('C'), par(lista(a, b)));
      if (e === 'Cnk') return { t: 'ind', base: recta('C'), sub: a, sup: b };
      return par({ t: 'frac', num: a, den: b, forma: 'binom' });
    }
    case 'esperanza': case 'prob': case 'varianza': {
      const e = elegida(ctx, 'esperanza');
      if (x.k === 'varianza') return fila(fn('Var'), cor(a));
      if (x.k === 'esperanza' && e === 'angulos') return delim('⟨', '⟩', a);
      const letra = x.k === 'esperanza' ? 'E' : 'P';
      const cab: Nodo = e === 'pizarra' ? { t: 'letra', s: letra, alf: 'bb' } : recta(letra);
      return fila(cab, x.k === 'esperanza' ? cor(a) : par(a));
    }
  }
  return fila(txt(`¿${x.k}?`));

  function subsupD(y: Nodo, orden?: Nodo): Nodo {
    return { t: 'ind', base: recta('D'), sub: y, sup: orden };
  }
}

function conAlfabeto(x: Nodo, alf: Alfabeto): Nodo {
  if (x.t === 'letra') return { ...x, alf };
  if (x.t === 'ind') return { ...x, base: conAlfabeto(x.base, alf) };
  if (x.t === 'color') return { ...x, n: conAlfabeto(x.n, alf) };
  return x;
}

// ---------------------------------------------------------------- expansión completa

/** Los signos con que termina algo que se puede multiplicar: un cierre, una prima, ∞… */
const CIERRES = new Set([')', ']', '}', '⟩', '⌋', '⌉', '′', '′′', '′′′', '″', '‴', '%', '∞', '!']);

/** Si algo empieza con el nombre de una función (sen, ln, máx…). */
function empiezaConFuncion(x: Nodo | undefined): boolean {
  switch (x?.t) {
    case 'fn': return true;
    case 'fila': return empiezaConFuncion(x.h[0]);
    case 'ind': return !x.presub && !x.presup && empiezaConFuncion(x.base);
    case 'color': return empiezaConFuncion(x.n);
    default: return false;
  }
}

/** Si algo termina en un factor (no en un operador, una apertura o un espacio). */
function terminaEnFactor(x: Nodo | undefined): boolean {
  switch (x?.t) {
    case 'num': case 'letra': case 'etq': case 'fn': case 'ind': case 'frac': case 'raiz': case 'delim': case 'matriz': case 'acento': return true;
    case 'sim': return CIERRES.has(x.s);
    case 'fila': return terminaEnFactor(x.h[x.h.length - 1]);
    case 'color': return terminaEnFactor(x.n);
    default: return false;
  }
}

/** Un factor y una función al lado llevan un espacio fino en el medio: «x sen(x)», no «xsen(x)». */
function conEspacioAntesDeFuncion(h: Nodo[]): Nodo[] {
  return h.flatMap((y, i) => (i && empiezaConFuncion(y) && terminaEnFactor(h[i - 1]) ? [esp(0.17), y] : [y]));
}

function letras(ctx: Ctx, s: string, alf: Alfabeto | undefined): string {
  if (alf) return enAlfabeto(s, alf);
  let out = '';
  for (const ch of s) {
    if (esGriegaMayuscula(ch)) out += es(ctx, 'griegas', 'rectas') ? ch : enAlfabeto(ch, 'it');
    else if (/[0-9]/.test(ch)) out += ch;
    else out += enAlfabeto(ch, 'it');
  }
  return out;
}

/**
 * Convierte un árbol con nodos semánticos en uno de presentación, según las convenciones elegidas.
 * Las letras quedan ya convertidas a sus caracteres matemáticos (alf = 'rm') y los números escritos.
 */
export function expandir(x: Nodo, e: Elecciones = {}, ctxPrevio?: Ctx): Nodo {
  const ctx: Ctx = ctxPrevio ?? {
    e,
    formato: { decimal: (e.decimal ?? 'coma') === 'coma' ? ',' : '.', miles: (e.miles ?? 'fino') as FormatoNumero['miles'] },
  };
  const X = (y: Nodo) => expandir(y, e, ctx);
  const Xo = (y?: Nodo) => (y ? X(y) : undefined);
  switch (x.t) {
    case 'num': return { t: 'num', v: escribirNumero(x.v, ctx.formato, x.dec), c: x.c };
    case 'letra': return x.alf === 'rm' ? x : { t: 'letra', s: letras(ctx, x.s, x.alf), alf: 'rm', c: x.c };
    case 'etq': return { t: 'etq', s: es(ctx, 'etiquetas', 'rectas') ? x.s : enAlfabeto(x.s, 'it'), c: x.c };
    case 'fila': return { t: 'fila', h: conEspacioAntesDeFuncion(x.h.map(X)) };
    case 'ind': return { t: 'ind', base: X(x.base), sub: Xo(x.sub), sup: Xo(x.sup), presub: Xo(x.presub), presup: Xo(x.presup) };
    case 'frac': {
      const forma = x.forma ?? (es(ctx, 'fraccion', 'linea') ? 'linea' : 'apilada');
      if (forma === 'linea') {
        const envolver = (y: Nodo) => (simple(y) ? y : par(y));
        return X(fila(envolver(x.num), sim('/'), envolver(x.den)));
      }
      return { t: 'frac', num: X(x.num), den: X(x.den), forma };
    }
    case 'raiz': return { t: 'raiz', rad: X(x.rad), indice: Xo(x.indice) };
    case 'delim': return { ...x, cuerpo: X(x.cuerpo) };
    case 'grande': return { ...x, abajo: Xo(x.abajo), arriba: Xo(x.arriba) };
    case 'matriz': return { ...x, filas: x.filas.map((f) => f.map(X)) };
    case 'casos': return { t: 'casos', filas: x.filas.map(([a, b]) => [X(a), Xo(b)] as [Nodo, Nodo?]) };
    case 'acento': return { ...x, base: X(x.base), etiqueta: Xo(x.etiqueta) };
    case 'apilar': return { t: 'apilar', centro: X(x.centro), arriba: Xo(x.arriba), abajo: Xo(x.abajo) };
    case 'flecha': return { ...x, arriba: Xo(x.arriba), abajo: Xo(x.abajo) };
    case 'diagrama': return { t: 'diagrama', celdas: x.celdas.map((f) => f.map((c) => (c ? X(c) : null))) };
    case 'color': return { t: 'color', c: x.c, n: X(x.n) };
    case 'sem': return X(resolver(x, ctx));
    default: return x;
  }
}

/** Atajo: texto de un nodo semántico tal como quedaría (sirve para pruebas y para el selector). */
export const resolverTexto = (x: Nodo, e: Elecciones = {}): string => textoPlano(expandir(x, e));

/** Texto plano de un árbol de presentación (sin estructura). */
export function textoPlano(x: Nodo): string {
  switch (x.t) {
    case 'num': return String(x.v);
    case 'letra': case 'etq': case 'fn': case 'op': case 'rel': case 'sim': case 'txt': return x.s;
    case 'esp': return ' ';
    case 'fila': return x.h.map(textoPlano).join('');
    case 'ind': return [x.presup && `^${textoPlano(x.presup)}`, x.presub && `_${textoPlano(x.presub)}`, textoPlano(x.base), x.sub && `_${textoPlano(x.sub)}`, x.sup && `^${textoPlano(x.sup)}`].filter(Boolean).join('');
    case 'frac': return `(${textoPlano(x.num)})/(${textoPlano(x.den)})`;
    case 'raiz': return `√(${textoPlano(x.rad)})`;
    case 'delim': return `${x.a}${textoPlano(x.cuerpo)}${x.c}`;
    case 'grande': return x.s;
    case 'matriz': return x.filas.map((f) => f.map(textoPlano).join(' ')).join('; ');
    case 'casos': return x.filas.map(([a, b]) => textoPlano(a) + (b ? ' ' + textoPlano(b) : '')).join('; ');
    case 'acento': return `${x.a}(${textoPlano(x.base)})`;
    case 'apilar': return textoPlano(x.centro);
    case 'flecha': return '→';
    case 'diagrama': return '';
    case 'color': return textoPlano(x.n);
    case 'sem': return `sem:${x.k}`;
  }
}

// reexporto para que los ejemplos no tengan que importar de dos lados
export { apilar, flecha };
