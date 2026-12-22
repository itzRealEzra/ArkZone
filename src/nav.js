import './nav.css';

const stations = [
  ['home', 'Home', '00'],
  ['operations', 'Operations', '01'],
  ['operators', 'Operators', '02'],
  ['journal', 'Journal', '03'],
  ['settings', 'Settings', '04'],
];

/** Lower station switchboard. Event routing lives in the app shell. */
export function nav() {
  const buttons = stations.map(([id, label, index]) => {
    const icon = id === 'journal'
      ? '<span class="ark-dock__journal" aria-hidden="true">JNL</span>'
      : `<span class="ark-dock__icon ark-dock__icon--${id}" aria-hidden="true" style="background-image:url('./assets/ui-emblem.webp')"></span>`;
    return `<button class="ark-dock__button" type="button" data-open="${id}"${id === 'home' ? ' aria-current="page"' : ''}>
      ${icon}<span class="ark-dock__text"><span class="ark-dock__index" aria-hidden="true">STN / ${index}</span><span class="ark-dock__label">${label}</span></span>
    </button>`;
  }).join('');
  return `<nav class="ark-dock" aria-label="Station navigation"><div class="ark-dock__rail">${buttons}</div></nav>`;
}
