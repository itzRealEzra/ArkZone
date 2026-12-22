# ArkZone — Tidewatch Division

ArkZone is the original landscape-first chibi tower defense project. This build adds Three.js to the lobby portrait and to the playable Breakwater Training arena.

## Play
- ArkZone always uses a landscape playfield. When your browser is upright, the game turns sideways inside the page instead of blocking play. If the browser itself rotates to landscape, the game straightens out without restarting the battle.
- From the lobby, open **Operations → Start playtest**. Select a numbered pad, deploy Kestrel for 3 supply, then launch a wave. Deploy more chibis as supply comes in. Stop all three waves and keep the beacon alive.
- The other missions remain locked. The roster and settings persist locally and don't contact a server.

## Rigs
Kestrel's lobby portrait is a custom layered 2D Three.js rig, not a Live2D Cubism model. It combines a torso, open eye head, closed eye head, and deforming scarf drawn as separate textures. It breathes and responds subtly to the pointer; Settings → Ambient motion pauses that animation.
The chibi gameplay actor is another rig made from nine generated parts. Legs and arms have separate pivot points, and the radio effect starts at the radio's animated position. Canvas 2D fallbacks use the same parts and gameplay on devices without WebGL2.
See artifacts/rig-asset-index.json and artifacts/landscape-brief.md for naming, placement and plan. Existing first-generation backdrop, icons and roster art are retained.

## Run and test
Node.js 22+; `npm ci`; `npm run dev` (port 5188). `npm run build` creates the static `dist/` folder. `npm run test:unit` runs simulation tests. `npm test` runs browser QA against `ARK_TEST_URL`; see tests/LANDSCAPE-QA.md for details.

## iPhone
The compact landscape layout fits Safari’s visible viewport and respects the notch and home-indicator safe areas. Menus use smaller headings, icons, and spacing while keeping full-size touch controls. The game can display sideways even when iOS leaves the browser upright. It does not rotate Safari’s toolbar or change the iPhone’s system orientation settings.

The game page itself does not scroll. An unusually short or zoomed dialog can scroll its reading area without moving the lobby. Pinch zoom and Safari’s own system gestures are still available. For a standalone window, open the site in Safari and use **Share → Add to Home Screen**. This does not install it for offline play or override iOS rotation settings.
