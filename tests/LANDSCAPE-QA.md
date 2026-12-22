# ArkZone landscape playtest QA

Archived gameplay-era test notes. For the current background-only web release, use [WEB-SHELL-QA.md](WEB-SHELL-QA.md).

Run `node --test tests/battle-simulation.test.mjs` for deterministic simulation coverage. It exercises invalid/duplicate deploys, supply deduction, defeat, reset, and a legal three-wave win at three frame deltas.

For a browser pass, build the game first and serve the output locally, then run:
```sh
ARK_TEST_URL=http://127.0.0.1:4173/ CHROMIUM_EXECUTABLE_PATH=/path/to/chromium node tests/landscape-playtest.cjs
```

The browser suite tests 1440×900 desktop and 844×390 touch landscape against WebGL2, 740×360 touch landscape with WebGL disabled, and 390×844 portrait with a sideways lobby before the viewport turns to landscape. A comma-separated `ARK_TEST_PROFILES` selects profiles: `desktop-native,phone-native,compact-fallback,portrait-fallback`. For full coverage leave it unset. The WebGL variants use ANGLE SwiftShader; the Canvas 2D variants intentionally disable WebGL to test the other code path. Neither is a native iOS/Safari certification nor a hardware benchmark. Evidence is in `tests/landscape-evidence/` (override with `ARK_TEST_EVIDENCE`). The suite does not publish a site or depend on an external service.

Evidence includes initial layout and hit-testing data, rig motion from two unpaused screenshots, actual texture requests/decodes, a deployment pixel difference, active-wave frames, restart and return navigation, and browser/network errors. No production test hooks are used to bypass player controls. The art is animated, so no fixed golden-pixel baseline is shipped for this v2 prototype; image variation and human review are complementary.

## Findings and compact retest

The first production run identified a 2.17 px bottom clipping defect where the 44 px deployment controls extended beyond both mobile landscape viewports. After the compact battle field height budget was tightened, a production `/ArkZone/` subpath retest passed both profiles with exactly 5 px below the lowest battle control and no horizontal or vertical page overflow. Native Chromium reported WebGL2 through ANGLE SwiftShader; the forced fallback rendered both lobby and battlefield with Canvas 2D.

The static hero, active stage, and rig frame pairs were reviewed visually. The lobby character’s face and scarf stay registered to the torso. The small combat cutout sits on the pad with readable placement in both renderers. Portrait guidance asks the player to rotate without forcing orientation; Keep portrait returns pointer access. Suggested release screenshots: `landscape-evidence/compact-retest/phone-native-lobby.png` and `landscape-evidence/compact-retest/phone-native-battle-active.png`.

## Consolidated final production run

All four browser profiles passed: desktop WebGL2 (8 groups), touch 844×390 WebGL2 (7), touch 740×360 Canvas 2D (7), and portrait Canvas 2D (5), with no browser errors, failed resources or console warnings. The desktop input sequence reached wave 3 with two defenders, recorded defeat, retried successfully, and returned to the lobby. The automated simulation separately won all three waves with timely deployment and confirmed the loss path. The final result is `landscape-evidence/landscape-results.json`, fingerprint `0d4159ff9b04c0f8dd3e98a64d7d4ed2f9d367b54d2c6557dd169c9f976a3368`. Matching current screenshots are directly in `landscape-evidence/`. Vite's minified JS bundle (including Three.js) is about 545 kB, about 145 kB gzipped; this triggered Vite's advisory, not a build failure.
