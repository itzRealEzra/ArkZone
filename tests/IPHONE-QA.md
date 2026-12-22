# iPhone landscape fit QA

Archived gameplay-era test notes. For the current background-only web release, use [WEB-SHELL-QA.md](WEB-SHELL-QA.md).

The iPhone-width browser test runs against a served production build:

```sh
ARK_TEST_URL=http://127.0.0.1:4173/ CHROMIUM_EXECUTABLE_PATH=/path/to/chromium node tests/iphone-fit.cjs
```

Set `ARK_TEST_IPHONE_NATIVE=1` to exercise WebGL2 via ANGLE SwiftShader instead of forcing the Canvas 2D fallback. Both modes use Chromium with touch enabled, DPR 2, and either 844×390, 812×375, 667×375, or 568×320 CSS pixels. The two cutout-device profiles override CSS variables for 47/44 px left and right insets and a 21 px home-indicator bottom inset. The non-cutout profiles use zero safe-area overrides. An extra 844×366 case approximates a reduction in usable height while browser chrome is visible. DPR, touch, and safe-area simulation are not evidence for native iOS Safari navigation bars, GPU throughput, or OS gesture recognition.

The test rejects root overflow or movement at the document, body, and app levels, before and after actual CDP touch swipes and wheel gestures. It audits safe-area fit and pointer hit testing; an internally scrollable dialog remains allowed, but parent scrolling is prohibited. It checks portrait-to-landscape without a reload, both the Close and Start Playtest buttons, touch deployment and active battle, exit, History API calls and real browser Back to a previous page. The default evidence goes to `tests/iphone-evidence/`; use `ARK_TEST_EVIDENCE` to redirect it. `ARK_TEST_PROFILES` supports comma-separated profile keys from the console output.

## Canvas 2D production result

All four viewports passed (18 check groups) against the built site served under `/ArkZone/`. No app/network errors or History API writes; Browser Back reaches the previous page. On the smallest profile, the lobby, Operations CTA/Close, battle title/status/actions, and all deployment pads are readable in the full active screenshot. Reports: `iphone-evidence/iphone-results.json`; screenshot example: `iphone-evidence/568x320-battle-active.png`.

## WebGL2 production result

The full matrix also passed with the SwiftShader WebGL2-capable runner (18 groups), including numeric bounding rectangles for battle heading, status, footer and actions. Result: `iphone-evidence/native/iphone-results.json`. A focused renderer assertion additionally requires the live battle and lobby canvas to report `threejs`, rather than silently falling back, at 844×390 and 568×320.

## Earlier portrait-gate and smaller mobile UI result

After adding the portrait gate and scaling down the mobile lobby, dialog and battle visuals, all four Canvas 2D device profiles passed again (18 groups), with the same 44×44 CSS px minimum for every tested actual touch button. The notch profile rotated from the required portrait gate to landscape; the smallest profile entered active play without clipping heading, meters or bottom actions. Evidence: `iphone-evidence/landscape-lock/iphone-results.json`, plus `568x320-lobby.png`, `568x320-operations.png` and `568x320-battle-active.png` in that folder. This predated the current sideways game mode. Current browser coverage is in `ORIENTATION-QA.md`.
