import './app.css';
import { header } from './header.js';
import { lobby } from './lobby.js';
import './iphone-viewport.css';
import './iphone-lobby.css';
import './viewport.js';

const app = document.getElementById('app');
app.innerHTML = `
  <div class="ark-shell">
    <div class="ark-atmosphere" aria-hidden="true"></div>
    <div class="ark-layout">${header()}${lobby()}</div>
  </div>`;
