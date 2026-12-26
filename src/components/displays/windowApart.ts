// Where a panel "in a window of its own" goes. A computer opens a real window, seen beside the
// app. A tablet or a phone opens a tab instead: the app's own tab goes to the background, where
// the browser stops its timers, its drawing and (on an iPad) all its code, and the panel, which
// that code runs, stops answering. There the panel takes the whole screen of the app's page.

export interface Device {
  /** The main pointer is a finger: (pointer: coarse). */
  coarse: boolean;
  userAgent: string;
  touchPoints: number;
}

/** Does this device open windows as tabs that hide the app? (An iPad says it is a Mac, with a touch screen.) */
export const opensTabs = (d: Device) => d.coarse || /Android|iPhone|iPad|iPod/.test(d.userAgent) || (/Macintosh/.test(d.userAgent) && d.touchPoints > 1);

export const fullScreenPanels = (): boolean => opensTabs({ coarse: window.matchMedia('(pointer: coarse)').matches, userAgent: navigator.userAgent, touchPoints: navigator.maxTouchPoints });

/** The words of the button that takes a panel out, and of the one that brings it back. */
export const apartLabels = (title: string) =>
  fullScreenPanels()
    ? { open: `Ver ${title} en pantalla completa`, openTip: 'Ver el panel en pantalla completa', backTip: 'Vuelve a mostrar el panel junto a la hoja', away: `${title} · en pantalla completa` }
    : { open: `Abrir ${title} en una ventana aparte`, openTip: 'Abrir en una ventana aparte (por ejemplo, en otra pantalla)', backTip: 'Cierra esta ventana y vuelve a mostrar el panel en la app', away: `${title} · abierto en otra ventana` };
