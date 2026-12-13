import { ActiveOutline, type OutlineStyle } from './ActiveOutline';
import { CELL_KINDS, type CellKind } from '../model/cellKind';

const SAMPLE: Record<CellKind, string> = {
  num: '1.250', txt: 'Texto', fx: '15.000', date: '15/01', empty: '', err: '#DIV/0!', spill: '2', lock: '0,21', ext: '1.045',
};
const W = 64, H = 24;

/** Each kind of cell drawn with an outline style, for the Vista panel. */
export function OutlinePreview({ style }: { style: OutlineStyle }) {
  return (
    <div className="outline-preview" role="list" aria-label="Cómo se ve cada tipo de celda">
      {CELL_KINDS.map((k) => (
        <div key={k.id} className="op-item" role="listitem" title={k.label}>
          <div className={`op-cell${k.id === 'err' ? ' err' : ''}${k.id === 'txt' || k.id === 'empty' ? ' l' : ''}`} style={{ width: W, height: H }}>
            <ActiveOutline kind={k.id} style={style} w={W} h={H} place={{ position: 'absolute', inset: 0 }} />
            <span>{SAMPLE[k.id]}</span>
          </div>
          <small>{k.label}</small>
        </div>
      ))}
    </div>
  );
}
