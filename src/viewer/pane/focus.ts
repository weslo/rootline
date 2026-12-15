/** Focus hand-back for the panels and the document viewer. */

// was the last thing the reader did a tap or click (rather than a key)?
let lastInputWasPointer = false;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => (lastInputWasPointer = true), true);
  window.addEventListener('keydown', () => (lastInputWasPointer = false), true);
}

/** The element that has focus now, if it is a real one (not the page itself). */
export function currentFocus(): HTMLElement | SVGElement | null {
  const el = document.activeElement;
  return el && el !== document.body && (el instanceof HTMLElement || el instanceof SVGElement) ? el : null;
}

/** Return focus to the element that opened a panel, once the panel has gone. Leaves focus alone
 *  if it has already moved somewhere on purpose, and never raises the on-screen keyboard after
 *  a tap by focusing a text field. */
export function giveFocusBack(el: HTMLElement | SVGElement | null) {
  if (!el || !el.isConnected || currentFocus()) return;
  if (lastInputWasPointer && el.matches('input, textarea')) return;
  el.focus({ preventScroll: true });
}
