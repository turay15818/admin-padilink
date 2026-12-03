/**
 * Keeps the screen still while somebody is filling in a form.
 *
 * The command centre refetches every page every fifteen seconds and on every nudge from the room —
 * and a report coming in is exactly a nudge. A page that reloads under an open dialog loses what was
 * typed, or closes the dialog altogether. So while any dialog is open the pages stop following the
 * room; the moment the last one closes they catch up with one refresh. The alarm itself never waits:
 * it listens to the raw beat, not to this.
 */
let held = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(fn => fn());

/** A dialog calls this when it opens and the returned function when it closes. */
export function holdScreen(): () => void {
  held += 1; tell();
  let released = false;
  return () => { if (released) return; released = true; held = Math.max(0, held - 1); tell(); };
}
export const screenHeld = () => held > 0;
export function onScreenHold(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
