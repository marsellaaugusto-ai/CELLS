// Saving a field when it loses focus, without eating the click that took the focus away.
//
// Pressing a button blurs the field being edited. If the field saves right then, the page
// re-renders between the press and the release: the facts under a canvas layer grow, an error
// appears or goes, a tab's name box turns back into a tab… and the button moves. The release
// then lands somewhere else and the browser sends no click: "I pressed it and nothing happened".
//
// `afterRelease` holds such a save until the pointer is released. It runs in the release's own
// event, before the click, so the click still goes to the button that was pressed (React keeps
// the same element) and sees the saved value, in the order the person did things.

let pressed = false;
const waiting: (() => void)[] = [];

function release() {
  pressed = false;
  for (const fn of waiting.splice(0)) fn();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { pressed = true; }, true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  // Leaving the window while pressing (an alert, another app): nothing is left waiting.
  window.addEventListener('blur', release);
}

/** Runs `fn` now, or when the pointer that is pressed is released. */
export function afterRelease(fn: () => void) {
  if (pressed) waiting.push(fn);
  else fn();
}
