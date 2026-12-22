import './header.css';

const sheet = "background-image:url('./assets/ui-emblem.webp')";

export function header() {
  return `
    <header class="az-mast" aria-label="ArkZone command header">
      <div class="az-mast__brand">
        <span class="az-mast__symbol az-mast__symbol--brand" style="${sheet}" aria-hidden="true"></span>
        <span class="az-mast__brandcopy">
          <span class="az-mast__word">ArkZone</span>
          <span class="az-mast__division">Tidewatch Division</span>
        </span>
      </div>
      <div class="az-mast__operator">
        <span class="az-mast__identity">
          <span class="az-mast__role">Duty officer</span>
          <span class="az-mast__callsign">Commander</span>
        </span>
        <button class="az-mast__control" type="button" data-open="settings" aria-label="Open settings" aria-haspopup="dialog" title="Settings">
          <span class="az-mast__symbol az-mast__symbol--gear" style="${sheet}" aria-hidden="true"></span>
        </button>
      </div>
    </header>`;
}
