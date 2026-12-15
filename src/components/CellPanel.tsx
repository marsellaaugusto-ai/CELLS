import { exactValueText } from '../engine/exact';
import { isError, type Value } from '../model/types';
import { cellSlider } from '../model/sliderFormula';
import type { PanelProps } from './Panels';
import { ValidationCard } from './review/ValidationCard';
import { CellSliderCard } from './SlidersCard';
import { Card } from './ui';
import { rectLabel } from '../model/address';

// The Celda panel: what the chosen cell holds and everything that applies to it in one place
// (its exact form, its slider, the rule for its data, a note), instead of searching each panel.

const NUM = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 12 });

function valueText(v: Value | undefined): string {
  if (v === null || v === undefined || v === '') return 'vacía';
  if (isError(v)) return v.error;
  if (typeof v === 'number') return NUM.format(v);
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
  return v;
}

function kind(raw: string, v: Value | undefined, slider: boolean): string {
  if (slider) return 'Deslizador';
  if (raw.startsWith('=')) return isError(v ?? null) ? 'Fórmula con error' : 'Fórmula';
  if (raw === '') return 'Vacía';
  if (typeof v === 'number') return 'Número';
  if (typeof v === 'string' && /i$/.test(v) && exactValueText(v) !== null) return 'Número complejo';
  if (typeof v === 'boolean') return 'Lógico';
  return 'Texto';
}

export function CeldaPanel(p: PanelProps) {
  const key = p.activeKey;
  const cell = p.sheet.cells[key];
  const raw = cell?.raw ?? '';
  const v = p.values[key];
  const exact = v === undefined || v === null ? null : exactValueText(v);
  const calcNote = p.evaluation.notes?.get(`${p.sheet.id}!${key}`);
  const slider = !!cellSlider(cell);
  return (
    <>
      <Card title="Celda" cell={key} join=" " id="celda">
        <dl className="cell-facts">
          <dt>Tipo</dt>
          <dd>{kind(raw, v, slider)}</dd>
          {raw.startsWith('=') && (
            <>
              <dt>Fórmula</dt>
              <dd className="mono">{raw}</dd>
            </>
          )}
          <dt>Valor</dt>
          <dd className="mono">{valueText(v)}</dd>
          {exact && exact !== valueText(v) && (
            <>
              <dt>Exacto</dt>
              <dd className="mono">{exact}</dd>
            </>
          )}
          {cell?.fmt?.unit && (
            <>
              <dt>Unidad</dt>
              <dd>{cell.fmt.unit}</dd>
            </>
          )}
          {cell?.note && (
            <>
              <dt>Nota</dt>
              <dd>{cell.note}</dd>
            </>
          )}
          {calcNote && (
            <>
              <dt>Aviso</dt>
              <dd className="bad">{calcNote}</dd>
            </>
          )}
        </dl>
        <p>Lo de esta celda en un solo lugar. «⅓ Exacto», arriba, muestra los resultados como fracciones en toda la hoja.</p>
      </Card>
      <CellSliderCard sheet={p.sheet} activeKey={key} edit={p.edit} sliders={p.sliders} />
      <ValidationCard key={`${p.sheet.id}!${rectLabel(p.rect)}`} sheet={p.sheet} values={p.values} rect={p.rect} edit={p.edit} />
    </>
  );
}
