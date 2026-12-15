import { useMemo, useState } from 'react';
import { rectLabel, type Rect } from '../../model/address';
import {
  PALETTES, STYLES, addRules, bandRules, describe, kindRule, legendFor, moveRule, orderedRules, overlaps, paletteNamed,
  patchRule, rectsOf, removeRule, scaleRule, type CfRule, type CfStyle, type CondValues, type Legend, type Placed, type StopKind, type StopSpec,
} from '../../model/condFormat';
import { translateFormula } from '../../engine/translate';
import type { Edit } from '../../state/workbook';
import type { Sheet, Value } from '../../model/types';
import { Card } from '../ui';
import { CfPreview } from './CfPreview';

// Formato → Formato condicional: the rules that touch the selection, in the order they apply,
// and a small editor to add one. See model/condFormat.ts for what each kind of rule does.

type Kind = 'escala' | 'bandas' | 'valor' | 'extremos' | 'promedio' | 'atipicos' | 'duplicados' | 'unicos' | 'texto' | 'errores' | 'vacias' | 'formula';

const KINDS: { id: Kind; label: string }[] = [
  { id: 'escala', label: 'Escala de color' },
  { id: 'bandas', label: 'Bandas (cortes fijos)' },
  { id: 'valor', label: 'Valor de la celda' },
  { id: 'extremos', label: 'Los mayores o menores' },
  { id: 'promedio', label: 'Sobre o debajo del promedio' },
  { id: 'atipicos', label: 'Atípicos (lejos del promedio)' },
  { id: 'duplicados', label: 'Valores repetidos' },
  { id: 'unicos', label: 'Valores que no se repiten' },
  { id: 'texto', label: 'Texto que contiene' },
  { id: 'errores', label: 'Celdas con error' },
  { id: 'vacias', label: 'Celdas vacías' },
  { id: 'formula', label: 'Fórmula propia' },
];

const OPERATORS: { id: string; label: string; two?: boolean }[] = [
  { id: 'greaterThan', label: 'mayor que' },
  { id: 'greaterThanOrEqual', label: 'mayor o igual que' },
  { id: 'lessThan', label: 'menor que' },
  { id: 'lessThanOrEqual', label: 'menor o igual que' },
  { id: 'equal', label: 'igual a' },
  { id: 'notEqual', label: 'distinto de' },
  { id: 'between', label: 'entre', two: true },
  { id: 'notBetween', label: 'fuera de', two: true },
];

const STOP_KINDS: { id: StopKind; label: string }[] = [
  { id: 'min', label: 'Mínimo' },
  { id: 'max', label: 'Máximo' },
  { id: 'num', label: 'Número' },
  { id: 'percentile', label: 'Percentil' },
  { id: 'formula', label: 'Fórmula' },
];

const gradient = (colors: string[]) => `linear-gradient(90deg, ${colors.map((c) => `#${c}`).join(', ')})`;

/** A number typed with a decimal comma, or null. */
const numberIn = (s: string) => {
  const t = s.trim().replace(/\s/g, '').replace(',', '.');
  return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null;
};

/** What the user typed in a value box: a number, a formula (=…, kept in Excel's form) or text. */
function operand(s: string): number | string {
  const n = numberIn(s);
  if (n !== null) return n;
  if (s.trim().startsWith('=')) return translateFormula(s.trim().slice(1), { excel: true });
  return `"${s.replace(/"/g, '""')}"`;
}

function stopOf(kind: StopKind, text: string): StopSpec {
  if (kind === 'min' || kind === 'max') return { kind };
  if (kind === 'formula') return { kind, value: translateFormula(text.trim().replace(/^=/, ''), { excel: true }) };
  return { kind, value: numberIn(text) ?? (kind === 'percentile' ? 50 : 0) };
}

function StyleSample({ style, label = 'Aa 123' }: { style?: CfStyle; label?: string }) {
  const bg = style?.fill?.bgColor?.argb;
  const ink = style?.font?.color?.argb;
  return (
    <span
      className="cf-sample"
      style={{
        background: bg ? `#${bg.slice(-6)}` : undefined,
        color: ink ? `#${ink.slice(-6)}` : undefined,
        fontWeight: style?.font?.bold ? 700 : undefined,
        textDecoration: style?.font?.strike ? 'line-through' : undefined,
      }}
    >
      {label}
    </span>
  );
}

