import { useState, type CSSProperties } from 'react';
import { ContextMenu } from './ContextMenu';
import { FILL_MODES, type FillMode } from '../state/fill';

/**
 * The small button left at the corner of what was just filled (as Excel's «Opciones de autorrelleno»):
 * it changes what the fill wrote: copies only, a series, only the formats or only the contents.
 */
export function FillOptions({ mode, choose, style }: { mode: FillMode; choose(m: FillMode): void; style: CSSProperties }) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  return (
    <>
      <button
        type="button"
        className="fill-options"
        style={style}
        aria-label="Opciones de relleno"
        title="Opciones de relleno: copiar las celdas, seguir la serie, solo el formato o sin formato"
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setMenu(menu ? null : { x: r.left, y: r.bottom + 4 });
        }}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M6 6h8.5M10.3 6v8.5" stroke="currentColor" strokeWidth="1.4" fill="none" />
          <path d="M12 13.5l1.5-1.5 1.5 1.5" stroke="currentColor" strokeWidth="1.2" fill="none" />
        </svg>
      </button>
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          <div className="ctx-title">Opciones de relleno</div>
          {FILL_MODES.map((m) => (
            <button key={m.mode} type="button" role="menuitemradio" aria-checked={m.mode === mode} title={m.help} onClick={() => choose(m.mode)}>
              <span className="ctx-check" aria-hidden="true">{m.mode === mode ? '●' : '○'}</span>
              {m.label}
            </button>
          ))}
        </ContextMenu>
      )}
    </>
  );
}
