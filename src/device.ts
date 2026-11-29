/** True on phones/tablets where the primary input can't hover (no keyboard shortcuts to mention). */
export const isTouch = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none)').matches;

/** How to undo, phrased for the current device. */
export const UNDO_HINT = isTouch ? 'Tap Undo to revert.' : 'Ctrl+Z to undo.';
