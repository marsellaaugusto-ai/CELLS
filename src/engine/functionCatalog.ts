// The functions people are offered, with what each one is for and the shape of its arguments:
// the «Fórmulas» panel lists them by subject, and the formula editor suggests them while a name
// is typed (formulaAssist.ts). Names are the Spanish ones; the English ones work too.

import { SPANISH_FUNCTIONS } from './translate';

/** The functions offered in «Insertar función», by subject. */
export const FUNCTION_GROUPS: { title: string; items: { name: string; help: string }[] }[] = [
  {
    title: 'Básicas',
    items: [
      { name: 'SUMA', help: 'Suma un rango: =SUMA(A1:A10)' },
      { name: 'PROMEDIO', help: 'Promedio: =PROMEDIO(B2:B20)' },
      { name: 'CONTAR', help: 'Cuenta celdas con números' },
      { name: 'MAX', help: 'El valor más grande' },
      { name: 'MIN', help: 'El valor más chico' },
      { name: 'SI', help: '=SI(A1>10; "alto"; "bajo")' },
      { name: 'SUMAR.SI', help: '=SUMAR.SI(B:B; "Acero"; E:E)' },
      { name: 'CONTAR.SI', help: '=CONTAR.SI(G:G; "Activo")' },
      { name: 'BUSCARV', help: '=BUSCARV(valor; A:D; 3; FALSO)' },
      { name: 'REDONDEAR', help: '=REDONDEAR(A1; 2)' },
      { name: 'CONCATENAR', help: 'Une textos' },
      { name: 'HOY', help: 'La fecha de hoy' },
    ],
  },
  {
    title: 'Aritmética y teoría de números',
    items: [
      { name: 'ES.PAR', help: '¿Es par? =ES.PAR(14) → VERDADERO' },
      { name: 'ES.IMPAR', help: '¿Es impar? =ES.IMPAR(7) → VERDADERO' },
      { name: 'ES.PRIMO', help: '¿Es primo? =ES.PRIMO(97) → VERDADERO' },
      { name: 'ES.DIVISIBLE', help: '¿21 es divisible por 7? =ES.DIVISIBLE(21; 7)' },
      { name: 'RESIDUO', help: 'Resto de la división: =RESIDUO(17; 5) → 2' },
      { name: 'COCIENTE', help: 'División entera: =COCIENTE(17; 5) → 3' },
      { name: 'M.C.D', help: 'Máximo común divisor: =M.C.D(12; 18) → 6' },
      { name: 'M.C.M', help: 'Mínimo común múltiplo: =M.C.M(4; 6) → 12' },
      { name: 'FACTORIZAR', help: 'Factores primos: =FACTORIZAR(360) → 2³ · 3² · 5' },
      { name: 'DIVISORES', help: 'Lista de divisores: =DIVISORES(12) → 1, 2, 3, 4, 6, 12' },
      { name: 'NUM.DIVISORES', help: 'Cuántos divisores tiene: τ(n)' },
      { name: 'SUMA.DIVISORES', help: 'Suma de sus divisores: σ(n)' },
      { name: 'ES.PERFECTO', help: '¿Es igual a la suma de sus divisores propios? (6, 28…)' },
      { name: 'SON.COPRIMOS', help: '¿No comparten factores? =SON.COPRIMOS(8; 15)' },
      { name: 'PRIMO.SIGUIENTE', help: 'El primo que sigue: =PRIMO.SIGUIENTE(13) → 17' },
      { name: 'PRIMO.N', help: 'El n-ésimo primo: =PRIMO.N(10) → 29' },
      { name: 'CONTAR.PRIMOS', help: 'Primos hasta n: π(100) = 25' },
      { name: 'PHI.EULER', help: 'Función φ de Euler: coprimos con n hasta n' },
      { name: 'POTENCIA.MOD', help: 'Potencia modular exacta: =POTENCIA.MOD(7; 128; 13)' },
      { name: 'FIBONACCI', help: 'El n-ésimo número de Fibonacci: =FIBONACCI(10) → 55' },
      { name: 'FACT', help: 'Factorial: =FACT(5) → 120' },
      { name: 'COMBINAT', help: 'Combinaciones: =COMBINAT(5; 2) → 10' },
      { name: 'SUMA.DIGITOS', help: 'Suma de las cifras: =SUMA.DIGITOS(1234) → 10' },
    ],
  },
  {
    title: 'Matrices: operaciones',
    items: [
      { name: 'MMULT', help: 'Producto de matrices: =MMULT(A1:B2; D1:D2). El resultado ocupa las celdas de al lado' },
      { name: 'MINVERSA', help: 'Matriz inversa: =MINVERSA(A1:C3)' },
      { name: 'TRANSPONER', help: 'Matriz transpuesta' },
      { name: 'MPOTENCIA', help: 'Potencia de una matriz: =MPOTENCIA(A1:B2; 3) es A·A·A' },
      { name: 'MATRIZ.UNIDAD', help: 'Matriz identidad de n×n: =MATRIZ.UNIDAD(3)' },
      { name: 'SECUENCIA', help: 'Números seguidos: =SECUENCIA(5) es 1…5 en una columna; =SECUENCIA(filas; columnas; inicio; paso)' },
      { name: 'CONVERTIR', help: 'Pasa de una unidad a otra de la misma magnitud: =CONVERTIR(72;"km/h";"m/s") da 20; también °C, kgf, psi, kWh…' },
      { name: 'ESCALONADA', help: 'Forma escalonada reducida por filas (Gauss–Jordan)' },
      { name: 'NUCLEO', help: 'Una base del núcleo (espacio nulo), en columnas' },
      { name: 'INDICE', help: 'Un elemento: =INDICE(MMULT(MINVERSA(K); F); 2; 1)' },
      { name: 'A1:B2*2', help: 'Operaciones elemento a elemento: =A1:B2+D1:E2, =A1:B2*10' },
    ],
  },
  {
    title: 'Matrices: propiedades',
    items: [
      { name: 'RANGO.MATRIZ', help: 'Rango: cuántas filas (o columnas) son linealmente independientes' },
      { name: 'NULIDAD', help: 'Dimensión del núcleo: columnas − rango' },
      { name: 'MDETERM', help: 'Determinante: cuánto cambia el volumen; 0 si no es invertible' },
      { name: 'TRAZA', help: 'Suma de la diagonal (= suma de los autovalores)' },
      { name: 'NORMA.MATRIZ', help: 'Norma de Frobenius: raíz de la suma de todos los elementos al cuadrado' },
      { name: 'AUTOVALORES', help: 'Autovalores en una columna, repetidos según su multiplicidad; los complejos como 1+2i' },
      { name: 'AUTOVECTORES', help: 'Autovectores de los autovalores reales, en columnas y de largo 1' },
      { name: 'POLI.CARACTERISTICO', help: 'det(A − λI): coeficientes de mayor a menor grado; con ;VERDADERO, como texto' },
      { name: 'POLI.MINIMAL', help: 'Polinomio mónico de menor grado con m(A) = 0; con ;VERDADERO, como texto' },
      { name: 'FORMA.JORDAN', help: 'Forma de Jordan (real): bloques en la diagonal, con 1 arriba de ella' },
      { name: 'SIGNATURA', help: 'De una matriz simétrica: cuántos autovalores positivos, negativos y nulos' },
      { name: 'ES.SIMETRICA', help: '¿A = Aᵀ? También ES.INVERTIBLE, ES.ORTOGONAL, ES.DIAGONALIZABLE, ES.DEF.POSITIVA' },
    ],
  },
  {
    title: 'Matrices: Gauss y descomposiciones',
    items: [
      { name: 'GAUSS.PASOS', help: 'Eliminación de Gauss paso a paso, con cada operación (F₂ ← F₂ − 3·F₁); con ;VERDADERO sigue hasta la escalonada reducida' },
      { name: 'GAUSS.PASO', help: 'La matriz después de k operaciones: =GAUSS.PASO(A1:C3; 2). GAUSS.OPERACION(A1:C3; 2) dice cuál fue' },
      { name: 'LU', help: 'P·A = L·U: =LU(A) es L; =LU(A; "U") y =LU(A; "P") las otras' },
      { name: 'QR', help: 'A = Q·R: =QR(A) es Q (columnas ortonormales), =QR(A; "R") es R' },
      { name: 'CHOLESKY', help: 'A = L·Lᵀ, para A simétrica y definida positiva' },
      { name: 'SVD', help: 'A = U·Σ·Vᵀ: =SVD(A) es U; =SVD(A; "S") es Σ y =SVD(A; "V") es V' },
      { name: 'VALORES.SINGULARES', help: 'σ₁ ≥ σ₂ ≥ … en una columna: cuánto estira A en cada dirección' },
      { name: 'GRAM.SCHMIDT', help: 'Ortonormaliza las columnas de A (con ;FALSO, solo ortogonales)' },
      { name: 'MINIMOS.CUADRADOS', help: 'El x que hace mínimo ‖A·x − b‖: =MINIMOS.CUADRADOS(A; b)' },
    ],
  },
  {
    title: 'Vectores y Aᵏx',
    items: [
      { name: 'PRODUCTO.ESCALAR', help: 'u·v = u₁v₁ + u₂v₂ + …; vectores en fila o en columna' },
      { name: 'PRODUCTO.VECTORIAL', help: 'u × v, de vectores de 3 componentes: perpendicular a los dos' },
      { name: 'ANGULO.VECTORES', help: 'El ángulo entre u y v, en radianes (con GRADOS, en grados)' },
      { name: 'PROYECCION', help: 'Proyección de b sobre un vector, o sobre el espacio de las columnas de una matriz' },
      { name: 'ITERAR.MATRIZ', help: 'x₀, A·x₀, A²·x₀ … Aᵏ·x₀, una fila por paso: =ITERAR.MATRIZ(A; x₀; 20)' },
      { name: 'ESTADO.ESTACIONARIO', help: 'De una matriz de Markov (columnas que suman 1): el vector que P deja fijo' },
    ],
  },
  {
    title: 'Cónicas y sistemas',
    items: [
      { name: 'TIPO.CONICA', help: 'Qué es la cónica de una matriz 3×3 M ([x y 1]·M·[x y 1]ᵀ = 0): elipse, hipérbola, parábola…' },
      { name: 'CENTRO.CONICA', help: 'El centro (x; y) de la cónica, en una fila; #¡NUM! si es una parábola' },
      { name: 'CONICA.REDUCIDA', help: "La ecuación en sus ejes principales, por ejemplo 2x'² + 8y'² − 8 = 0" },
      { name: 'CLASIFICAR.SISTEMA', help: 'A·x = b por Rouché–Frobenius: compatible determinado, indeterminado o incompatible' },
      { name: 'RESOLVER.SISTEMA', help: 'La solución de A·x = b en una columna (con parámetros libres, la que los pone en 0)' },
    ],
  },
  {
    title: 'Números complejos',
    items: [
      { name: 'CCR', help: 'Coeficiente conjunto real: CCR(a+bi) = a + b, porque a + (bi)/i = a + b' },
      { name: 'COMPLEJO', help: 'COMPLEJO(a; b) escribe a+bi. Los complejos se escriben como en Excel: 3+2i, -i, 0.5-2j' },
      { name: 'IM.REAL', help: 'Parte real; IMAGINARIO da la parte imaginaria' },
      { name: 'IM.ABS', help: 'Módulo |z| = √(a² + b²)' },
      { name: 'IM.ANGULO', help: 'Argumento de z en radianes (con GRADOS, en grados)' },
      { name: 'IM.CONJUGADA', help: 'Conjugado: a − bi' },
      { name: 'IM.SUM', help: 'Suma; también IM.SUSTR, IM.PRODUCT, IM.DIV' },
      { name: 'IM.POT', help: 'Potencia zⁿ (De Moivre); IM.RAIZ2 es la raíz cuadrada principal' },
      { name: 'IM.RAICES', help: 'Las n raíces n-ésimas de z en una columna: los vértices de un polígono regular' },
      { name: 'IM.POLAR', help: 'Forma polar r∠θ° (módulo y argumento en grados)' },
      { name: 'COMPLEJO.POLAR', help: 'De polar a binómica: COMPLEJO.POLAR(r; θ; [VERDADERO si θ está en grados])' },
      { name: 'IM.EXP', help: 'e^z; también IM.LN, IM.SENO, IM.COS' },
    ],
  },
];

