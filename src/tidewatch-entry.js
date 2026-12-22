import { resolveTidewatchURLs } from './tidewatch-release.js';

/** Link the original fallback model to the private lobby shell. */
export function startTidewatch(stage) {
  if (!stage) return;
  stage.dataset.tidewatchRender = 'loading';
  const { manifestURL, neutralURL } = resolveTidewatchURLs(import.meta.env.BASE_URL, document.baseURI);
  let handle;
  let disposed = false;

  // BFCache preserves the existing scene. Ordinary unload releases GPU resources.
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    disposed = true;
    handle?.dispose();
  });

  void import('./tidewatch-three.js').then(({mountTidewatch}) => {
    if (disposed) return;
    handle = mountTidewatch(stage, {manifestURL: manifestURL.href, neutralURL: neutralURL.href});
    return handle.ready;
  }).catch(async () => {
    // A failed lazy chunk must not take the original lobby or art with it.
    if (disposed) return;
    handle?.dispose();
    stage.dataset.tidewatchRender = 'falling-back';
    const still = new Image();
    still.alt = '';
    still.decoding = 'async';
    still.draggable = false;
    still.setAttribute('aria-hidden', 'true');
    still.style.padding = '13px';
    still.style.boxSizing = 'border-box';
    still.src = neutralURL.href;
    try {
      await still.decode();
      if (!disposed && stage.isConnected) {
        stage.append(still);
        stage.dataset.tidewatchRender = 'static';
      }
    } catch {
      if (!disposed) stage.dataset.tidewatchRender = 'failed';
    }
  });
}
