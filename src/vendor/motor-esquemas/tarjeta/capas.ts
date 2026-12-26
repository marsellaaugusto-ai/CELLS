// Disposición por capas: cada nodo va a la capa de su profundidad (la cadena más larga desde un dato),
// y dentro de cada capa se ordena por la mediana de las posiciones de sus antecesores.

export interface Arista {
  de: string;
  a: string;
  /** a qué altura de la tarjeta llega (0 la primera entrada, cerca de 1 la última): desempata el orden */
  puerto?: number;
}

/**
 * Corta los ciclos (dos fórmulas que se leen entre sí, como en el cálculo iterativo de una hoja):
 * recorre en el orden dado y aparta cada arista que vuelve a un nodo de la cadena que se está
 * recorriendo. Lo que queda no tiene ciclos; lo apartado se dibuja como un cable de vuelta.
 */
export function cortarCiclos(ids: string[], aristas: Arista[]): { aristas: Arista[]; vuelta: Arista[] } {
  const salientes = new Map<string, Arista[]>();
  for (const e of aristas) salientes.set(e.de, [...(salientes.get(e.de) ?? []), e]);
  const estado = new Map<string, 'recorriendo' | 'listo'>();
  const vuelta = new Set<Arista>();
  const recorrer = (id: string) => {
    estado.set(id, 'recorriendo');
    for (const e of salientes.get(id) ?? []) {
      const s = estado.get(e.a);
      if (s === 'recorriendo') vuelta.add(e);
      else if (!s) recorrer(e.a);
    }
    estado.set(id, 'listo');
  };
  for (const id of [...ids, ...aristas.map((e) => e.de)]) if (!estado.has(id)) recorrer(id);
  return { aristas: aristas.filter((e) => !vuelta.has(e)), vuelta: [...vuelta] };
}

export function asignarCapas(ids: string[], aristas: Arista[]): Map<string, number> {
  const capa = new Map<string, number>();
  const entrantes = new Map<string, string[]>(ids.map((i) => [i, []]));
  for (const e of aristas) entrantes.get(e.a)?.push(e.de);
  const visitando = new Set<string>();
  const prof = (id: string): number => {
    if (capa.has(id)) return capa.get(id)!;
    if (visitando.has(id)) throw new Error(`Hay un ciclo en el esquema que pasa por «${id}».`);
    visitando.add(id);
    const ant = entrantes.get(id) ?? [];
    const p = ant.length ? 1 + Math.max(...ant.map(prof)) : 0;
    visitando.delete(id);
    capa.set(id, p);
    return p;
  };
  ids.forEach(prof);
  return capa;
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Devuelve las capas ya ordenadas. Los datos de la capa 0 se ordenan por la mediana de sus sucesores. */
export function ordenarCapas(ids: string[], aristas: Arista[]): string[][] {
  const capa = asignarCapas(ids, aristas);
  const n = Math.max(0, ...capa.values()) + 1;
  const capas: string[][] = Array.from({ length: n }, () => []);
  ids.forEach((i) => capas[capa.get(i)!].push(i));
  const pos = new Map<string, number>();
  const fijar = (k: number) => capas[k].forEach((id, i) => pos.set(id, i));
  // primero de arriba hacia abajo (tarjetas según sus entradas)
  fijar(0);
  for (let k = 1; k < n; k++) {
    const m = new Map(capas[k].map((id) => [id, mediana(aristas.filter((e) => e.a === id && pos.has(e.de)).map((e) => pos.get(e.de)!).concat([]))]));
    capas[k].sort((a, b) => (m.get(a) ?? 0) - (m.get(b) ?? 0));
    fijar(k);
  }
  // después los datos, según las tarjetas que alimentan
  if (n > 1) {
    const m = new Map(capas[0].map((id) => {
      // la entrada exacta a la que llega cuenta: dos datos que van a la misma tarjeta salen en el mismo
      // orden que sus entradas, así sus cables no se cruzan
      const suc = aristas.filter((e) => e.de === id).map((e) => capa.get(e.a)! * 1000 + pos.get(e.a)! + (e.puerto ?? 0) * 0.9);
      return [id, suc.length ? mediana(suc) : Infinity];
    }));
    capas[0].sort((a, b) => m.get(a)! - m.get(b)!);
  }
  return capas;
}

/** Prefijo de los nodos de paso: puntos invisibles por donde un cable cruza una capa intermedia. */
export const PASO = '⋯';

export interface Disposicion {
  capas: string[][];
  /** para cada arista «de→a», los pasos por los que cruza (vacío si une capas vecinas) */
  pasos: Map<string, string[]>;
  /** cruces que quedan entre la capa k y la k+1 (después de ordenar): con muchos, el hueco se ensancha */
  cruces: number[];
  /** las aristas que cerraban un ciclo: se apartan del acomodo y se dibujan como cables de vuelta */
  vuelta: Arista[];
}

/**
 * Cruces entre dos capas vecinas: dos tramos de orígenes distintos se cruzan si salen en un orden y
 * llegan en el otro. Los de un mismo origen se abren en abanico y no cuentan.
 */
export function contarCruces(capas: string[][], tramos: Arista[]): number[] {
  const pos = new Map<string, [number, number]>();
  capas.forEach((c, k) => c.forEach((id, i) => pos.set(id, [k, i])));
  return capas.slice(0, -1).map((_, k) => {
    const ts = tramos
      .filter((t) => pos.get(t.de)?.[0] === k && pos.get(t.a)?.[0] === k + 1)
      .map((t) => ({ de: t.de, s: pos.get(t.de)![1], l: pos.get(t.a)![1] + (t.puerto ?? 0) * 0.9 }));
    let n = 0;
    for (let i = 0; i < ts.length; i++)
      for (let j = i + 1; j < ts.length; j++) if (ts[i].de !== ts[j].de && (ts[i].s - ts[j].s) * (ts[i].l - ts[j].l) < 0) n++;
    return n;
  });
}

/**
 * Como `ordenarCapas`, pero una arista que salta capas se parte en tramos con nodos de paso,
 * que ocupan un lugar en cada capa intermedia. Así el cable pasa entre las tarjetas y no por encima.
 */
export function disponer(ids: string[], todas: Arista[]): Disposicion {
  const { aristas, vuelta } = cortarCiclos(ids, todas);
  const capa = asignarCapas(ids, aristas);
  const todos = [...ids];
  const tramos: Arista[] = [];
  const pasos = new Map<string, string[]>();
  for (const e of aristas) {
    const salto = capa.get(e.a)! - capa.get(e.de)!;
    const cadena: string[] = [];
    for (let k = 1; k < salto; k++) cadena.push(`${PASO}${e.de}→${e.a}#${k}`);
    pasos.set(`${e.de}→${e.a}`, cadena);
    todos.push(...cadena);
    const nodos = [e.de, ...cadena, e.a];
    for (let k = 0; k + 1 < nodos.length; k++) tramos.push({ de: nodos[k], a: nodos[k + 1], puerto: e.puerto });
  }
  const capas = ordenarCapas(todos, tramos);
  return { capas, pasos, cruces: contarCruces(capas, tramos), vuelta };
}
