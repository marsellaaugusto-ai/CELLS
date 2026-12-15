import { useState } from 'react';
import { rectKeys, rectLabel, toKey, type Rect } from '../../model/address';
import type { NumberRule, RuleOp, Sheet, Validation, Value } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { breaksRule, numberRule, OP_TEXT, ruleText } from '../../review/rules';
import { Card } from '../ui';

// Datos → Validación de datos: what a block of cells may hold (a number between two limits, a
// whole number, one of a list). What breaks it is still kept, but marked in the sheet with the
// reason, and the Auditoría lists it: an out-of-range value is seen at once.

interface Props {
  sheet: Sheet;
  values: Record<string, Value>;
  rect: Rect;
  edit(e: Edit): void;
}

type Kind = 'decimal' | 'whole' | 'list';
const TWO = new Set<RuleOp>(['between', 'notBetween']);
/** A number as typed here: "1.250,5" or "1250.5"; empty is not a number. */
const num = (s: string) => {
  const t = s.trim();
  if (!t) return NaN;
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
};

export function ValidationCard({ sheet, values, rect, edit }: Props) {
  const first = sheet.cells[toKey(rect.r0, rect.c0)]?.validation;
  const current = numberRule(first);
  const [kind, setKind] = useState<Kind>(current?.kind ?? (first?.list ? 'list' : 'decimal'));
  const [op, setOp] = useState<RuleOp>(current?.op ?? 'between');
  const [a, setA] = useState(current ? String(current.a).replace('.', ',') : '');
  const [b, setB] = useState(current?.b !== undefined ? String(current.b).replace('.', ',') : '');
  const [list, setList] = useState(first?.list?.join('; ') ?? '');

  const keys = [...rectKeys(rect)];
  const broken = keys.filter((k) => breaksRule(sheet.cells[k]?.validation, values[k]));
  const anyRule = keys.some((k) => sheet.cells[k]?.validation);

  const build = (): Validation | null => {
    if (kind === 'list') {
      const items = list.split(/[;\n]/).map((x) => x.trim()).filter(Boolean);
      return items.length ? { list: items } : null;
    }
    const x = num(a), y = num(b);
    if (!Number.isFinite(x) || (TWO.has(op) && !Number.isFinite(y))) return null;
    const rule: NumberRule = { kind, op, a: x, ...(TWO.has(op) ? { b: y } : {}) };
    return { list: null, rule };
  };
  const next = build();
  // A first guess for the limits: what the block holds now.
  const nums = keys.map((k) => values[k]).filter((v): v is number => typeof v === 'number');
  const guess = () => {
    if (!nums.length) return;
    setOp('between');
    setA(String(Math.min(...nums)).replace('.', ','));
    setB(String(Math.max(...nums)).replace('.', ','));
  };

  return (
    <Card title="Validación" cell={rectLabel(rect)} join=" de ">
      {first && (
        <p>
          Ahora: {numberRule(first) ? ruleText(numberRule(first)!) : first.list ? `uno de ${first.list.join(', ')}` : 'una regla de Excel que Cells no revisa'}.
          {broken.length > 0 && <b className="bad"> {broken.length} {broken.length === 1 ? 'celda no la cumple' : 'celdas no la cumplen'}.</b>}
        </p>
      )}
      <div className="row" role="radiogroup" aria-label="Qué se permite">
        {(
          [
            ['decimal', 'Número'],
            ['whole', 'Entero'],
            ['list', 'Lista'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" className="pill" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {label}
          </button>
        ))}
      </div>
      {kind === 'list' ? (
        <label className="val-line">
          Valores permitidos (separados por ;)
          <input className="field" value={list} placeholder="Acero; Hormigón; Madera" onChange={(e) => setList(e.target.value)} />
        </label>
      ) : (
        <div className="val-num">
          <select className="field" aria-label="Condición" value={op} onChange={(e) => setOp(e.target.value as RuleOp)}>
            {(Object.keys(OP_TEXT) as RuleOp[]).map((o) => (
              <option key={o} value={o}>
                {OP_TEXT[o]}
              </option>
            ))}
          </select>
          <input className="field mono" aria-label={TWO.has(op) ? 'Mínimo' : 'Valor'} inputMode="decimal" value={a} placeholder={TWO.has(op) ? 'mín.' : 'valor'} onChange={(e) => setA(e.target.value)} />
          {TWO.has(op) && <input className="field mono" aria-label="Máximo" inputMode="decimal" value={b} placeholder="máx." onChange={(e) => setB(e.target.value)} />}
        </div>
      )}
      <div className="row">
        <button type="button" className="btn-primary" disabled={!next} onClick={() => next && edit({ type: 'validation', sheetId: sheet.id, rect, validation: next })}>
          Aplicar a {rectLabel(rect)}
        </button>
        {kind !== 'list' && nums.length > 1 && (
          <button type="button" className="pill" onClick={guess}>
            Usar mín. y máx. actuales
          </button>
        )}
        {anyRule && (
          <button type="button" className="pill" onClick={() => edit({ type: 'validation', sheetId: sheet.id, rect, validation: null })}>
            Quitar
          </button>
        )}
      </div>
      <p>
        {next && kind !== 'list' ? `Cada celda tiene que tener ${ruleText(next.rule!)}. ` : ''}Lo que no la cumpla queda marcado con borde rojo punteado (el motivo, al pasar el mouse) y aparece en la Auditoría. Viaja a Excel como validación de datos.
      </p>
    </Card>
  );
}
