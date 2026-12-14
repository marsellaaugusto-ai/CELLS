import { useMemo, useRef } from 'react';
import { toKey } from '../../model/address';
import type { SheetImage } from '../../model/images';
import type { Sheet } from '../../model/types';
import type { Edit } from '../../state/workbook';
import { notify } from '../Notices';
import type { DockTab } from '../dock/dockState';
import { captureSource, newImage, type Picture } from './capture';
import type { ImagePlacer } from './placeContext';

// Placing pictures in the sheet and drawing them again (Actualizar) with today's data.

interface Env {
  sheet: Sheet;
  /** The active cell, where a new picture goes. */
  at: { r: number; c: number };
  edit(e: Edit): void;
  /** Draws the equation diagram on screen. */
  diagram(): Promise<HTMLCanvasElement>;
  /** Opens the right panel where a chart, canvas or view is, so its picture can be taken. */
  showDock(tab: DockTab, focus?: string | null): void;
}

const TAB: Record<string, DockTab> = { chart: 'graficos', canvas: 'lienzos', view3d: 'vistas3d' };
const NAME: Record<string, string> = { chart: 'el gráfico', canvas: 'el lienzo', view3d: 'la vista 3D', diagram: 'el esquema (panel Ecuación)', trajectory: 'el gráfico del programa' };

const frames = (n: number) => new Promise<void>((done) => {
  const step = (k: number) => (k <= 0 ? done() : requestAnimationFrame(() => step(k - 1)));
  step(n);
});

/** Takes the picture, opening the right panel on it first if it isn't on screen (a 3D view may take a moment to load). */
async function take(env: Env, from: NonNullable<SheetImage['from']>): Promise<Picture | null> {
  let pic = await captureSource(from, env.diagram);
  if (pic || from.kind === 'diagram' || !TAB[from.kind]) return pic;
  env.showDock(TAB[from.kind], from.id);
  for (let i = 0; i < 12 && !pic; i++) {
    await frames(2);
    await new Promise((done) => setTimeout(done, 150));
    pic = await captureSource(from, env.diagram);
  }
  return pic;
}

export function useImagePlacer(env: Env): ImagePlacer & { refresh(img: SheetImage): void } {
  const ref = useRef(env);
  ref.current = env;
  return useMemo(
    () => ({
      place(from, title) {
        const e = ref.current;
        void take(e, from)
          .then((pic) => {
            if (!pic) return notify(`No se pudo tomar la imagen: abrí ${NAME[from.kind] ?? 'la fuente'} y probá de nuevo.`);
            const img = newImage(pic, e.at, title, from);
            e.edit({ type: 'image', sheetId: e.sheet.id, id: img.id, update: () => img });
            notify(`«${title}» quedó en la hoja, en ${toKey(e.at.r, e.at.c)}. Arrastrala para moverla; la esquina cambia su tamaño.`);
          })
          .catch((err) => notify((err as Error).message));
      },
      refresh(img) {
        const e = ref.current;
        if (!img.from || img.from.kind === 'file') return;
        void take(e, img.from)
          .then((pic) => {
            if (!pic) return notify(`No se pudo actualizar: abrí ${NAME[img.from!.kind] ?? 'la fuente'} y probá de nuevo.`);
            // Same width on the sheet; the height follows the new picture's shape.
            const h = Math.round((img.w * pic.h) / Math.max(1, pic.w));
            e.edit({ type: 'image', sheetId: e.sheet.id, id: img.id, update: (cur) => (cur ? { ...cur, src: pic.src, h } : null) });
          })
          .catch((err) => notify((err as Error).message));
      },
    }),
    [],
  );
}
