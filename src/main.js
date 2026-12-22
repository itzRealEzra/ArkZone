import './app.css';
import { header, footer } from './header.js';
import { lobby } from './lobby.js';
import { startTidewatch } from './tidewatch-entry.js';
import { mountSliceFlow } from './slice-flow.js';
import './iphone-viewport.css';
import './iphone-lobby.css';
import './viewport.js';

const app = document.getElementById('app');
app.innerHTML = `
  <div class="ark-shell">
    <div class="ark-atmosphere" aria-hidden="true"></div>
    <div class="ark-layout">${header()}${lobby()}${footer()}</div>
  </div>`;

startTidewatch(app.querySelector('[data-live2d-stage]'));

mountSliceFlow(app);

// Resolve the generated background from the displayed project base (including GitHub Pages subpaths).
const commandArt = new Image();
commandArt.addEventListener('load', () => {
  const shell = app.querySelector('.ark-shell');
  shell.style.setProperty('--az-command-backdrop', 'url("' + commandArt.src + '")');
  shell.dataset.commandArt = 'ready';
}, { once: true });
commandArt.src = new URL(import.meta.env.BASE_URL + 'assets/tactical/command-deck.webp', document.baseURI).href;
