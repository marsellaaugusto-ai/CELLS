import { useMemo, useState } from 'react';
import { rectLabel, toKey, type Rect } from '../../model/address';
import type { Sheet, Value } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { boxStats, histogram, qqPoints, summary } from '../../stats/describe';
import { fitAll } from '../../stats/fit';
import { rng } from '../../stats/random';
import { MODELS, anova, bootstrap, chiSquare, pearson, reading, regression, shapiroWilk, spearman, type Model } from '../../stats/tests';
import { notify } from '../Notices';
import { Card } from '../ui';
import { BoxChart, HistogramChart, PointsChart } from './StatsCharts';
import { pairs, readTable, summaryFormulas, type Variable } from './statsData';

// Datos → Estadística: what a block of data says. A summary per column (also as live formulas on
// the sheet), the shape of one column (histogram with the best fitted distribution, box plot,
// Q-Q plot, normality, bootstrap intervals), and between columns: correlation, ANOVA, a regression
// curve, and χ² when the block is a table of counts.

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  rect: Rect;
  edit(e: Edit): void;
}

export const fmt = (v: number) => (Number.isFinite(v) ? (Math.abs(v) >= 1e6 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(2).replace('.', ',') : v.toLocaleString('es', { maximumSignificantDigits: 4 })) : '—');
const pct = (p: number) => (p < 0.0001 ? '< 0,0001' : fmt(p));

export function StatsCard({ sheet, values, rect, edit }: Props) {
  const table = useMemo(() => readTable(values, rect), [values, rect]);
  const { vars } = table;
  const [pick, setPick] = useState(0);
  const one = vars[Math.min(pick, vars.length - 1)];
  return (
    <Card title={`Estadística · ${rectLabel(rect)}`}>
      {!vars.length ? (
        <p>Seleccioná una o más columnas con números (con su título arriba, si tienen).</p>
      ) : (
        <>
          <SummaryTable vars={vars} sheet={sheet} rect={rect} edit={edit} />
          {vars.length > 1 && (
            <label className="st-pick">
              Variable{' '}
              <select className="field" aria-label="Variable" value={Math.min(pick, vars.length - 1)} onChange={(e) => setPick(+e.target.value)}>
                {vars.map((v, i) => (
                  <option key={v.col} value={i}>{v.name}</option>
                ))}
              </select>
            </label>
          )}
          {one.values.length >= 3 && <Shape v={one} />}
          {vars.length > 1 && <Compare vars={vars} pair={(a, b) => pairs(values, rect, table.header, a.col, b.col)} />}
          {vars.length === 2 && <Regression {...pairs(values, rect, table.header, vars[0].col, vars[1].col)} names={[vars[0].name, vars[1].name]} />}
        </>
      )}
      {table.counts && <ChiSquareBlock counts={table.counts} />}
    </Card>
  );
}

