import './header.css';

export function header() {
  return `<header class="az-mast" aria-label="ArkZone command deck">
    <div class="az-mast-brand"><i aria-hidden="true"></i><span>ARKZONE<span class="az-mast-division">TIDEWATCH DIVISION</span></span></div>
    <span class="az-mast-context" data-command-context>COMMAND DECK</span>
  </header>`;
}

export function footer() {
  return `<footer class="az-bottom-bar" aria-hidden="true">
    <span>ARKZONE<span class="az-trim-divider"></span>COASTAL DEFENSE</span>
    <span>TIDEWATCH <i></i></span>
  </footer>`;
}
