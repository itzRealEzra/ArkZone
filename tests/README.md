# ArkZone test suites

- Current background-only web release: [WEB-SHELL-QA.md](WEB-SHELL-QA.md). Run `npm test` against a served build.
- Battle simulation source regression: `npm run test:unit`. This does not start the web shell.
- The menus, simulated battles, orientation gate, and rig described below were verified against historical builds. Do not use those UI expectations as the active release check.

# Lobby smoke test

`lobby-smoke.cjs` opens the assembled lobby in real, headless Chromium in two fresh browser contexts: a 1440×900 desktop and a touch-enabled phone viewport that starts at 390×844, verifies the sideways lobby, and rechecks normal landscape. This is Chromium portrait emulation, not a native iOS Safari test.

1. Start the ArkZone Vite server or serve its built output over HTTP.
2. Use a Node environment with the `playwright` package available to `require()` and a Chromium binary installed. This test prefers `CHROMIUM_EXECUTABLE_PATH`, then the Linux system Chromium if present, then Playwright’s bundled browser.
3. Run `node tests/lobby-smoke.cjs`. The server defaults to `http://127.0.0.1:5188/`; set `ARK_TEST_URL` for another origin or project base path (include the trailing slash on directory URLs).

Each run saves screenshots and machine-readable results in `tests/evidence/` unless `ARK_TEST_EVIDENCE` specifies a different directory. It exits nonzero if either layout fails. The cases cover WebP decoding, visible heading, viewport geometry and target hit testing, click/touch and keyboard dismissal, operator roster and dossiers, saved settings, navigation, and application/resource errors. It doesn't create an external service, publish the lobby, or exercise combat.

## Verified production run

Both profiles passed all eight check groups against an isolated local production build using Chromium 158. All four generated WebPs decoded; the corrected HUD sprite resolved without an extra `assets/` directory. The phone screenshot shows the entire hero, operations action, dossier link and navigation together. The results and six screenshots are in `evidence/`; the temporary loopback URL in the JSON belongs only to that test run.
