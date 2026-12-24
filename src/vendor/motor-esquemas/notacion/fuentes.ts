// Fuentes matemáticas elegibles. Todas traen el bloque de letras matemáticas de Unicode
// (itálicas, negritas, caligráficas, góticas, de pizarra) y una tabla MATH de OpenType.
// Se cargan sin «unicode-range», para que no se corten esos caracteres.

import plex from '@fontsource/ibm-plex-math/files/ibm-plex-math-math-400-normal.woff2?url';
import stix from '@fontsource/stix-two-math/files/stix-two-math-latin-400-normal.woff2?url';
import libertinus from '@fontsource/libertinus-math/files/libertinus-math-latin-400-normal.woff2?url';
import noto from '@fontsource/noto-sans-math/files/noto-sans-math-latin-400-normal.woff2?url';

export interface FuenteMat {
  id: string;
  nombre: string;
  familia: string;
  url: string;
  nota: string;
}

export const FUENTES: FuenteMat[] = [
  { id: 'stix', nombre: 'STIX Two Math', familia: 'STIX Two Math', url: stix, nota: 'La de las referencias de diseño. Serif clásica, muy completa.' },
  { id: 'plex', nombre: 'IBM Plex Math', familia: 'IBM Plex Math', url: plex, nota: 'Acompaña a IBM Plex Sans; trazo más técnico y abierto.' },
  { id: 'libertinus', nombre: 'Libertinus Math', familia: 'Libertinus Math', url: libertinus, nota: 'Serif de libro, algo más angosta.' },
  { id: 'noto', nombre: 'Noto Sans Math', familia: 'Noto Sans Math', url: noto, nota: 'Sin serifa; buena en pantallas chicas.' },
];

const cargadas = new Map<string, Promise<void>>();

/**
 * «Letras Mate»: solo las letras matemáticas de Unicode (𝑥, 𝛼…), sacadas de STIX Two Math. Va segunda en
 * las letras de texto y de valores: una variable dentro de un título se ve como en las fórmulas, y si
 * falta la letra de texto, el resto no cae en la matemática (solo cubre ese bloque).
 */
let letrasMate: Promise<void> | null = null;
function cargarLetrasMate(): Promise<void> {
  if (!letrasMate) {
    const cara = new FontFace('Letras Mate', `url(${stix}) format('woff2')`, { unicodeRange: 'U+1D400-1D7FF, U+210E' });
    letrasMate = cara.load().then((c) => {
      document.fonts.add(c);
    }, () => undefined);
  }
  return letrasMate;
}

/** Carga una fuente (una sola vez) y la deja disponible para `--fuente-mat`. */
export function cargarFuente(f: FuenteMat): Promise<void> {
  void cargarLetrasMate();
  let p = cargadas.get(f.id);
  if (!p) {
    const cara = new FontFace(f.familia, `url(${f.url}) format('woff2')`);
    p = cara.load().then((c) => {
      document.fonts.add(c);
    });
    cargadas.set(f.id, p);
  }
  return p;
}

export const cargarTodas = () => Promise.all(FUENTES.map(cargarFuente));
