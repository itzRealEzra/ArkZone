import './panels.css';
import './iphone-panels.css';
import { ROSTER, rosterSpriteStyle } from './roster.js';

const desks = {
  operations: ['01', 'Operations', 'Mission board'],
  operators: ['02', 'Operators', 'Personnel desk'],
  journal: ['03', 'Journal', 'Station archive'],
  settings: ['04', 'Settings', 'Command interface']
};
const missions = [
  ['01', 'First Light', 'Lantern Pier', 'Keep the pier lit for the last ferry.'],
  ['02', 'Low Water', 'Saltglass Reach', 'Watch the causeway at low tide.'],
  ['03', 'Night Mail', 'Beacon Stair', 'Guide a courier to the upper station.']
];
const escapeText = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function portrait(index, modifier) {
  return `<span aria-hidden="true" class="azd-portrait ${modifier}" style="${rosterSpriteStyle(ROSTER[index].id)}"></span>`;
}

function training() {
  return `<section class="azd-training" aria-label="Available playtest"><div><span class="azd-micro">Playtest / 3 waves</span><h3>Breakwater Training</h3><p>The only playable mission in this build.</p></div><button type="button" data-action="start-playtest">Start playtest</button></section>`;
}

function operations() {
  return `<ol class="azd-missions" role="list">${missions.map(([n, title, district, brief]) => `<li><span class="azd-num" aria-hidden="true">${n}</span><div><span class="azd-micro">${district}</span><h3>${title}</h3><p>${brief}</p></div><span class="azd-tag">Locked</span></li>`).join('')}</ol>`;
}
function operators(selected) {
  const index = Math.max(0, ROSTER.findIndex(op => op.id === selected));
  const officer = ROSTER[index];
  return `<p class="azd-lede">Select an operator to read their field dossier.</p>
    <div class="azd-roster" role="group" aria-label="Choose an operator">${ROSTER.map((op, i) => `<button type="button" data-operator="${escapeText(op.id)}" aria-pressed="${i === index}" aria-controls="az-dossier">${portrait(i, 'azd-avatar')}<span>${escapeText(op.name)}</span></button>`).join('')}</div>
    <article class="azd-dossier" id="az-dossier" aria-label="Selected operator dossier">${portrait(index, 'azd-hero')}<div class="azd-dossier-meta"><div><span class="azd-micro">Dossier / ${escapeText(officer.code)}</span><h3>${escapeText(officer.name)}</h3><strong class="azd-role">${escapeText(officer.role)}</strong></div><p>${escapeText(officer.description)}</p></div></article>`;
}
function journal() {
  return `<article class="azd-journal"><div class="azd-journal-meta"><span class="azd-micro">Field note 001</span><span>04:18 / FIRST WATCH</span></div><h3>The bell at Lantern Pier</h3>
    <p>Fog hid the buoys at dawn. Kestrel rang the bell at Lantern Pier until the night ferry found its berth.</p>
    <p>Twelve wet handprints on the rail. Thirteen names in the ledger. Tomorrow’s first watch will walk the pier again.</p>
    <footer><span class="azd-micro">Filed by</span> Tidewatch Harbor Office</footer></article>`;
}
function settings(s) {
  return `<p class="azd-lede">Adjust this lobby on your device.</p><div class="azd-options">${[
    ['motion', 'Ambient motion', 'Let the layered lobby portrait breathe, blink, and track the pointer.'],
    ['contrast', 'High contrast', 'Strengthen the interface contrast for easier reading.']
  ].map(([key, label, hint]) => `<label class="azd-option"><span><b>${label}</b><small>${hint}</small></span><input type="checkbox" data-setting="${key}"${s[key] ? ' checked' : ''}></label>`).join('')}</div>`;
}

export function panels() {
  return '<dialog id="ark-dialog" aria-labelledby="panel-title"><div id="panel-content"></div></dialog>';
}
export function panelContent(id, selected = 'kestrel', preferences = {}) {
  if (!Object.hasOwn(desks, id)) return '';
  const [n, title, section] = desks[id];
  const body = id === 'operators' ? operators(selected) : id === 'operations' ? operations() : id === 'journal' ? journal() : settings(preferences);
  return `<div class="azd-head"><div><div class="azd-micro">Tidewatch Division <span>/</span> ${n}</div><h2 id="panel-title">${title}</h2></div><button type="button" class="azd-close" data-close aria-label="Close ${title.toLowerCase()}"><span aria-hidden="true">×</span></button></div>
    ${id === 'operations' ? `<div class="azd-sticky">${training()}</div>` : ''}
    <div class="azd-body azd-body--${id}" tabindex="0" role="region" aria-label="${section}"><div class="azd-section"><span aria-hidden="true"></span>${section}</div>${body}</div>`;
}
