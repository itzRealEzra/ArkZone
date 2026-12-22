import './lobby.css';

export function lobby() {
  return `
    <main class="az-lobby" aria-label="ArkZone lobby">
      <div class="az-character-halo" aria-hidden="true"></div>
      <div class="az-showcase" data-operator-portrait aria-hidden="true"></div>
      <div class="az-portrait-caption" aria-live="polite"><span data-lobby-role></span><strong data-lobby-name></strong></div>
    </main>`;
}