function RuleSwatch({ rule, group }: { rule: CfRule; group: CfRule[] }) {
  if (rule.type === 'colorScale') {
    const colors = rule.cellsColors ?? rule.color?.map((c) => (c.argb ?? 'FFFFFFFF').slice(-6)) ?? [];
    return <span className="scale-swatch" style={{ background: gradient(colors) }} />;
  }
  if (rule.cellsBand) {
    const sorted = [...group].sort((a, b) => Number(a.cellsBandIndex ?? 0) - Number(b.cellsBandIndex ?? 0));
    const colors = sorted.map((r) => (r.style?.fill?.bgColor?.argb ?? 'FFFFFFFF').slice(-6));
    // Hard steps: each color fills its share.
    const steps = colors.flatMap((c, i) => [`#${c} ${(i / colors.length) * 100}%`, `#${c} ${((i + 1) / colors.length) * 100}%`]);
    return <span className="scale-swatch" style={{ background: `linear-gradient(90deg, ${steps.join(', ')})` }} />;
  }
  if (rule.type === 'dataBar') return <span className="scale-swatch" style={{ background: `#${(rule.color?.[0]?.argb ?? 'FF638EC6').slice(-6)}` }} />;
  return <StyleSample style={rule.style} label="Aa" />;
}

/** The scale (or bands) of the selection, with the values at its stops. */
export function LegendBar({ legend }: { legend: Legend }) {
  const lo = legend.at[0], hi = legend.at[legend.at.length - 1];
  const fmt = (v: number) => (Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(2) : Number(v.toPrecision(4)).toLocaleString('es'));
  const pos = (v: number) => (hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50);
  return (
    <figure className="cf-legend" aria-label="Leyenda de la escala">
      {legend.kind === 'scale' ? (
        <div className="cf-legend-bar" style={{ background: gradient(legend.colors) }} />
      ) : (
        <div className="cf-legend-bar cf-bands">
          {legend.colors.map((c, i) => <span key={i} style={{ background: `#${c}` }} />)}
        </div>
      )}
      <div className="cf-legend-ticks">
        {legend.kind === 'scale'
          ? legend.at.map((v, i) => <span key={i} style={{ left: `${pos(v)}%` }}>{fmt(v)}</span>)
          : legend.at.map((v, i) => <span key={i} style={{ left: `${((i + 1) / legend.colors.length) * 100}%` }}>{fmt(v)}</span>)}
      </div>
    </figure>
  );
}

export interface ConditionalCardProps {
  sheet: Sheet;
  rect: Rect;
  values: Record<string, Value>;
  cond?: CondValues;
  edit(e: Edit): void;
}

