import { useEffect, useMemo, useState } from 'react';
import { parseKey, rectLabel, toKey, type Rect } from '../../model/address';
import { currentRegion } from '../../model/charts';
import type { CellFormat, Sheet, Value, Workbook } from '../../model/types';
import type { SpillArea } from '../../engine/spill';
import type { Edit } from '../../state/workbook';
import { AGG_LABELS } from '../../engine/pivot';
import { fieldsOf, pivotFormula, pivotPreview, readPivot, suggest, type Field, type PivotSpec } from '../../pivot/spec';
import { Card } from '../ui';

// Datos → Tabla dinámica: pick which columns of a table go down (filas), across (columnas) and
// into the values, with what function, totals and order; a preview shows the result, and it is
// written as one formula (AGRUPARPOR or PIVOTARPOR) that follows the data. With a cell of a
// table made this way selected, the card edits it.

interface Props {
  wb: Workbook;
  sheet: Sheet;
  values: Record<string, Record<string, Value>>;
  spills: Record<string, SpillArea>;
  rect: Rect;
  activeKey: string;
  edit(e: Edit): void;
  goTo(sheetId: string, key: string): void;
}

type Role = 'rows' | 'cols' | 'values';
const ROLES: { role: Role; label: string }[] = [
  { role: 'rows', label: 'Filas' },
  { role: 'cols', label: 'Columnas' },
  { role: 'values', label: 'Valores' },
];
const PREVIEW_ROWS = 8;

/** The pivot whose output holds the active cell: its anchor and spec. */
function pivotHere(sheet: Sheet, spills: Record<string, SpillArea>, key: string) {
  const { r, c } = parseKey(key);
  for (const [anchor, area] of Object.entries(spills)) {
    const a = parseKey(anchor);
    if (r < a.r || c < a.c || r >= a.r + area.rows || c >= a.c + area.cols) continue;
    const spec = readPivot(sheet.cells[anchor]?.raw ?? '', sheet.name);
    if (spec) return { anchor, spec };
  }
  const own = readPivot(sheet.cells[key]?.raw ?? '', sheet.name);
  return own ? { anchor: key, spec: own } : null;
}