/**
 * The arguments of each function, as the help writes them ("[…]" is optional, "…" repeats).
 * Functions not listed here are still suggested, without their arguments.
 */
export const SIGNATURES: Record<string, string> = {
  // Basic
  SUMA: 'número1; [número2]; …',
  PROMEDIO: 'número1; [número2]; …',
  CONTAR: 'valor1; [valor2]; …',
  CONTARA: 'valor1; [valor2]; …',
  MAX: 'número1; [número2]; …',
  MIN: 'número1; [número2]; …',
  PRODUCTO: 'número1; [número2]; …',
  MEDIANA: 'número1; [número2]; …',
  DESVEST: 'número1; [número2]; …',
  SUMAPRODUCTO: 'matriz1; [matriz2]; …',
  'SUMA.CUADRADOS': 'número1; [número2]; …',
  SI: 'prueba_lógica; valor_si_verdadero; [valor_si_falso]',
  'SI.ERROR': 'valor; valor_si_error',
  'SI.CONJUNTO': 'prueba1; valor1; [prueba2; valor2]; …',
  Y: 'lógico1; [lógico2]; …',
  O: 'lógico1; [lógico2]; …',
  NO: 'lógico',
  'SUMAR.SI': 'rango; criterio; [rango_suma]',
  'CONTAR.SI': 'rango; criterio',
  'PROMEDIO.SI': 'rango; criterio; [rango_promedio]',
  BUSCARV: 'valor_buscado; matriz; columna; [ordenado]',
  BUSCARH: 'valor_buscado; matriz; fila; [ordenado]',
  INDICE: 'matriz; fila; [columna]',
  COINCIDIR: 'valor_buscado; rango; [tipo]',
  ELEGIR: 'índice; valor1; [valor2]; …',
  REDONDEAR: 'número; decimales',
  'REDONDEAR.MAS': 'número; decimales',
  'REDONDEAR.MENOS': 'número; decimales',
  TRUNCAR: 'número; [decimales]',
  ENTERO: 'número',
  ABS: 'número',
  SIGNO: 'número',
  RAIZ: 'número',
  POTENCIA: 'base; exponente',
  EXP: 'número',
  LN: 'número',
  LOG: 'número; [base]',
  LOG10: 'número',
  PI: '',
  SENO: 'ángulo_en_radianes',
  COS: 'ángulo_en_radianes',
  TAN: 'ángulo_en_radianes',
  ASENO: 'número',
  ACOS: 'número',
  ATAN: 'número',
  ATAN2: 'x; y',
  SENOH: 'número',
  GRADOS: 'radianes',
  RADIANES: 'grados',
  ALEATORIO: '',
  'ALEATORIO.ENTRE': 'inferior; superior',
  CONCATENAR: 'texto1; [texto2]; …',
  IZQUIERDA: 'texto; [caracteres]',
  DERECHA: 'texto; [caracteres]',
  EXTRAE: 'texto; posición; caracteres',
  LARGO: 'texto',
  MAYUSC: 'texto',
  MINUSC: 'texto',
  ESPACIOS: 'texto',
  TEXTO: 'valor; formato',
  HOY: '',
  AHORA: '',
  FECHA: 'año; mes; día',
  'AÑO': 'fecha',
  MES: 'fecha',
  DIA: 'fecha',
  ESBLANCO: 'valor',
  ESNUMERO: 'valor',
  ESTEXTO: 'valor',
  SECUENCIA: 'filas; [columnas]; [inicio]; [paso]',
  CONVERTIR: 'número; "de"; "a"',
  // Number theory
  'ES.PAR': 'número',
  'ES.IMPAR': 'número',
  'ES.PRIMO': 'número',
  'ES.DIVISIBLE': 'número; divisor',
  'ES.PERFECTO': 'número',
  'SON.COPRIMOS': 'a; b',
  RESIDUO: 'dividendo; divisor',
  COCIENTE: 'dividendo; divisor',
  'M.C.D': 'número1; [número2]; …',
  'M.C.M': 'número1; [número2]; …',
  FACTORIZAR: 'número',
  DIVISORES: 'número',
  'NUM.DIVISORES': 'número',
  'SUMA.DIVISORES': 'número',
  'PRIMO.SIGUIENTE': 'número',
  'PRIMO.N': 'n',
  'CONTAR.PRIMOS': 'n',
  'PHI.EULER': 'n',
  'POTENCIA.MOD': 'base; exponente; módulo',
  'SUMA.DIGITOS': 'número',
  FIBONACCI: 'n',
  FACT: 'número',
  COMBINAT: 'n; k',
  PERMUTACIONES: 'n; k',
  // Matrices
  MMULT: 'matriz1; matriz2',
  MINVERSA: 'matriz',
  MDETERM: 'matriz',
  TRANSPONER: 'matriz',
  MPOTENCIA: 'matriz; k',
  'MATRIZ.UNIDAD': 'n',
  ESCALONADA: 'matriz',
  NUCLEO: 'matriz',
  'RANGO.MATRIZ': 'matriz',
  NULIDAD: 'matriz',
  TRAZA: 'matriz',
  'NORMA.MATRIZ': 'matriz',
  AUTOVALORES: 'matriz',
  AUTOVECTORES: 'matriz',
  'POLI.CARACTERISTICO': 'matriz; [como_texto]',
  'POLI.MINIMAL': 'matriz; [como_texto]',
  'FORMA.JORDAN': 'matriz',
  SIGNATURA: 'matriz_simétrica',
  'ES.SIMETRICA': 'matriz',
  'ES.INVERTIBLE': 'matriz',
  'ES.ORTOGONAL': 'matriz',
  'ES.DIAGONALIZABLE': 'matriz',
  'ES.DEF.POSITIVA': 'matriz',
  'GAUSS.PASOS': 'matriz; [hasta_reducida]',
  'GAUSS.PASO': 'matriz; k; [hasta_reducida]',
  'GAUSS.OPERACION': 'matriz; k; [hasta_reducida]',
  LU: 'matriz; ["L" | "U" | "P"]',
  QR: 'matriz; ["Q" | "R"]',
  CHOLESKY: 'matriz_simétrica',
  SVD: 'matriz; ["U" | "S" | "V"]',
  'VALORES.SINGULARES': 'matriz',
  'GRAM.SCHMIDT': 'matriz; [normalizar]',
  'MINIMOS.CUADRADOS': 'A; b',
  'PRODUCTO.ESCALAR': 'u; v',
  'PRODUCTO.VECTORIAL': 'u; v',
  'ANGULO.VECTORES': 'u; v',
  PROYECCION: 'b; sobre',
  'ITERAR.MATRIZ': 'A; x₀; k',
  'ESTADO.ESTACIONARIO': 'matriz_de_Markov',
  'TIPO.CONICA': 'matriz_3×3',
  'CENTRO.CONICA': 'matriz_3×3',
  'CONICA.REDUCIDA': 'matriz_3×3',
  'CLASIFICAR.SISTEMA': 'A; [b]',
  'RESOLVER.SISTEMA': 'A; [b]',
  // Complex numbers
  COMPLEJO: 'real; imaginaria',
  'COMPLEJO.POLAR': 'r; θ; [en_grados]',
  'IM.REAL': 'z',
  IMAGINARIO: 'z',
  'IM.ABS': 'z',
  'IM.ANGULO': 'z',
  'IM.CONJUGADA': 'z',
  'IM.SUM': 'z1; [z2]; …',
  'IM.SUSTR': 'z1; z2',
  'IM.PRODUCT': 'z1; [z2]; …',
  'IM.DIV': 'z1; z2',
  'IM.POT': 'z; n',
  'IM.RAIZ2': 'z',
  'IM.RAICES': 'z; n',
  'IM.POLAR': 'z',
  'IM.EXP': 'z',
  'IM.LN': 'z',
  CCR: 'z',
};

