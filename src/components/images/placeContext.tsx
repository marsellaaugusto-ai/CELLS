import { createContext, useContext } from 'react';
import type { ImageSource } from '../../model/images';

// "Colocar en la hoja": anything that draws (a chart, a canvas, a 3D view, the equation diagram)
// can ask for its picture to be placed in the sheet, without knowing where the sheet is.

export interface ImagePlacer {
  /** Takes the picture of what `from` names (it must be on screen) and places it at the active cell. */
  place(from: { kind: ImageSource; id?: string }, title: string): void;
}

export const PlaceImage = createContext<ImagePlacer | null>(null);

export const usePlaceImage = () => useContext(PlaceImage);

/** The button that places a picture in the sheet (nothing when there is no sheet to place it in). */
export function ToSheetButton({ kind, id, title, label = 'A la hoja' }: { kind: ImageSource; id?: string; title: string; label?: string }) {
  const placer = usePlaceImage();
  if (!placer) return null;
  return (
    <button type="button" className="pill" title="Colocar en la hoja como imagen, en la celda activa" onClick={() => placer.place({ kind, id }, title)}>
      {label}
    </button>
  );
}
