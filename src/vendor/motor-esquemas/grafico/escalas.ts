// Escalas y marcas de los ejes. Las marcas caen en números redondos (1, 2 o 5 por una potencia de 10),
// la regla de siempre para que los ejes se lean de un vistazo.

export interface Escala {
  /** de valor a píxel */
  a(v: number): number;
  /** de píxel a valor */
  de(p: number): number;
  log: boolean;
  dominio: [number, number];
}

export function escala(dominio: [number, number], rango: [number, number], log = false): Escala {
  const t = log ? Math.log10 : (v: number) => v;
  const ti = log ? (v: number) => 10 ** v : (v: number) => v;
  const [d0, d1] = [t(dominio[0]), t(dominio[1])];
  const k = d1 === d0 ? 0 : (rango[1] - rango[0]) / (d1 - d0);
  return {
    a: (v) => rango[0] + (t(v) - d0) * k,
    de: (p) => ti(d0 + (k ? (p - rango[0]) / k : 0)),
    log,
    dominio,
  };
}

/** Paso redondo (1, 2 o 5 × 10ᵏ) para que entren unas `cantidad` marcas entre `min` y `max`. */
export function pasoRedondo(min: number, max: number, cantidad: number): number {
  const bruto = Math.abs(max - min) / Math.max(1, cantidad);
  if (!(bruto > 0) || !Number.isFinite(bruto)) return 1;
  const p = 10 ** Math.floor(Math.log10(bruto));
  const r = bruto / p;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p;
}

/** Marcas redondas dentro de [min, max]. */
export function marcas(min: number, max: number, cantidad: number): number[] {
  const paso = pasoRedondo(min, max, cantidad);
  const out: number[] = [];
  const ini = Math.ceil(min / paso - 1e-9) * paso;
  for (let v = ini; v <= max + paso * 1e-9 && out.length < 100; v += paso) out.push(Math.abs(v) < paso * 1e-9 ? 0 : Number(v.toPrecision(12)));
  return out;
}

/** Marcas de un eje logarítmico: las potencias de 10 (y 2 y 5 si hay pocas décadas). */
export function marcasLog(min: number, max: number): number[] {
  const out: number[] = [];
  const decadas = Math.log10(max) - Math.log10(min);
  const mult = decadas <= 1.5 ? [1, 2, 5] : [1];
  for (let k = Math.floor(Math.log10(min)); k <= Math.ceil(Math.log10(max)); k++) {
    for (const m of mult) {
      const v = m * 10 ** k;
      if (v >= min * (1 - 1e-9) && v <= max * (1 + 1e-9)) out.push(Number(v.toPrecision(12)));
    }
  }
  return out;
}

/** Amplía un dominio a números redondos (el eje empieza y termina en una marca). */
export function redondear(min: number, max: number, cantidad: number): [number, number] {
  if (min === max) {
    const d = Math.abs(min) * 0.1 || 1;
    return [min - d, max + d];
  }
  const paso = pasoRedondo(min, max, cantidad);
  return [Math.floor(min / paso + 1e-9) * paso, Math.ceil(max / paso - 1e-9) * paso];
}

/**
 * La misma escala en los dos ejes (un círculo se ve como un círculo): agranda, alrededor de su centro, el
 * dominio que sobra en un dibujo de `ancho` × `alto`.
 */
export function parejar(h: [number, number], v: [number, number], ancho: number, alto: number): [[number, number], [number, number]] {
  const u = Math.min(ancho / (h[1] - h[0]), alto / (v[1] - v[0]));
  const agrandar = (d: [number, number], largo: number): [number, number] => {
    const [medio, mitad] = [(d[0] + d[1]) / 2, largo / u / 2];
    return [medio - mitad, medio + mitad];
  };
  return [agrandar(h, ancho), agrandar(v, alto)];
}

/** Decimales que hacen falta para escribir las marcas de un paso dado. */
export const decimalesDe = (paso: number) => Math.max(0, Math.min(8, -Math.floor(Math.log10(Math.abs(paso)) + 1e-9)));