function SummaryTable({ vars, sheet, rect, edit }: { vars: Variable[] } & Omit<Props, 'values'>) {
  const rows = vars.map((v) => summary(v.values));
  const line = (label: string, get: (s: NonNullable<ReturnType<typeof summary>>) => string) => (
    <tr key={label}>
      <th scope="row">{label}</th>
      {rows.map((s, i) => <td key={i}>{s ? get(s) : '—'}</td>)}
    </tr>
  );
  const toSheet = async () => {
    const block = summaryFormulas(vars);
    const r = rect.r0, c = freeColumn(sheet, r, rect.c1 + 2, block.length, block[0].length);
    edit({ type: 'paste', sheetId: sheet.id, r, c, rows: block });
    notify(`Resumen escrito en ${rectLabel({ r0: r, c0: c, r1: r + block.length - 1, c1: c + block[0].length - 1 })}, con fórmulas: se actualiza solo.`);
  };
  return (
    <>
      <div className="st-scroll">
        <table className="st-table" aria-label="Resumen">
          <thead>
            <tr>
              <th />
              {vars.map((v) => <th key={v.col} scope="col">{v.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {line('n', (s) => String(s.n))}
            {line('Media', (s) => fmt(s.mean))}
            {line('IC 95 %', (s) => `${fmt(s.ciLow)} a ${fmt(s.ciHigh)}`)}
            {line('Desvío', (s) => fmt(s.sd))}
            {line('Mediana', (s) => fmt(s.median))}
            {line('Cuartiles', (s) => `${fmt(s.q1)} · ${fmt(s.q3)}`)}
            {line('Mín. · máx.', (s) => `${fmt(s.min)} · ${fmt(s.max)}`)}
            {line('Asimetría', (s) => fmt(s.skew))}
          </tbody>
        </table>
      </div>
      <button type="button" className="pill" onClick={toSheet}>Resumen a la hoja</button>
    </>
  );
}

/** The first column from `from` on where a block of h × w fits on empty cells (one blank column before it). */
export function freeColumn(sheet: Sheet, r: number, from: number, h: number, w: number): number {
  const empty = (c: number) => Array.from({ length: h }, (_, i) => !sheet.cells[toKey(r + i, c)]?.raw).every(Boolean);
  for (let c = from; c < from + 400; c++) {
    if (!empty(c - 1)) continue;
    let ok = true;
    for (let j = 0; j < w && ok; j++) ok = empty(c + j);
    if (ok) return c;
  }
  return from;
}

function Shape({ v }: { v: Variable }) {
  const xs = v.values;
  const bins = useMemo(() => histogram(xs), [xs]);
  const fits = useMemo(() => fitAll(xs), [xs]);
  const sw = useMemo(() => shapiroWilk(xs), [xs]);
  const box = useMemo(() => boxStats(xs), [xs]);
  const boot = useMemo(() => ({ media: bootstrap(xs, 'media', rng(1)), mediana: bootstrap(xs, 'mediana', rng(1)) }), [xs]);
  const best = fits[0];
  const min = Math.min(...xs), max = Math.max(...xs);
  return (
    <section className="st-section" aria-label={`Forma de ${v.name}`}>
      <h4 className="clean-head">Forma de {v.name}</h4>
      <HistogramChart bins={bins} n={xs.length} density={best?.pdf} fmt={fmt} label={v.name} />
      {best && <p className="st-legend"><i className="sw st-bar" /> datos <i className="sw st-fit" /> {best.label} ajustada</p>}
      <BoxChart box={box} min={min} max={max} fmt={fmt} />
      <p className="st-note">{box.outliers.length ? `${box.outliers.length} dato${box.outliers.length > 1 ? 's' : ''} atípico${box.outliers.length > 1 ? 's' : ''} (a más de 1,5 rangos intercuartiles de la caja): ${box.outliers.slice(0, 5).map(fmt).join('; ')}${box.outliers.length > 5 ? '…' : ''}.` : 'Sin datos atípicos (todos dentro de 1,5 rangos intercuartiles de la caja).'}</p>
      {sw && (
        <>
          <PointsChart title="Gráfico Q-Q normal" points={qqPoints(xs).map((p) => ({ x: p.theory, y: p.data }))} line={qqLine(xs)} fmt={fmt} xLabel="z teórico" yLabel={v.name} />
          <p className="st-note"><b>Normalidad (Shapiro–Wilk):</b> W = {fmt(sw.w)}, {reading(sw.p, 'los datos no parecen normales: mirá dónde se apartan los puntos de la recta.', 'nada indica que no sean normales.')}</p>
        </>
      )}
      {fits.length > 0 && (
        <div className="st-scroll">
          <table className="st-table st-fits" aria-label="Distribuciones ajustadas">
            <thead>
              <tr><th scope="col">Distribución</th><th scope="col">Parámetros</th><th scope="col">ΔAIC</th></tr>
            </thead>
            <tbody>
              {fits.map((f, i) => (
                <tr key={f.name} className={i === 0 ? 'best' : f.aic - best.aic < 2 ? 'close' : ''}>
                  <th scope="row">{f.label}</th>
                  <td>{f.params.map((p) => `${p.name} = ${fmt(p.value)}`).join(' · ')}</td>
                  <td>{i === 0 ? 'mejor' : fmt(f.aic - best.aic)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {fits.length > 1 && <p className="st-note">AIC premia el ajuste y cobra cada parámetro. Una diferencia menor que 2 (en gris) es casi un empate; mayor que 10, la de arriba es claramente mejor.</p>}
      {boot.media && boot.mediana && (
        <p className="st-note"><b>Bootstrap (2000 remuestreos, semilla 1):</b> IC 95 % de la media {fmt(boot.media.low)} a {fmt(boot.media.high)}; de la mediana {fmt(boot.mediana.low)} a {fmt(boot.mediana.high)}. En la hoja: =BOOTSTRAP.IC({v.range}; "mediana").</p>
      )}
    </section>
  );
}

/** The Q-Q reference line through the quartiles. */
function qqLine(xs: number[]) {
  const s = summary(xs)!;
  const z = 0.6744897501960817;
  const slope = (s.q3 - s.q1) / (2 * z);
  return (x: number) => s.median + slope * x;
}

function Compare({ vars, pair }: { vars: Variable[]; pair(a: Variable, b: Variable): { x: number[]; y: number[] } }) {
  const av = anova(vars.map((v) => v.values));
  return (
    <section className="st-section" aria-label="Comparar columnas">
      <h4 className="clean-head">Comparar columnas</h4>
      {av && <p className="st-note"><b>¿Misma media? (ANOVA de un factor):</b> F = {fmt(av.f)}, {reading(av.p, 'al menos una columna tiene otra media.', 'las diferencias entre medias pueden ser azar.')}</p>}
      <p className="st-note">Correlación de Pearson (r); al pasar el mouse, su p y la de Spearman (por rangos).</p>
      <div className="st-scroll">
        <table className="st-table st-corr" aria-label="Correlaciones">
          <thead>
            <tr><th />{vars.map((v) => <th key={v.col} scope="col" title={v.name}>{v.name}</th>)}</tr>
          </thead>
          <tbody>
            {vars.map((a, i) => (
              <tr key={a.col}>
                <th scope="row" title={a.name}>{a.name}</th>
                {vars.map((b, j) => {
                  if (i === j) return <td key={b.col}>1</td>;
                  // Only the rows where both have a number.
                  const { x, y } = pair(a, b);
                  const c = pearson(x, y), s = spearman(x, y);
                  if (!c) return <td key={b.col}>—</td>;
                  const strength = Math.abs(c.r);
                  return (
                    <td key={b.col} className={c.p < 0.05 ? 'sig' : ''} style={{ ['--r' as string]: strength.toFixed(2) }} title={`r = ${fmt(c.r)}, p ${pct(c.p)}${s ? ` · Spearman ρ = ${fmt(s.r)}` : ''} · ${c.n} pares`}>
                      {c.r.toFixed(2).replace('.', ',')}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="st-note">En negrita, las que no parecen azar (p &lt; 0,05). Correlación no es causa.</p>
    </section>
  );
}

function Regression({ x, y, names }: { x: number[]; y: number[]; names: [string, string] }) {
  const [model, setModel] = useState<Model>('lineal');
  const all = useMemo(() => MODELS.map((m) => regression(x, y, m.id)), [x, y]);
  const fit = all[MODELS.findIndex((m) => m.id === model)];
  if (x.length < 3) return null;
  return (
    <section className="st-section" aria-label="Regresión">
      <h4 className="clean-head">{names[1]} según {names[0]}</h4>
      <label className="st-pick">
        Curva{' '}
        <select className="field" aria-label="Curva" value={model} onChange={(e) => setModel(e.target.value as Model)}>
          {MODELS.map((m, i) => (
            <option key={m.id} value={m.id} disabled={!all[i]}>
              {m.label}{all[i] ? ` · R² ${fmt(all[i]!.r2)}` : ' (no se puede con estos datos)'}
            </option>
          ))}
        </select>
      </label>
      <PointsChart title="Dispersión" points={x.map((v, i) => ({ x: v, y: y[i] }))} line={fit?.predict} fmt={fmt} xLabel={names[0]} yLabel={names[1]} />
      {fit && <p className="st-note"><b>{fit.text}</b> · R² = {fmt(fit.r2)}: la curva explica el {Math.round(Math.max(0, fit.r2) * 100)} % de la variación. Una curva con más términos siempre sube R²: preferí la simple si la diferencia es chica.</p>}
    </section>
  );
}

function ChiSquareBlock({ counts }: { counts: number[][] }) {
  const c = chiSquare(counts);
  if (!c) return null;
  return (
    <section className="st-section" aria-label="Tabla de conteos">
      <h4 className="clean-head">Tabla de conteos ({counts.length} × {counts[0].length})</h4>
      <p className="st-note"><b>¿Filas y columnas independientes? (χ²):</b> χ² = {fmt(c.chi2)} con {c.df} grados de libertad, {reading(c.p, 'hay relación entre filas y columnas.', 'pueden ser independientes.')}</p>
      {c.smallShare > 0.2 && <p className="st-note st-warn">⚠ En el {Math.round(c.smallShare * 100)} % de las celdas se esperan menos de 5 casos: la prueba no es confiable.</p>}
    </section>
  );
}