const freeName = (wb: Workbook, base: string) => {
  const taken = new Set(wb.sheets.map((s) => s.name.toLowerCase()));
  for (let i = 1; ; i++) {
    const name = i === 1 ? base : `${base} ${i}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
};

export function PivotCard({ wb, sheet, values, spills, rect, activeKey, edit, goTo }: Props) {
  const existing = pivotHere(sheet, spills, activeKey);
  const srcSheet = existing ? wb.sheets.find((s) => s.name.toLowerCase() === existing.spec.sheet.toLowerCase()) : sheet;
  const srcValues = (srcSheet && values[srcSheet.id]) ?? {};
  // The whole table: around the formula's range when editing, around the selection otherwise.
  const table = useMemo(() => {
    if (!srcSheet) return null;
    const start = existing ? { r0: existing.spec.source.r0, c0: existing.spec.source.c0, r1: existing.spec.source.r0, c1: existing.spec.source.c0 } : rect;
    const region = start.r0 === start.r1 && start.c0 === start.c1 ? currentRegion(srcSheet, srcValues, start) : start;
    return region.r1 > region.r0 && region.c1 >= region.c0 ? region : null;
  }, [srcSheet, srcValues, rect, existing?.spec.source.r0, existing?.spec.source.c0]); // eslint-disable-line react-hooks/exhaustive-deps
  const fields = useMemo(() => (table ? fieldsOf(srcValues, table) : []), [table, srcValues]);

  const startKey = existing ? `${sheet.id}!${existing.anchor}:${pivotFormulaSafe(existing.spec, sheet.name)}` : `${srcSheet?.id}!${table ? rectLabel(table) : ''}`;
  const [spec, setSpec] = useState<PivotSpec | null>(null);
  const [forKey, setForKey] = useState('');
  const [where, setWhere] = useState<'sheet' | 'beside'>('sheet');
  const [made, setMade] = useState<string | null>(null);
  if (startKey !== forKey) {
    setForKey(startKey);
    setSpec(existing ? { ...existing.spec, source: { ...existing.spec.source } } : table && srcSheet ? suggest(srcSheet.name, table, fields) : null);
  }
  // After creating it on a new sheet, go there.
  useEffect(() => {
    if (!made) return;
    const s = wb.sheets.find((x) => x.name === made);
    if (s) {
      setMade(null);
      goTo(s.id, 'A1');
    }
  }, [made, wb.sheets, goTo]);

  const preview = useMemo(() => {
    if (!spec || !spec.rows.length || !spec.values.length) return null;
    try {
      return pivotPreview(spec, srcValues);
    } catch {
      return null;
    }
  }, [spec, srcValues]);

  if (!srcSheet || !table || !spec) {
    return (
      <Card title="Tabla dinámica">
        <p>Seleccioná una celda de una tabla con títulos en la primera fila: la tabla dinámica la resume por grupos (por zona, por mes, por producto…), con totales.</p>
      </Card>
    );
  }

  const roleOf = (f: Field): Role | null => (spec.rows.includes(f.col) ? 'rows' : spec.cols.includes(f.col) ? 'cols' : spec.values.includes(f.col) ? 'values' : null);
  const setRole = (f: Field, role: Role) => {
    const without = (xs: number[]) => xs.filter((c) => c !== f.col);
    const next = { ...spec, rows: without(spec.rows), cols: without(spec.cols), values: without(spec.values) };
    if (roleOf(f) !== role) next[role] = [...next[role], f.col];
    if (next.rows.length < 2 && next.totals === 2) next.totals = 1;
    setSpec(next);
  };
  const grew = table.r1 > spec.source.r1 || table.c1 > spec.source.c1;
  const nameOf = (col: number) => fields.find((f) => f.col === col)?.name ?? '?';
  const missing = !spec.rows.length ? 'Elegí al menos un campo para las Filas.' : !spec.values.length ? 'Elegí al menos un campo para los Valores.' : null;

  // Number format of the first value column, carried to the table's values (percent for % del total).
  const valueFormat = (): CellFormat | null => {
    if (spec.fn === 'PERCENTOF') return { numFmt: 'percent' };
    if (spec.fn === 'COUNTA') return null;
    const f = srcSheet.cells[toKey(spec.source.r0 + 1, spec.values[0])]?.fmt;
    if (!f?.numFmt && !f?.numFmtCode && !f?.unit) return null;
    return { numFmt: f.numFmt, numFmtCode: f.numFmtCode, unit: f.unit };
  };
  const write = (targetSheet: Sheet | null, anchor: string) => {
    const fmt = valueFormat();
    const rows = preview?.length ?? 1, cols = preview?.[0]?.length ?? 1;
    const at = parseKey(anchor);
    const labels = spec.rows.length;
    const valueRect = { r0: at.r, c0: at.c + labels, r1: at.r + rows + 20, c1: at.c + Math.max(labels, cols - 1) };
    if (targetSheet) {
      edit({ type: 'setCell', sheetId: targetSheet.id, key: anchor, raw: pivotFormula(spec, targetSheet.name) });
      if (fmt) edit({ type: 'format', sheetId: targetSheet.id, rect: valueRect, patch: fmt });
      return;
    }
    const name = freeName(wb, 'Tabla dinámica');
    const cells: Record<string, { raw: string; fmt?: CellFormat }> = { A1: { raw: pivotFormula(spec, name) } };
    if (fmt) for (let r = valueRect.r0; r <= valueRect.r1; r++) for (let c = valueRect.c0; c <= valueRect.c1; c++) if (r || c) cells[toKey(r, c)] = { raw: '', fmt };
    const widths = Object.fromEntries(Array.from({ length: cols }, (_, j) => [j, j < labels ? 150 : 120]));
    edit({ type: 'putSheet', name, cells, layout: { colWidths: widths } });
    setMade(name);
  };
  const create = () => {
    if (where === 'beside') write(srcSheet, toKey(table.r0, table.c1 + 2));
    else write(null, 'A1');
  };

  return (
    <Card title={existing ? `Tabla dinámica en ${existing.anchor}` : 'Tabla dinámica'}>
      <p>
        Resume <b>{spec.sheet === sheet.name ? '' : `${spec.sheet}!`}{rectLabel(spec.source)}</b> ({spec.source.r1 - spec.source.r0} filas de datos) por grupos. Es una fórmula: sigue a los datos cuando cambian.
      </p>
      {grew && (
        <div className="pv-grew" role="status">
          La tabla creció hasta {rectLabel(table)}.
          <button type="button" className="pill" onClick={() => setSpec({ ...spec, source: table })}>
            Incluir las filas nuevas
          </button>
        </div>
      )}
      <div className="pv-fields" role="list" aria-label="Campos de la tabla">
        {fields.map((f) => (
          <div key={f.col} className="pv-field" role="listitem">
            <span className="pv-field-name" title={f.name}>
              {f.name}
              {f.numeric && <span className="pv-num"> 123</span>}
            </span>
            <span className="pv-roles">
              {ROLES.map(({ role, label }) => (
                <button key={role} type="button" className="pv-role" aria-pressed={roleOf(f) === role} aria-label={`${f.name} en ${label}`} onClick={() => setRole(f, role)}>
                  {label}
                </button>
              ))}
            </span>
          </div>
        ))}
      </div>
      <label className="pv-line">
        Calcular
        <select className="field" value={spec.fn} onChange={(e) => setSpec({ ...spec, fn: e.target.value })}>
          {AGG_LABELS.map((a) => (
            <option key={a.en} value={a.en}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      <div className="row" role="radiogroup" aria-label="Totales">
        {[
          { v: 0, label: 'Sin totales' },
          { v: 1, label: 'Total general' },
          ...(spec.rows.length > 1 ? [{ v: 2, label: 'Con subtotales' }] : []),
        ].map((t) => (
          <button key={t.v} type="button" className="pill" aria-pressed={spec.totals === t.v} onClick={() => setSpec({ ...spec, totals: t.v })}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="row" role="radiogroup" aria-label="Orden">
        <button type="button" className="pill" aria-pressed={spec.sort === 'fields'} onClick={() => setSpec({ ...spec, sort: 'fields' })}>
          Por nombre
        </button>
        <button type="button" className="pill" aria-pressed={spec.sort === 'values-desc'} onClick={() => setSpec({ ...spec, sort: 'values-desc' })}>
          Mayor valor primero
        </button>
      </div>
      {missing ? (
        <p className="bad">{missing}</p>
      ) : (
        preview && (
          <>
            <p className="pv-sum">
              {spec.rows.map(nameOf).join(' › ')}
              {spec.cols.length > 0 && <> × {spec.cols.map(nameOf).join(' › ')}</>}: {AGG_LABELS.find((a) => a.en === spec.fn)?.label.toLowerCase()} de {spec.values.map(nameOf).join(', ')} · {preview.length} × {preview[0].length} celdas
            </p>
            <div className="pv-preview" aria-label="Vista previa">
              <table>
                <tbody>
                  {preview.slice(0, PREVIEW_ROWS).map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j} className={typeof v === 'number' ? 'num' : undefined}>
                          {typeof v === 'number' ? (spec.fn === 'PERCENTOF' ? `${(v * 100).toFixed(1).replace('.', ',')} %` : v.toLocaleString('es-AR', { maximumFractionDigits: 2 })) : v && typeof v === 'object' ? '#¡ERROR!' : String(v ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.length > PREVIEW_ROWS && <p className="pv-more">… y {preview.length - PREVIEW_ROWS} filas más</p>}
            </div>
          </>
        )
      )}
      {existing ? (
        <div className="row">
          <button type="button" className="btn-primary" disabled={!!missing} onClick={() => write(sheet, existing.anchor)}>
            Aplicar cambios
          </button>
          <button type="button" className="pill" onClick={() => edit({ type: 'setCell', sheetId: sheet.id, key: existing.anchor, raw: '' })}>
            Quitar la tabla
          </button>
        </div>
      ) : (
        <>
          <div className="row" role="radiogroup" aria-label="Dónde ponerla">
            <button type="button" className="pill" aria-pressed={where === 'sheet'} onClick={() => setWhere('sheet')}>
              En una hoja nueva
            </button>
            <button type="button" className="pill" aria-pressed={where === 'beside'} onClick={() => setWhere('beside')}>
              Al lado, en {toKey(table.r0, table.c1 + 2)}
            </button>
          </div>
          <button type="button" className="btn-primary" disabled={!!missing} onClick={create}>
            Crear tabla dinámica
          </button>
        </>
      )}
    </Card>
  );
}

function pivotFormulaSafe(spec: PivotSpec, here: string): string {
  try {
    return pivotFormula(spec, here);
  } catch {
    return '';
  }
}
