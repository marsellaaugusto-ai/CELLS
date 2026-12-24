// Letras matemáticas de Unicode (bloque «Mathematical Alphanumeric Symbols», U+1D400–U+1D7FF).
// Las fuentes matemáticas no traen una variante itálica aparte: la x itálica es otro carácter (𝑥).
// Por eso el motor convierte cada letra al carácter del alfabeto que corresponde.

export type Alfabeto =
  | 'rm' // recta
  | 'it' // itálica
  | 'bf' // negrita recta
  | 'bfit' // negrita itálica
  | 'cal' // caligráfica (script)
  | 'bfcal'
  | 'frak' // fraktur (gótica)
  | 'bffrak'
  | 'bb' // de pizarra (double-struck)
  | 'sf' // sin serifa
  | 'sfbf'
  | 'sfit'
  | 'sfbfit'
  | 'tt'; // monoespaciada

// comienzo de las mayúsculas latinas de cada alfabeto; las minúsculas siguen 26 lugares después
const LATINO: Partial<Record<Alfabeto, number>> = {
  bf: 0x1d400, it: 0x1d434, bfit: 0x1d468, cal: 0x1d49c, bfcal: 0x1d4d0, frak: 0x1d504,
  bb: 0x1d538, bffrak: 0x1d56c, sf: 0x1d5a0, sfbf: 0x1d5d4, sfit: 0x1d608, sfbfit: 0x1d63c, tt: 0x1d670,
};

// huecos del bloque: esas letras ya existían en «Letterlike Symbols» y no se repitieron
const HUECOS: Partial<Record<Alfabeto, Record<string, number>>> = {
  it: { h: 0x210e },
  cal: { B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211b, e: 0x212f, g: 0x210a, o: 0x2134 },
  frak: { C: 0x212d, H: 0x210c, I: 0x2111, R: 0x211c, Z: 0x2128 },
  bb: { C: 0x2102, H: 0x210d, N: 0x2115, P: 0x2119, Q: 0x211a, R: 0x211d, Z: 0x2124 },
};

// griego: 25 mayúsculas, ∇, 25 minúsculas y siete variantes, en ese orden
const GRIEGO: Partial<Record<Alfabeto, number>> = {
  bf: 0x1d6a8, it: 0x1d6e2, bfit: 0x1d71c, sfbf: 0x1d756, sfbfit: 0x1d790,
};
const VARIANTES_GRIEGAS = ['∂', 'ϵ', 'ϑ', 'ϰ', 'ϕ', 'ϱ', 'ϖ'];

const DIGITOS: Partial<Record<Alfabeto, number>> = {
  bf: 0x1d7ce, bb: 0x1d7d8, sf: 0x1d7e2, sfbf: 0x1d7ec, tt: 0x1d7f6,
};

function letra(ch: string, alf: Alfabeto): string {
  if (alf === 'rm') return ch;
  const cp = ch.codePointAt(0)!;
  const hueco = HUECOS[alf]?.[ch];
  if (hueco) return String.fromCodePoint(hueco);
  const lat = LATINO[alf];
  if (lat !== undefined) {
    if (cp >= 65 && cp <= 90) return String.fromCodePoint(lat + cp - 65);
    if (cp >= 97 && cp <= 122) return String.fromCodePoint(lat + 26 + cp - 97);
  }
  const dig = DIGITOS[alf];
  if (dig !== undefined && cp >= 48 && cp <= 57) return String.fromCodePoint(dig + cp - 48);
  const gr = GRIEGO[alf];
  if (gr !== undefined) {
    if (cp === 0x3f4) return String.fromCodePoint(gr + 17); // ϴ ocupa el lugar vacío entre Ρ y Σ
    if (cp >= 0x391 && cp <= 0x3a9 && cp !== 0x3a2) return String.fromCodePoint(gr + cp - 0x391);
    if (ch === '∇') return String.fromCodePoint(gr + 25);
    if (cp >= 0x3b1 && cp <= 0x3c9) return String.fromCodePoint(gr + 26 + cp - 0x3b1);
    const v = VARIANTES_GRIEGAS.indexOf(ch);
    if (v >= 0) return String.fromCodePoint(gr + 51 + v);
  }
  // un alfabeto que no tiene esa letra (por ejemplo griego caligráfico) la deja como está
  return ch;
}

/** Convierte un texto al alfabeto matemático pedido, letra por letra. */
export function enAlfabeto(texto: string, alf: Alfabeto): string {
  let out = '';
  for (const ch of texto) out += letra(ch, alf);
  return out;
}

export const esGriegaMayuscula = (ch: string): boolean => {
  const cp = ch.codePointAt(0)!;
  return cp >= 0x391 && cp <= 0x3a9;
};
