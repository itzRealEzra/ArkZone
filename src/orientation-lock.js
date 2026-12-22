import './orientation-lock.css';

/** Gate the game without rotating the device or disposing the current view. */
export function mountOrientationLock(app, gate, onChange) {
  const mode = matchMedia('(orientation: portrait)');
  const title = gate.querySelector('#ark-orientation-title');
  const root = document.documentElement;
  let locked = null;
  let returnFocus = null;

  function sync() {
    const next = mode.matches;
    if (locked === next) return;
    locked = next;

    if (next) {
      const active = document.activeElement;
      returnFocus = active instanceof HTMLElement && app.contains(active) ? active : null;
      // Stop the current game loop before allowing a new frame or user action.
      onChange(true);
      root.dataset.arkOrientation = 'portrait';
      app.inert = true;
      app.setAttribute('inert', '');
      if (typeof gate.showModal === 'function') gate.showModal();
      else gate.setAttribute('open', '');
      title.focus({preventScroll: true});
      return;
    }

    app.inert = false;
    app.removeAttribute('inert');
    root.dataset.arkOrientation = 'landscape';
    if (gate.open && typeof gate.close === 'function') gate.close();
    else gate.removeAttribute('open');
    onChange(false);

    // Native modal dialogs remember focus internally, but the app was inert
    // at showModal() time. Restore a meaningful target from the preserved view.
    const focus = returnFocus?.isConnected && returnFocus.getClientRects().length
      ? returnFocus
      : app.querySelector('#ark-dialog[open] [data-close], #ark-battle [data-battle-action="exit"]');
    focus?.focus({preventScroll: true});
    returnFocus = null;
  }

  gate.addEventListener('cancel', event => event.preventDefault());
  if (mode.addEventListener) mode.addEventListener('change', sync);
  else mode.addListener(sync);
  window.addEventListener('resize', sync, {passive: true});
  window.addEventListener('pageshow', sync, {passive: true});
  sync();

  return {get locked() { return locked; }};
}
