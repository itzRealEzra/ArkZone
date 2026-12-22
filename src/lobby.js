import './lobby.css';

export function lobby() {
  return `
    <main class="az-lobby" aria-label="ArkZone lobby">
      <div class="az-character-halo" aria-hidden="true"></div>
      <div class="az-showcase" data-live2d-stage aria-hidden="true"></div>
      <div class="az-portrait-caption" aria-hidden="true"><span>TIDEWATCH</span><strong>Duty officer</strong></div>
    </main>`;
}
