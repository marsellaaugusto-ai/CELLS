// Lets people write formulas the way Spanish Excel / Google Sheets does:
// Spanish function names (SUMA, PROMEDIO, SI…) and ';' as argument separator.
// The engine itself only understands the English names and ','.

export const SPANISH_FUNCTIONS: Record<string, string> = {
  SUMA: 'SUM',
  PROMEDIO: 'AVERAGE',
  CONTAR: 'COUNT',
  'CONTAR.SI': 'COUNTIF',
  'SUMAR.SI': 'SUMIF',
  'PROMEDIO.SI': 'AVERAGEIF',
  SI: 'IF',
  'SI.ERROR': 'IFERROR',
  'SI.CONJUNTO': 'IFS',
  Y: 'AND',
  O: 'OR',
  NO: 'NOT',
  BUSCARV: 'VLOOKUP',
  BUSCARH: 'HLOOKUP',
  INDICE: 'INDEX',
  REDONDEAR: 'ROUND',
  'REDONDEAR.MAS': 'ROUNDUP',
  'REDONDEAR.MENOS': 'ROUNDDOWN',
  ENTERO: 'INT',
  RESIDUO: 'MOD',
  POTENCIA: 'POWER',
  RAIZ: 'SQRT',
  CONCATENAR: 'CONCATENATE',
  IZQUIERDA: 'LEFT',
  DERECHA: 'RIGHT',
  EXTRAE: 'MID',
  LARGO: 'LEN',
  MAYUSC: 'UPPER',
  MINUSC: 'LOWER',
  ESPACIOS: 'TRIM',
  TEXTO: 'TEXT',
  HOY: 'TODAY',
  AHORA: 'NOW',
  FECHA: 'DATE',
  'AÑO': 'YEAR',
  MES: 'MONTH',
  DIA: 'DAY',
  ALEATORIO: 'RAND',
  'ALEATORIO.ENTRE': 'RANDBETWEEN',
  ESBLANCO: 'ISBLANK',
  ESNUMERO: 'ISNUMBER',
  ESTEXTO: 'ISTEXT',
  PRODUCTO: 'PRODUCT',
  ABS: 'ABS',
  MAX: 'MAX',
  MIN: 'MIN',
  SUMAPRODUCTO: 'SUMPRODUCT',
  'SUMA.CUADRADOS': 'SUMSQ',
  CONTARA: 'COUNTA',
  COINCIDIR: 'MATCH',
  ELEGIR: 'CHOOSE',
  MEDIANA: 'MEDIAN',
  DESVEST: 'STDEV',
  // Math.
  SENO: 'SIN',
  ASENO: 'ASIN',
  SENOH: 'SINH',
  GRADOS: 'DEGREES',
  RADIANES: 'RADIANS',
  TRUNCAR: 'TRUNC',
  SIGNO: 'SIGN',
  'NUMERO.ROMANO': 'ROMAN',
  // Arithmetic and number theory (see numberTheory.ts).
  'ES.PAR': 'ISEVEN',
  'ES.IMPAR': 'ISODD',
  'ES.PRIMO': 'ISPRIME',
  'ES.DIVISIBLE': 'ISDIVISIBLE',
  'ES.PERFECTO': 'ISPERFECT',
  'SON.COPRIMOS': 'COPRIME',
  DIVISORES: 'DIVISORS',
  'NUM.DIVISORES': 'DIVCOUNT',
  'SUMA.DIVISORES': 'DIVSUM',
  FACTORIZAR: 'FACTORIZE',
  'PRIMO.SIGUIENTE': 'NEXTPRIME',
  'PRIMO.N': 'NTHPRIME',
  'CONTAR.PRIMOS': 'PRIMECOUNT',
  'PHI.EULER': 'TOTIENT',
  'POTENCIA.MOD': 'MODPOW',
  'SUMA.DIGITOS': 'DIGITSUM',
  'M.C.D': 'GCD',
  'M.C.M': 'LCM',
  COCIENTE: 'QUOTIENT',
  COMBINAT: 'COMBIN',
  PERMUTACIONES: 'PERMUT',
  // Matrices.
  MINVERSA: 'MINVERSE',
  MMULT: 'MMULT',
  MDETERM: 'MDETERM',
  TRANSPONER: 'TRANSPOSE',
  // Matrix properties (matrixFunctions.ts). Accented spellings work too.
  'RANGO.MATRIZ': 'MRANK',
  NULIDAD: 'MNULLITY',
  TRAZA: 'MTRACE',
  'NORMA.MATRIZ': 'MNORM',
  MPOTENCIA: 'MPOWER',
  'MATRIZ.UNIDAD': 'MUNIT',
  MUNITARIA: 'MUNIT',
  ESCALONADA: 'RREF',
  NUCLEO: 'NULLSPACE',
  'NÚCLEO': 'NULLSPACE',
  AUTOVALORES: 'EIGENVALUES',
  AUTOVECTORES: 'EIGENVECTORS',
  'POLI.CARACTERISTICO': 'CHARPOLY',
  'POLI.CARACTERÍSTICO': 'CHARPOLY',
  'POLI.MINIMAL': 'MINPOLY',
  'POLI.MÍNIMO': 'MINPOLY',
  'FORMA.JORDAN': 'JORDAN',
  SIGNATURA: 'SIGNATURE',
  'ES.SIMETRICA': 'ISSYMMETRIC',
  'ES.SIMÉTRICA': 'ISSYMMETRIC',
  'ES.INVERTIBLE': 'ISINVERTIBLE',
  'ES.ORTOGONAL': 'ISORTHOGONAL',
  'ES.DIAGONALIZABLE': 'ISDIAGONALIZABLE',
  'ES.DEF.POSITIVA': 'ISPOSDEF',
  // Conics by their matrix, and linear systems (Rouché–Frobenius).
  'TIPO.CONICA': 'CONICTYPE',
  'TIPO.CÓNICA': 'CONICTYPE',
  'CENTRO.CONICA': 'CONICCENTER',
  'CENTRO.CÓNICA': 'CONICCENTER',
  'CONICA.REDUCIDA': 'CONICREDUCED',
  'CÓNICA.REDUCIDA': 'CONICREDUCED',
  'CLASIFICAR.SISTEMA': 'SYSTEMTYPE',
  'RESOLVER.SISTEMA': 'SOLVE',
  // Complex numbers (complexFunctions.ts): Excel's Spanish names, plus CCR and the polar ones.
  COMPLEJO: 'COMPLEX',
  'IM.REAL': 'IMREAL',
  IMAGINARIO: 'IMAGINARY',
  'IM.ABS': 'IMABS',
  'IM.ANGULO': 'IMARGUMENT',
  'IM.ÁNGULO': 'IMARGUMENT',
  'IM.CONJUGADA': 'IMCONJUGATE',
  'IM.SUM': 'IMSUM',
  'IM.SUMA': 'IMSUM',
  'IM.SUSTR': 'IMSUB',
  'IM.PRODUCT': 'IMPRODUCT',
  'IM.PRODUCTO': 'IMPRODUCT',
  'IM.DIV': 'IMDIV',
  'IM.POT': 'IMPOWER',
  'IM.RAIZ2': 'IMSQRT',
  'IM.RAÍZ2': 'IMSQRT',
  'IM.EXP': 'IMEXP',
  'IM.LN': 'IMLN',
  'IM.LOG10': 'IMLOG10',
  'IM.LOG2': 'IMLOG2',
  'IM.SENO': 'IMSIN',
  'IM.COS': 'IMCOS',
  'IM.TAN': 'IMTAN',
  'IM.SENOH': 'IMSINH',
  'IM.COSH': 'IMCOSH',
  CCR: 'CCR',
  'IM.RAICES': 'IMROOTS',
  'IM.RAÍCES': 'IMROOTS',
  'IM.POLAR': 'IMPOLAR',
  'COMPLEJO.POLAR': 'IMFROMPOLAR',
};

/** VERDADERO and FALSO as values (=SI(A1;VERDADERO;FALSO)), not only as functions. */
const SPANISH_CONSTANTS: Record<string, string> = { VERDADERO: 'TRUE', FALSO: 'FALSE' };

const IDENT_START = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ_]/;
const IDENT_PART = /[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ_.]/;

export function translateFormula(src: string): string {
  let out = '';
  let i = 0;
  let braces = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      // Copy string literals / quoted sheet names verbatim ("" and '' are escapes).
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === ch) {
          if (src[j + 1] === ch) j += 2;
          else break;
        } else j++;
      }
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (ch === '{') braces++;
    if (ch === '}') braces--;
    if (ch === ';' && braces === 0) {
      out += ',';
      i++;
      continue;
    }
    if (IDENT_START.test(ch)) {
      let j = i + 1;
      while (j < src.length && IDENT_PART.test(src[j])) j++;
      const word = src.slice(i, j);
      let k = j;
      while (src[k] === ' ') k++;
      const english = src[k] === '(' ? SPANISH_FUNCTIONS[word.toUpperCase()] : SPANISH_CONSTANTS[word.toUpperCase()];
      out += english ?? word;
      i = j;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}
