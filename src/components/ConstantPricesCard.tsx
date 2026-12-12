import { useMemo, useState } from 'react';
import { rectLabel, type Rect } from '../model/address';
import type { Sheet, Value, Workbook } from '../model/types';
import type { Edit } from '../state/workbook';
import { fetchInflationSeries } from '../quotes/providers';
import { priceFactor } from '../engine/inflation';
import {
  constantFormula, earliestMonth, freeTarget, guessDates, inflationCells, inflationRange, INFLATION_SHEET, latestMonth,
  monthCount, seriesMonths, monthLabel, monthText, parseMonth, type Month,
} from '../constant/constantPrices';
import { parseSelection } from './selection';
import { readNumber } from './whatif/shared';
import { Card } from './ui';

// Datos → Moneda constante: amounts of different months in pesos of one month. The card brings
// the monthly inflation (INDEC) into a sheet of its own, or takes a fixed rate, and writes
// =MONEDA.CONSTANTE next to the amounts, so the result stays a formula that can be followed.

type Source = 'indec' | 'fixed';
type Status = { kind: 'idle' } | { kind: 'busy' } | { kind: 'error'; text: string } | { kind: 'done'; text: string };

const oneRect = (text: string, sheet: Sheet): Rect | null => {
  const rs = parseSelection(text, sheet.rows, sheet.cols);
  return rs && rs.length === 1 ? rs[0] : null;
};

