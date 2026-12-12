import { useState } from 'react';
import { quoteLabel, requestOf, type QuoteValue } from '../quotes/catalog';
import { DEFAULT_EVERY_MIN } from '../quotes/plan';
import { when } from '../quotes/describe';
import { SOURCES } from '../quotes/providers';
import type { QuotesState } from '../quotes/useQuotes';
import type { Workbook } from '../model/types';
import type { Edit } from '../state/workbook';
import { Card } from './ui';

// Datos → Fuentes: the values COTIZACION brought from outside, where each came from and when,
// bringing them again, freezing one (a closed report keeps its dollar), and how often.

interface Props {
  wb: Workbook;
  asked: Map<string, Set<string>> | undefined;
  quotes: QuotesState;
  activeKey: string;
  edit(e: Edit): void;
  /** Writes into the active cell. */
  put(raw: string): void;
  goTo(sheetId: string, key: string): void;
}

const PRESETS = [
  { label: 'Dólar oficial', f: '=COTIZACION("dolar"; "oficial")' },
  { label: 'Dólar blue', f: '=COTIZACION("dolar"; "blue")' },
  { label: 'Dólar MEP', f: '=COTIZACION("dolar"; "mep")' },
  { label: 'Dólar CCL', f: '=COTIZACION("dolar"; "ccl")' },
  { label: 'Dólar mayorista', f: '=COTIZACION("dolar"; "mayorista")' },
  { label: 'Dólar cripto', f: '=COTIZACION("dolar"; "cripto")' },
  { label: 'Dólar tarjeta', f: '=COTIZACION("dolar"; "tarjeta")' },
  { label: 'Euro oficial', f: '=COTIZACION("euro")' },
  { label: 'Real oficial', f: '=COTIZACION("real")' },
  { label: 'Inflación mensual', f: '=COTIZACION("inflacion")' },
  { label: 'Inflación interanual', f: '=COTIZACION("inflacion"; "interanual")' },
  { label: 'Riesgo país', f: '=COTIZACION("riesgo pais")' },
];

const EVERY = [
  { v: 5, label: 'Cada 5 minutos' },
  { v: 15, label: 'Cada 15 minutos' },
  { v: 30, label: 'Cada 30 minutos' },
  { v: 60, label: 'Cada hora' },
  { v: 0, label: 'Solo a mano' },
];

export function shown(key: string, v: QuoteValue): string {
  if (v.value === null) return '—';
  return requestOf(key).kind === 'inflacion'
    ? `${(v.value * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 })} %`
    : v.value.toLocaleString('es-AR', { maximumFractionDigits: 4 });
}

export function SourcesCard({ wb, asked, quotes, activeKey, edit, put, goTo }: Props) {
  const [preset, setPreset] = useState(0);
  const kept = wb.quotes ?? {};
  const keys = [...new Set([...(asked?.keys() ?? []), ...Object.keys(kept)])].sort((a, b) => quoteLabel(requestOf(a)).localeCompare(quoteLabel(requestOf(b))));
  const used = keys.filter((k) => asked?.has(k));
  const unused = keys.filter((k) => !asked?.has(k));
  const every = wb.quoteSettings?.every ?? DEFAULT_EVERY_MIN;
  const sheetName = (id: string) => wb.sheets.find((s) => s.id === id)?.name ?? '';
  const busy = quotes.busy.size > 0;

  const row = (k: string) => {
    const v = kept[k];
    const cells = [...(asked?.get(k) ?? [])];
    return (
      <li key={k} className="source-row">
        <div className="source-main">
          <span className="source-name">{quoteLabel(requestOf(k))}</span>
          <span className="source-value">{v ? shown(k, v) : quotes.busy.has(k) ? 'Trayendo…' : '—'}</span>
        </div>
        <div className="source-meta">
          {v?.error ? <span className="bad">{v.error}</span> : v ? <span>{v.source} · {when(v.at)}</span> : null}
          {v?.frozen && <span className="source-frozen">Congelado</span>}
          {cells.slice(0, 3).map((id) => {
            const [sheetId, key] = [id.slice(0, id.indexOf('!')), id.slice(id.indexOf('!') + 1)];
            return (
              <button key={id} type="button" className="link" onClick={() => goTo(sheetId, key)}>
                {sheetId === wb.sheets[0]?.id && wb.sheets.length === 1 ? key : `${sheetName(sheetId)}!${key}`}
              </button>
            );
          })}
          {cells.length > 3 && <span>y {cells.length - 3} más</span>}
        </div>
        {v && !v.error && (
          <button type="button" className="pill" onClick={() => edit({ type: 'quotes', patch: { [k]: { ...v, frozen: !v.frozen } } })}>
            {v.frozen ? 'Descongelar' : 'Congelar'}
          </button>
        )}
      </li>
    );
  };

  return (
    <Card title="Fuentes">
      <p>
        <code>=COTIZACION("dolar"; "blue")</code> trae el dólar blue de hoy; con una fecha (<code>=COTIZACION("dolar"; "mep"; "venta"; FECHA(2026;1;5))</code>) trae el de ese día.
      </p>
      <div className="row">
        <select className="field" aria-label="Valor para insertar" value={preset} onChange={(e) => setPreset(+e.target.value)}>
          {PRESETS.map((x, i) => (
            <option key={x.label} value={i}>
              {x.label}
            </option>
          ))}
        </select>
        <button type="button" className="pill" onClick={() => put(PRESETS[preset].f)}>
          Poner en {activeKey}
        </button>
      </div>
      {used.length > 0 && <ul className="source-list">{used.map(row)}</ul>}
      {unused.length > 0 && (
        <>
          <h4 className="clean-head">Sin usar en el libro</h4>
          <ul className="source-list">{unused.map(row)}</ul>
          <button type="button" className="pill" onClick={() => edit({ type: 'quotes', patch: Object.fromEntries(unused.map((k) => [k, null])) })}>
            Quitar los que no se usan
          </button>
        </>
      )}
      {keys.length > 0 && (
        <div className="row">
          <button type="button" className="btn-primary" disabled={busy || !used.length} onClick={quotes.refresh}>
            {busy ? 'Actualizando…' : 'Actualizar ahora'}
          </button>
          <select className="field" aria-label="Frecuencia" value={every} onChange={(e) => edit({ type: 'quoteSettings', patch: { every: +e.target.value } })}>
            {EVERY.map((x) => (
              <option key={x.v} value={x.v}>
                {x.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <p className="hint">
        Datos públicos de <a href={SOURCES.dolarapi.url} target="_blank" rel="noreferrer">{SOURCES.dolarapi.name}</a> (hoy) y{' '}
        <a href={SOURCES.argentinadatos.url} target="_blank" rel="noreferrer">{SOURCES.argentinadatos.name}</a> (fechas pasadas, inflación, riesgo país). Los valores se guardan en el libro: sin conexión se ve el último.
      </p>
    </Card>
  );
}