export function ConditionalCard({ sheet, rect, values, cond, edit }: ConditionalCardProps) {
  const conditional = sheet.layout?.conditional;
  const save = (next: unknown[]) => edit({ type: 'layout', sheetId: sheet.id, patch: { conditional: next } });
  const all = useMemo(() => orderedRules(conditional), [conditional]);
  // One row per rule, one per group of bands, only those touching the selection.
  const rows = useMemo(() => {
    const seen = new Set<string>();
    const out: { at: Placed; group: CfRule[]; n: number }[] = [];
    all.forEach((p, n) => {
      if (!rectsOf(p.ref).some((r) => overlaps(r, rect))) return;
      if (p.rule.cellsBand) {
        if (seen.has(p.rule.cellsBand)) return;
        seen.add(p.rule.cellsBand);
      }
      out.push({ at: p, group: p.rule.cellsBand ? all.filter((q) => q.rule.cellsBand === p.rule.cellsBand).map((q) => q.rule) : [p.rule], n });
    });
    return out;
  }, [all, rect]);
  const others = new Set(all.filter((p) => !rectsOf(p.ref).some((r) => overlaps(r, rect))).map((p) => p.rule.cellsBand ?? `${p.block}.${p.index}`)).size;
  const legend = useMemo(() => legendFor(conditional, rect, values, cond), [conditional, rect, values, cond]);

  return (
    <Card title="Formato condicional" cell={rectLabel(rect)}>
      <p>Reglas que pintan las celdas según su valor. Se aplican de arriba hacia abajo: la primera que se cumple pone su color.</p>
      {legend && <LegendBar legend={legend} />}
      {rows.length ? (
        <ol className="cf-rules" aria-label="Reglas de la selección">
          {rows.map(({ at, group }, i) => {
            const where = { block: at.block, index: at.index };
            const canStop = at.rule.type !== 'colorScale' && at.rule.type !== 'dataBar';
            return (
              <li key={`${at.block}.${at.index}`} className="cf-rule">
                <RuleSwatch rule={at.rule} group={group} />
                <span className="cf-what">
                  {describe(at.rule, group)}
                  <small>{at.ref}</small>
                </span>
                <span className="cf-tools">
                  <button type="button" className="icon-btn" title="Subir: se aplica antes" aria-label={`Subir regla ${i + 1}`} disabled={i === 0 && all[0] === at} onClick={() => save(moveRule(conditional, where, -1))}>↑</button>
                  <button type="button" className="icon-btn" title="Bajar: se aplica después" aria-label={`Bajar regla ${i + 1}`} onClick={() => save(moveRule(conditional, where, 1))}>↓</button>
                  <button type="button" className="icon-btn" title="Quitar la regla" aria-label={`Quitar regla ${i + 1}`} onClick={() => save(removeRule(conditional, where))}>✕</button>
                </span>
                {canStop && (
                  <label className="cf-stop" title="Si esta regla se cumple, las de abajo no se miran en esa celda">
                    <input type="checkbox" checked={!!at.rule.stopIfTrue} onChange={(e) => save(patchRule(conditional, where, { stopIfTrue: e.target.checked }))} /> Parar si se cumple
                  </label>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="cf-none">La selección no tiene reglas.</p>
      )}
      {others > 0 && <p className="cf-none">{others === 1 ? 'Hay 1 regla más' : `Hay ${others} reglas más`} en otros rangos de la hoja.</p>}
      <RuleEditor rect={rect} values={values} onAdd={(rules, first) => save(addRules(conditional, rect, rules, first))} />
    </Card>
  );
}

function RuleEditor({ rect, values, onAdd }: { rect: Rect; values: Record<string, Value>; onAdd(rules: Omit<CfRule, 'priority'>[], first: boolean): void }) {
  const [kind, setKind] = useState<Kind>('escala');
  const [palette, setPalette] = useState('Viridis');
  const [lowKind, setLowKind] = useState<StopKind>('min');
  const [low, setLow] = useState('');
  const [highKind, setHighKind] = useState<StopKind>('max');
  const [high, setHigh] = useState('');
  const [center, setCenter] = useState('0');
  const [cuts, setCuts] = useState('');
  const [op, setOp] = useState('greaterThan');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [rank, setRank] = useState('10');
  const [percent, setPercent] = useState(false);
  const [bottom, setBottom] = useState(false);
  const [below, setBelow] = useState(false);
  const [text, setText] = useState('');
  const [sigmas, setSigmas] = useState('2');
  const [formula, setFormula] = useState('');
  const [styleIx, setStyleIx] = useState(0);
  const [first, setFirst] = useState(false);
  const [error, setError] = useState('');

  const pal = paletteNamed(palette) ?? PALETTES[0];
  const style = STYLES[styleIx].style;
  const two = OPERATORS.find((o) => o.id === op)?.two;
  const needsStyle = kind !== 'escala' && kind !== 'bandas';

  // A sensible center for a diverging palette: 0 when the numbers cross it, else their median.
  const suggestCenter = () => {
    const xs = Object.values(values).filter((v): v is number => typeof v === 'number').sort((p, q) => p - q);
    if (!xs.length || (xs[0] < 0 && xs[xs.length - 1] > 0)) return '0';
    return String(Number(xs[xs.length >> 1].toPrecision(4))).replace('.', ',');
  };

  const build = (): Omit<CfRule, 'priority'>[] | string => {
    switch (kind) {
      case 'escala': {
        const lo = stopOf(lowKind, low), hi = stopOf(highKind, high);
        if (pal.kind === 'divergente') {
          const c = center.trim();
          const mid: StopSpec = c.startsWith('=') ? stopOf('formula', c) : numberIn(c) !== null ? { kind: 'num', value: numberIn(c)! } : { kind: 'percentile', value: 50 };
          return [scaleRule(pal, lo, hi, mid)];
        }
        return [scaleRule(pal, lo, hi)];
      }
      case 'bandas': {
        const t = cuts.split(/[;\s]+/).map(numberIn).filter((x): x is number => x !== null);
        if (!t.length) return 'Escribí uno o más cortes separados por ";" (por ejemplo 10; 20; 30).';
        return bandRules([...new Set(t)], pal.colors, `bandas-${Date.now().toString(36)}`);
      }
      case 'valor': {
        if (!a.trim() || (two && !b.trim())) return 'Falta el valor para comparar.';
        return [{ type: 'cellIs', operator: op, formulae: two ? [operand(a), operand(b)] : [operand(a)], style }];
      }
      case 'extremos': {
        const n = numberIn(rank);
        if (n === null || n < 1) return 'La cantidad tiene que ser 1 o más.';
        return [{ type: 'top10', rank: Math.round(n), ...(percent ? { percent: true } : {}), ...(bottom ? { bottom: true } : {}), style }];
      }
      case 'promedio':
        return [{ type: 'aboveAverage', ...(below ? { aboveAverage: false } : {}), style }];
      case 'atipicos': {
        const k = numberIn(sigmas);
        if (k === null || k <= 0) return 'La cantidad de desvíos tiene que ser mayor que 0 (2 es lo usual; 3 para ser más estricto).';
        return [kindRule('atipicos', rect, style, String(k))];
      }
      case 'texto':
        if (!text) return 'Escribí el texto a buscar.';
        return [kindRule('texto', rect, style, text)];
      case 'formula': {
        const f = formula.trim().replace(/^=/, '');
        if (!f) return 'Escribí una fórmula que dé VERDADERO o FALSO para la primera celda de la selección.';
        return [{ type: 'expression', formulae: [translateFormula(f, { excel: true })], style, cellsText: f }];
      }
      default:
        return [kindRule(kind, rect, style)];
    }
  };

  // The histogram under a scale or bands, with the colors they would give.
  const built = kind === 'escala' || kind === 'bandas' ? build() : null;
  const preview = built && typeof built !== 'string' ? { rules: built, cuts: kind === 'bandas' ? [...new Set(built.flatMap((r) => (r.formulae ?? []).map(Number)))].filter(Number.isFinite) : [] } : null;

  const add = () => {
    const out = build();
    if (typeof out === 'string') return setError(out);
    setError('');
    onAdd(out, first);
  };

  const stopField = (label: string, k: StopKind, setK: (k: StopKind) => void, v: string, setV: (s: string) => void) => (
    <span className="cf-stopfield">
      <select className="field" aria-label={`${label}: tipo`} value={k} onChange={(e) => setK(e.target.value as StopKind)}>
        {STOP_KINDS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      {k !== 'min' && k !== 'max' && (
        <input className="field" aria-label={`${label}: valor`} placeholder={k === 'formula' ? '=PROMEDIO(…)' : k === 'percentile' ? '10' : '0'} value={v} onChange={(e) => setV(e.target.value)} />
      )}
    </span>
  );

  return (
    <fieldset className="cf-editor">
      <legend>Agregar regla</legend>
      <label className="cf-line">
        <span>Tipo</span>
        <select className="field" aria-label="Tipo de regla" value={kind} onChange={(e) => { setKind(e.target.value as Kind); setError(''); }}>
          {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
      </label>

      {(kind === 'escala' || kind === 'bandas') && (
        <div className="cf-palettes" role="radiogroup" aria-label="Paleta">
          {PALETTES.filter((p) => kind === 'escala' || p.kind !== 'clásica' || p.colors.length > 2).map((p) => (
            <button
              key={p.name}
              type="button"
              role="radio"
              aria-checked={p.name === palette}
              className="cf-palette"
              title={`${p.name} (${p.kind})`}
              onClick={() => { setPalette(p.name); if (p.kind === 'divergente') setCenter(suggestCenter()); }}
            >
              <span className="scale-swatch" style={{ background: gradient(p.colors) }} />
              {p.name}
            </button>
          ))}
        </div>
      )}

      {kind === 'escala' && (
        <>
          <label className="cf-line"><span>Desde</span>{stopField('Desde', lowKind, setLowKind, low, setLow)}</label>
          {pal.kind === 'divergente' && (
            <label className="cf-line" title="El valor que queda en el color neutro: 0, una meta, o una fórmula (=PROMEDIO(…))">
              <span>Centro</span>
              <input className="field" aria-label="Centro" value={center} onChange={(e) => setCenter(e.target.value)} placeholder="0, mediana o =fórmula" />
            </label>
          )}
          <label className="cf-line"><span>Hasta</span>{stopField('Hasta', highKind, setHighKind, high, setHigh)}</label>
          <p>
            {pal.kind === 'secuencial' && 'Secuencial: de claro a oscuro, se lee igual en blanco y negro y con daltonismo.'}
            {pal.kind === 'divergente' && 'Divergente: dos colores que se alejan de un centro neutro (el 0, una meta).'}
            {pal.kind === 'clásica' && 'Clásica, como las de Excel.'}
          </p>
        </>
      )}

      {kind === 'bandas' && (
        <label className="cf-line">
          <span>Cortes</span>
          <input className="field" aria-label="Cortes" placeholder="10; 20; 30" value={cuts} onChange={(e) => setCuts(e.target.value)} />
        </label>
      )}

      {kind === 'valor' && (
        <div className="cf-line">
          <select className="field" aria-label="Comparación" value={op} onChange={(e) => setOp(e.target.value)}>
            {OPERATORS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          <input className="field" aria-label="Valor" placeholder="número, texto o =fórmula" value={a} onChange={(e) => setA(e.target.value)} />
          {two && <input className="field" aria-label="Segundo valor" placeholder="y…" value={b} onChange={(e) => setB(e.target.value)} />}
        </div>
      )}

      {kind === 'extremos' && (
        <div className="cf-line">
          <select className="field" aria-label="Mayores o menores" value={bottom ? 'b' : 't'} onChange={(e) => setBottom(e.target.value === 'b')}>
            <option value="t">Los mayores</option>
            <option value="b">Los menores</option>
          </select>
          <input className="field cf-short" aria-label="Cantidad" value={rank} onChange={(e) => setRank(e.target.value)} />
          <label className="check"><input type="checkbox" checked={percent} onChange={(e) => setPercent(e.target.checked)} /> %</label>
        </div>
      )}

      {kind === 'promedio' && (
        <select className="field" aria-label="Sobre o debajo" value={below ? 'b' : 'a'} onChange={(e) => setBelow(e.target.value === 'b')}>
          <option value="a">Sobre el promedio</option>
          <option value="b">Debajo del promedio</option>
        </select>
      )}

      {kind === 'atipicos' && (
        <>
          <label className="cf-line">
            <span>Desvíos</span>
            <input className="field cf-short" aria-label="Cantidad de desvíos" value={sigmas} onChange={(e) => setSigmas(e.target.value)} />
          </label>
          <p>Marca los números a más de esa cantidad de desvíos estándar del promedio de la selección: 2 deja afuera cerca de 1 de cada 20 si los datos son normales; 3, cerca de 1 de cada 400.</p>
        </>
      )}

      {kind === 'texto' && (
        <label className="cf-line"><span>Texto</span><input className="field" aria-label="Texto que contiene" value={text} onChange={(e) => setText(e.target.value)} /></label>
      )}

      {kind === 'formula' && (
        <>
          <label className="cf-line">
            <span>Fórmula</span>
            <input className="field" aria-label="Fórmula de la regla" placeholder={`=${rectLabel({ ...rect, r1: rect.r0, c1: rect.c0 })}>PROMEDIO(…)`} value={formula} onChange={(e) => setFormula(e.target.value)} />
          </label>
          <p>Escrita para la primera celda ({rectLabel({ ...rect, r1: rect.r0, c1: rect.c0 })}); en las demás se corre como al copiarla. Usá $ para lo que no se mueve.</p>
        </>
      )}

      {preview && <CfPreview rect={rect} values={values} rules={preview.rules} cuts={preview.cuts} />}

      {needsStyle && (
        <label className="cf-line">
          <span>Estilo</span>
          <select className="field" aria-label="Estilo" value={styleIx} onChange={(e) => setStyleIx(+e.target.value)}>
            {STYLES.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
          </select>
          <StyleSample style={style} />
        </label>
      )}

      <div className="row">
        <button type="button" className="pill" onClick={add}>Agregar</button>
        <label className="check" title="La nueva regla se aplica antes que las otras">
          <input type="checkbox" checked={first} onChange={(e) => setFirst(e.target.checked)} /> Arriba de las demás
        </label>
      </div>
      {error && <p className="bad" role="alert">{error}</p>}
    </fieldset>
  );
}

