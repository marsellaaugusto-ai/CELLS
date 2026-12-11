import { useEffect, useRef, useState } from 'react';
import type { SheetImage } from '../../model/images';
import { trackAt } from '../gridWindow';
import { css } from '../../uiScale';

// The pictures of a sheet, over its cells (inside the grid, so they scroll and zoom with it). A
// click selects one: dragging moves it (its anchor becomes the cell under its corner), the
// corner handle resizes it keeping its shape, Supr removes it. Its bar can draw it again with the
// data of now, download it, or take it out.

export interface GridGeometry {
  colLefts: number[];
  rowTops: number[];
  zoom: number;
}

interface Props {
  images: SheetImage[];
  geo: GridGeometry;
  change(id: string, fn: (img: SheetImage) => SheetImage | null): void;
  refresh(img: SheetImage): void;
}

type Box = { x: number; y: number; w: number; h: number };

const boxOf = (img: SheetImage, geo: GridGeometry): Box => ({
  x: (geo.colLefts[img.at.c] ?? 0) + (img.dx ?? 0),
  y: (geo.rowTops[img.at.r] ?? 0) + (img.dy ?? 0),
  w: img.w,
  h: img.h,
});

export function SheetImages({ images, geo, change, refresh }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  // While dragging, the picture follows the pointer here; the book changes once, on release.
  const [live, setLive] = useState<{ id: string; box: Box } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selected) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest?.(`[data-image-id="${selected}"]`)) setSelected(null);
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [selected]);

  const drag = (e: React.PointerEvent, img: SheetImage, mode: 'move' | 'size') => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setSelected(img.id);
    const start = boxOf(img, geo);
    const x0 = e.clientX, y0 = e.clientY;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    let box = start;
    const move = (ev: PointerEvent) => {
      const dx = css(ev.clientX - x0) / geo.zoom, dy = css(ev.clientY - y0) / geo.zoom;
      if (mode === 'move') box = { ...start, x: Math.max(geo.colLefts[0], start.x + dx), y: Math.max(geo.rowTops[0], start.y + dy) };
      else {
        const w = Math.max(40, start.w + dx);
        box = { ...start, w, h: Math.round((w * start.h) / start.w) };
      }
      setLive({ id: img.id, box });
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      setLive(null);
      if (box === start) return;
      const c = trackAt(geo.colLefts, box.x), r = trackAt(geo.rowTops, box.y);
      change(img.id, (cur) => ({ ...cur, at: { r, c }, dx: Math.round(box.x - geo.colLefts[c]), dy: Math.round(box.y - geo.rowTops[r]), w: Math.round(box.w), h: Math.round(box.h) }));
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <div ref={root} className="sheet-images">
      {images.map((img) => {
        const b = live?.id === img.id ? live.box : boxOf(img, geo);
        const on = selected === img.id;
        const title = img.title || 'Imagen';
        return (
          <figure
            key={img.id}
            data-image-id={img.id}
            className={`sheet-image${on ? ' on' : ''}`}
            style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
            tabIndex={0}
            aria-label={`Imagen: ${title}`}
            title={on ? undefined : `${title} · clic para elegirla`}
            onPointerDown={(e) => drag(e, img, 'move')}
            onMouseDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                e.stopPropagation();
                change(img.id, () => null);
              }
              if (e.key === 'Escape') setSelected(null);
            }}
          >
            <img src={img.src} alt={title} draggable={false} />
            {on && (
              <>
                <div className="sheet-image-bar" onPointerDown={(e) => e.stopPropagation()}>
                  <span className="sheet-image-title">{title}</span>
                  {img.from && img.from.kind !== 'file' && (
                    <button type="button" className="pill" title="Dibujarla de nuevo con los datos de ahora" onClick={() => refresh(img)}>
                      Actualizar
                    </button>
                  )}
                  <a className="pill" href={img.src} download={`${title.replace(/[\\/:*?"<>|]+/g, '-')}.png`} title="Descargar como PNG">
                    PNG
                  </a>
                  <button type="button" className="icon-btn" aria-label={`Quitar la imagen ${title}`} title="Quitar de la hoja (Supr)" onClick={() => change(img.id, () => null)}>
                    ×
                  </button>
                </div>
                <span className="sheet-image-size" aria-label="Cambiar el tamaño" title="Arrastrá para cambiar el tamaño" onPointerDown={(e) => drag(e, img, 'size')} />
              </>
            )}
          </figure>
        );
      })}
    </div>
  );
}
