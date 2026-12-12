// Where each value comes from: public APIs that let a browser read them (checked on 11/12/2026,
// all answer with Access-Control-Allow-Origin: *):
//   • DolarApi (dolarapi.com): today's dollars and other currencies;
//   • ArgentinaDatos (api.argentinadatos.com): dollars on past dates, inflation, country risk.
// One request per source serves every cell that asks for it, and answers are kept a few minutes.

import { isLive, quoteKey, type QuoteRequest, type QuoteValue } from './catalog';

export const SOURCES = {
  dolarapi: { name: 'DolarApi', url: 'https://dolarapi.com' },
  argentinadatos: { name: 'ArgentinaDatos', url: 'https://argentinadatos.com' },
} as const;

type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const KEEP_MS = 5 * 60 * 1000;
const answers = new Map<string, { at: number; data: Promise<unknown> }>();

/** GETs a JSON once for every cell that needs it (and again only after a few minutes). */
function getJson(url: string, f: Fetch, now: number): Promise<unknown> {
  const hit = answers.get(url);
  if (hit && now - hit.at < KEEP_MS) return hit.data;
  const data = f(url).then((r) => {
    if (!r.ok) throw new Error(`La fuente respondió ${r.status}`);
    return r.json();
  });
  answers.set(url, { at: now, data });
  data.catch(() => answers.delete(url));
  return data;
}

/** Forget the kept answers (Actualizar ahora, tests). */
export const forgetAnswers = () => answers.clear();

interface Rate { compra: number; venta: number }
const pick = (r: Rate, side: QuoteRequest['side']) => (side === 'compra' ? r.compra : side === 'venta' ? r.venta : (r.compra + r.venta) / 2);

/** The last entry of a dated series on or before `date` (the market doesn't open every day). */
function onOrBefore<T extends { fecha: string }>(rows: T[], date: string): T | undefined {
  let best: T | undefined;
  for (const row of rows) if (row.fecha <= date && (!best || row.fecha > best.fecha)) best = row;
  return best;
}

/** The entry of a monthly series (dated at the month's end) for the month of `date`. */
function ofMonth<T extends { fecha: string }>(rows: T[], date: string): T | undefined {
  return rows.find((row) => row.fecha.slice(0, 7) === date.slice(0, 7));
}

const AD = 'https://api.argentinadatos.com/v1';

async function one(r: QuoteRequest, f: Fetch, now: number): Promise<Omit<QuoteValue, 'fetched'>> {
  if (r.kind === 'dolar' && isLive(r)) {
    const rows = (await getJson('https://dolarapi.com/v1/dolares', f, now)) as (Rate & { casa: string; fechaActualizacion: string })[];
    const row = rows.find((x) => x.casa === r.casa);
    if (!row) throw new Error('La fuente no publica ese dólar');
    return { value: pick(row, r.side), at: row.fechaActualizacion, source: SOURCES.dolarapi.name };
  }
  if (r.kind === 'dolar') {
    const rows = (await getJson(`${AD}/cotizaciones/dolares/${r.casa}`, f, now)) as (Rate & { fecha: string })[];
    const row = onOrBefore(rows, r.date!);
    if (!row) throw new Error('No hay datos de esa fecha');
    return { value: pick(row, r.side), at: row.fecha, source: SOURCES.argentinadatos.name };
  }
  if (r.kind === 'moneda') {
    const rows = (await getJson('https://dolarapi.com/v1/cotizaciones', f, now)) as (Rate & { moneda: string; fechaActualizacion: string })[];
    const row = rows.find((x) => x.moneda === r.casa);
    if (!row) throw new Error('La fuente no publica esa moneda');
    return { value: pick(row, r.side), at: row.fechaActualizacion, source: SOURCES.dolarapi.name };
  }
  if (r.kind === 'inflacion') {
    const rows = (await getJson(`${AD}/finanzas/indices/${r.casa === 'interanual' ? 'inflacionInteranual' : 'inflacion'}`, f, now)) as { fecha: string; valor: number }[];
    const row = r.date ? ofMonth(rows, r.date) : rows.reduce<(typeof rows)[number] | undefined>((a, b) => (!a || b.fecha > a.fecha ? b : a), undefined);
    if (!row) throw new Error('Todavía no hay dato de ese mes');
    // Published in percent (2,2); kept as a fraction (0,022) so =A1*(1+B1) works.
    return { value: row.valor / 100, at: row.fecha, source: SOURCES.argentinadatos.name };
  }
  const rows = r.date
    ? ((await getJson(`${AD}/finanzas/indices/riesgo-pais`, f, now)) as { fecha: string; valor: number }[])
    : [(await getJson(`${AD}/finanzas/indices/riesgo-pais/ultimo`, f, now)) as { fecha: string; valor: number }];
  const row = r.date ? onOrBefore(rows, r.date) : rows[0];
  if (!row) throw new Error('No hay datos de esa fecha');
  return { value: row.valor, at: row.fecha, source: SOURCES.argentinadatos.name };
}

/** Brings every request; one that fails comes back with its error (and no value). */
export async function fetchQuotes(reqs: QuoteRequest[], f: Fetch = (u) => fetch(u), now = Date.now()): Promise<Record<string, QuoteValue>> {
  const fetched = new Date(now).toISOString();
  const out: Record<string, QuoteValue> = {};
  await Promise.all(
    reqs.map(async (r) => {
      try {
        out[quoteKey(r)] = { ...(await one(r, f, now)), fetched };
      } catch (e) {
        out[quoteKey(r)] = { value: null, fetched, source: r.kind === 'moneda' || (r.kind === 'dolar' && isLive(r)) ? SOURCES.dolarapi.name : SOURCES.argentinadatos.name, error: e instanceof Error ? e.message : 'No se pudo traer' };
      }
    }),
  );
  return out;
}

/** The monthly inflation series (INDEC, via ArgentinaDatos), as fractions, oldest first; for Datos → Moneda constante. */
export async function fetchInflationSeries(f: Fetch = (u) => fetch(u), now = Date.now()): Promise<{ months: { fecha: string; valor: number }[]; source: string }> {
  const rows = (await getJson(`${AD}/finanzas/indices/inflacion`, f, now)) as { fecha: string; valor: number }[];
  if (!Array.isArray(rows) || !rows.length) throw new Error('La fuente no devolvió datos');
  const months = rows.filter((r) => typeof r.valor === 'number' && /^\d{4}-\d{2}/.test(r.fecha)).map((r) => ({ fecha: r.fecha, valor: r.valor / 100 })).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  return { months, source: `INDEC vía ${SOURCES.argentinadatos.name}` };
}