/** Help for functions the panel doesn't list. */
const MORE_HELP: Record<string, string> = {
  COS: 'Coseno (en radianes)', TAN: 'Tangente (en radianes)', SENO: 'Seno (en radianes)', ASENO: 'Arco seno', ACOS: 'Arco coseno', ATAN: 'Arco tangente',
  ATAN2: 'Ángulo del punto (x; y), de −π a π', EXP: 'e elevado a un número', LN: 'Logaritmo natural', LOG: 'Logaritmo (base 10 si no se dice)', LOG10: 'Logaritmo en base 10',
  PI: 'π = 3,14159…', RAIZ: 'Raíz cuadrada', POTENCIA: 'base^exponente', ABS: 'Valor absoluto', ENTERO: 'Redondea hacia abajo al entero',
  'SI.ERROR': 'Un valor, u otro si da error', 'SI.CONJUNTO': 'La primera condición que se cumple elige el valor', Y: 'VERDADERO si todas lo son', O: 'VERDADERO si alguna lo es', NO: 'Invierte VERDADERO y FALSO',
  BUSCARH: 'Busca en la primera fila y devuelve de otra fila', COINCIDIR: 'La posición de un valor en un rango', PRODUCTO: 'Multiplica', MEDIANA: 'El valor del medio', DESVEST: 'Desviación estándar de una muestra',
  SUMAPRODUCTO: 'Suma de los productos elemento a elemento', 'SUMA.CUADRADOS': 'Suma de los cuadrados', CONTARA: 'Cuenta celdas no vacías', AHORA: 'Fecha y hora de ahora', FECHA: 'Una fecha',
  GRADOS: 'Radianes a grados', RADIANES: 'Grados a radianes', TRUNCAR: 'Quita decimales sin redondear', ALEATORIO: 'Un número al azar entre 0 y 1', 'ALEATORIO.ENTRE': 'Un entero al azar',
  TEXTO: 'Un número con formato, como texto', LARGO: 'Cantidad de caracteres', IZQUIERDA: 'Los primeros caracteres', DERECHA: 'Los últimos caracteres', EXTRAE: 'Caracteres del medio',
  MAYUSC: 'En mayúsculas', MINUSC: 'En minúsculas', 'PROMEDIO.SI': 'Promedio de las celdas que cumplen un criterio', 'GAUSS.OPERACION': 'La operación de filas número k, como texto',
  PERMUTACIONES: 'Variaciones de n tomados de a k', IMAGINARIO: 'Parte imaginaria', 'IM.SUSTR': 'Resta de complejos', 'IM.DIV': 'División de complejos', 'IM.RAIZ2': 'Raíz cuadrada principal',
  'IM.LN': 'Logaritmo complejo', 'ES.INVERTIBLE': '¿det ≠ 0?', 'ES.ORTOGONAL': '¿Aᵀ·A = I?', 'ES.DIAGONALIZABLE': '¿Tiene una base de autovectores?', 'ES.DEF.POSITIVA': '¿Simétrica con autovalores positivos?',
};