export function ConstantPricesCard({ wb, sheet, values, rect, edit }: { wb: Workbook; sheet: Sheet; values: Record<string, Value>; rect: Rect; edit(e: Edit): void }) {
  const [amountsText, setAmountsText] = useState('');
  const [datesText, setDatesText] = useState('');
  const [baseText, setBaseText] = useState('');
  const [source, setSource] = useState<Source>('indec');
  const [rateText, setRateText] = useState('2');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const infSheet = wb.sheets.find((s) => s.name.toLowerCase() === INFLATION_SHEET.toLowerCase());
  const series = useMemo(() => inflationRange(infSheet), [infSheet]);
  const amounts = oneRect(amountsText, sheet);
  const dates = oneRect(datesText, sheet) ?? (amounts ? guessDates(values, amounts) : null);
  const base: Month | null = parseMonth(baseText) ?? (dates ? latestMonth(values, dates) : null);
  const target = amounts ? freeTarget(sheet, amounts) : null;
  const rate = readNumber(rateText) / 100;
  const size = (r: Rect) => (r.r1 - r.r0 + 1) * (r.c1 - r.c0 + 1);
  const sameSize = !!amounts && !!dates && size(amounts) === size(dates);
  const problem = !amounts
    ? 'Elegí los montos (una columna o una fila).'
    : !dates
      ? 'No encontré las fechas a la izquierda: escribilas o seleccionalas.'
      : !sameSize
        ? 'Los montos y las fechas tienen que tener la misma cantidad de celdas.'
        : !base
          ? 'Elegí el mes de los pesos.'
          : source === 'fixed' && !(rate > -1)
            ? 'La tasa mensual no es un número.'
            : null;
  const lateBase = source === 'indec' && series && base && monthCount(base) > monthCount(series.last);

  const pickAmounts = () => {
    setAmountsText(rectLabel(rect));
    setDatesText('');
    setBaseText('');
  };

  const write = async () => {
    if (problem || !amounts || !dates || !base || !target) return;
    let inflation: { ref: string } | { rate: number } = { rate };
    if (source === 'indec') {
      let ref = series?.ref;
      if (!series || monthCount(base) > monthCount(series.last)) {
        setStatus({ kind: 'busy' });
        try {
          const got = await fetchInflationSeries();
          const cells = inflationCells(got.months, got.source, new Date().toLocaleDateString('es-AR'));
          edit({ type: 'putSheet', name: INFLATION_SHEET, cells, layout: { colWidths: { 0: 90, 1: 130 } } });
          ref = `'${INFLATION_SHEET}'!$A$2:$B$${got.months.length + 1}`;
        } catch (e) {
          setStatus({ kind: 'error', text: `No se pudo traer la inflación (${e instanceof Error ? e.message : 'sin conexión'}). Podés usar una tasa fija.` });
          return;
        }
      }
      inflation = { ref: ref! };
    }
    edit({ type: 'setCell', sheetId: sheet.id, key: target, raw: constantFormula(amounts, dates, base, inflation) });
    setStatus({ kind: 'done', text: `Listo: en ${target} quedaron los montos en pesos de ${monthLabel(base)}.` });
  };

  // How much prices grew from the first month of the series (or of the data) to the base: a sense of scale before writing.
  const span = useMemo(() => {
    if (!base || !dates) return null;
    const first = earliestMonth(values, dates);
    if (!first) return null;
    try {
      const inf = source === 'fixed' ? { fixed: rate } : infSheet ? { months: seriesMonths(infSheet) } : null;
      if (!inf) return null;
      return { first, f: priceFactor(monthCount(first), monthCount(base), inf) };
    } catch {
      return null;
    }
  }, [base, dates, values, source, rate, infSheet]);

  return (
    <Card title="Moneda constante">
      <p>Pasá montos de distintos meses a pesos de un mismo mes, con la inflación del INDEC o una tasa fija. Queda una fórmula: =MONEDA.CONSTANTE.</p>
      <div className="seek-grid whatif-grid">
        <label>
          Montos
          <span className="whatif-pick">
            <input className="field" aria-label="Montos" placeholder="B2:B13" value={amountsText} onChange={(e) => setAmountsText(e.target.value)} />
            <button type="button" className="pill" title="Usar las celdas seleccionadas" onClick={pickAmounts}>
              {rectLabel(rect)}
            </button>
          </span>
        </label>
        <label>
          Fechas
          <span className="whatif-pick">
            <input className="field" aria-label="Fechas" placeholder={dates ? rectLabel(dates) : 'A2:A13'} value={datesText} onChange={(e) => setDatesText(e.target.value)} />
          </span>
        </label>
        <label>
          En pesos de
          <input className="field" type="month" aria-label="Mes de los pesos" value={baseText || (base ? monthText(base) : '')} onChange={(e) => setBaseText(e.target.value)} />
        </label>
      </div>
      <div className="row" role="group" aria-label="Inflación">
        <button type="button" className="pill" aria-pressed={source === 'indec'} onClick={() => setSource('indec')}>
          INDEC mensual
        </button>
        <button type="button" className="pill" aria-pressed={source === 'fixed'} onClick={() => setSource('fixed')}>
          Tasa fija
        </button>
        {source === 'fixed' && (
          <label className="cp-rate">
            <input className="field" aria-label="Inflación mensual fija (%)" inputMode="decimal" value={rateText} onChange={(e) => setRateText(e.target.value)} />% por mes
          </label>
        )}
      </div>
      {source === 'indec' && (
        <p className="muted">
          {series
            ? `La hoja «${INFLATION_SHEET}» tiene la serie de ${monthLabel(series.first)} a ${monthLabel(series.last)}.${lateBase ? ' Se trae de nuevo para llegar al mes elegido.' : ''}`
            : `Se trae la serie mensual del INDEC (vía ArgentinaDatos) a una hoja «${INFLATION_SHEET}».`}
        </p>
      )}
      {span && base && monthCount(span.first) < monthCount(base) && (
        <p className="cp-span">
          De {monthLabel(span.first)} a {monthLabel(base)} los precios subieron <strong>{((span.f - 1) * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 })} %</strong>.
        </p>
      )}
      {problem && amountsText && <p className="bad">{problem}</p>}
      <button type="button" className="btn-primary" disabled={!!problem || status.kind === 'busy'} onClick={() => void write()}>
        {status.kind === 'busy' ? 'Trayendo la inflación…' : target ? `Escribir en ${target}` : 'Escribir'}
      </button>
      {status.kind === 'error' && <p className="bad" role="alert">{status.text}</p>}
      {status.kind === 'done' && <p className="ok" role="status">{status.text}</p>}
    </Card>
  );
}

