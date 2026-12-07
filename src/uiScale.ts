// The size of the whole app (Vista → Tamaño de la app), for narrow or very wide screens.
// The app is drawn with CSS zoom: what the pointer and getBoundingClientRect measure is in
// screen pixels, so a length measured that way is turned into the app's pixels with `css()`
// before it becomes a width, a height or a position inside the app. Menus and tips drawn over
// everything (portals into <body>) are outside the zoom and use screen pixels as they are.

export const UI_SCALES = [0.75, 0.8, 0.9, 1, 1.1, 1.25] as const;

let scale = 1;

export const uiScale = () => scale;

export function setUiScale(s: number) {
  scale = s;
  document.documentElement.style.setProperty('--ui-scale', String(s));
}

/** A length measured on the screen, in the app's CSS pixels. */
export const css = (px: number) => px / scale;

/** The size chosen in Vista: a fixed one, or 'auto' (smaller on narrow screens). */
export type UiScalePref = number | 'auto';

/**
 * Automático: the app shrinks on screens narrower than a laptop's, so its panels still fit. At
 * 900 px or less the phone layout takes over (styles.css), which needs no shrinking.
 */
export function autoScale(width: number): number {
  return width <= 900 ? 1 : width < 1100 ? 0.8 : width < 1300 ? 0.9 : 1;
}