/** Same name in Spanish and English: offered as they are. */
const SHARED_NAMES = ['COS', 'TAN', 'ACOS', 'ATAN', 'ATAN2', 'EXP', 'LN', 'LOG', 'LOG10', 'PI', 'ABS', 'MAX', 'MIN', 'FACT', 'FIBONACCI', 'CHOLESKY', 'SVD', 'CCR'];

export interface FunctionInfo {
  name: string;
  /** The arguments, e.g. "número1; [número2]; …"; undefined when not known. */
  args?: string;
  help?: string;
}

/** Upper case without accents: what a typed prefix is compared with (nucl finds NÚCLEO and NUCLEO). */
export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** Every function name people can type, once each (NUCLEO and NÚCLEO are the same one), the panel's first. */
export const ALL_FUNCTIONS: FunctionInfo[] = (() => {
  const help = new Map<string, string>();
  for (const g of FUNCTION_GROUPS) for (const it of g.items) if (/^[A-ZÁÉÍÓÚÑ0-9.]+$/.test(it.name)) help.set(it.name, it.help);
  const names = [...help.keys(), ...SHARED_NAMES, ...Object.keys(SPANISH_FUNCTIONS)];
  const seen = new Set<string>();
  const out: FunctionInfo[] = [];
  for (const name of names) {
    const key = plain(name);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, args: SIGNATURES[name], help: help.get(name) ?? MORE_HELP[name] });
  }
  return out;
})();

const BY_NAME = new Map(ALL_FUNCTIONS.map((f) => [plain(f.name), f]));
// The English names lead to their Spanish entry (SUM → SUMA), so a formula typed in English gets its help too.
for (const [es, en] of Object.entries(SPANISH_FUNCTIONS)) if (!BY_NAME.has(en)) { const f = BY_NAME.get(plain(es)); if (f) BY_NAME.set(en, f); }

/** A function by any of its names (SUMA, SUM, núcleo…). */
export const functionInfo = (name: string): FunctionInfo | undefined => BY_NAME.get(plain(name));
