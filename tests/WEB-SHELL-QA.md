# Background-only ArkZone web shell QA

This release contains the original illustrated Breakwater background and an empty character stage. It does not start the old pseudo-Live2D rig or show content, menu controls, labels, battles, or modal dialogs. The runtime keeps portrait device browsers playable as a rotated stage and conventional landscape browsers upright.

## Run the current release checks

Build and serve the production output, then run the release check in a separate shell:
```sh
npm run build
npm run preview
ARK_TEST_URL=http://127.0.0.1:4173/ CHROMIUM_EXECUTABLE_PATH=/path/to/chromium npm test
npm run test:unit
```
Use a trailing slash when testing a subdirectory deployment. `ARK_TEST_EVIDENCE` overrides the local screenshot and JSON directory; `ARK_TEST_PROFILES` chooses `desktop,iphone,compact-iphone`. Chromium can use a Playwright-installed browser if the executable path is not set. The smoke test uses the browser only against the served site; it does not publish anything.

## Result

All three Chromium profiles passed against a production build served under an isolated `/ArkZone/` subpath. The test verified desktop 1440×900 and 1280×800, iPhone-size 390×844 ↔ 844×390, and compact 320×568 ↔ 568×320. It checked the full physical frame bounds and rotation matrix, verified no visible copy, menu/header controls, fake character or hidden keyboard target, tried real CDP swipe and wheel inputs, and found no root scrolling, unexpected old art requests, script/resource errors, reload, or history writes. The 1672×941 original background decoded and the screenshot showed nonuniform art. The test saves eight captures and `shell-results.json` under `tests/orientation-evidence/clean-shell/` by default. Touch profiles are Chromium emulation, not native iOS Safari.

The historical battle browser suites remain for past builds and are not the web-shell release gate. The preserved battle-model unit tests passed 7/7 independently even though battles are no longer started by the web shell.
