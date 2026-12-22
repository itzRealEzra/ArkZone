import './lobby.css';

/** Lobby composition. `data-open` actions are handled by the enclosing app. */
export function lobby() {
  return `
    <main class="az-lobby" aria-labelledby="az-lobby-title">
      <section class="az-intro" aria-label="Tidewatch command post">
        <p class="az-kicker"><span class="az-kicker-rule" aria-hidden="true"></span>COASTAL DEFENSE COMMAND</p>
        <h1 id="az-lobby-title">ARK<span>ZONE</span></h1>
        <p class="az-intro-copy">The tide is turning.<br>Hold the line at Breakwater Station.</p>
      </section>
      <figure class="az-showcase" aria-labelledby="az-kestrel-name">
        <img class="az-operator" src="./assets/operator.webp" alt="Kestrel, the station’s field operator" decoding="async" fetchpriority="high" draggable="false">
        <figcaption class="az-plate">
          <span class="az-plate-id" data-lobby-call>01 <span>/</span> ON WATCH</span>
          <strong id="az-kestrel-name">Kestrel</strong><span class="az-plate-division">Tidewatch Division</span>
        </figcaption>
      </figure>
      <section class="az-dispatch" aria-label="Lobby actions">
        <button class="az-dispatch-primary" type="button" data-open="operations">
          <span class="az-dispatch-icon" aria-hidden="true"></span>
          <span class="az-dispatch-text"><span class="az-dispatch-eyebrow">MISSION SELECT</span><strong>Operations</strong></span>
          <span class="az-action-chevron" aria-hidden="true"></span>
        </button>
        <button class="az-dispatch-secondary" type="button" data-open="operators"><span class="az-roster-icon" aria-hidden="true"></span>View operators</button>
      </section>
      <aside class="az-station-index" aria-label="Observation sector four"><span aria-hidden="true"></span> OBSERVATION SECTOR <b>04</b></aside>
    </main>`;
}
