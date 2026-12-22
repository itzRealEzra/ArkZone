# Forced landscape website QA

Run an isolated production build, serve the built output over HTTP, and point the touch smoke suite at that build:
```sh
ARK_TEST_URL=http://127.0.0.1:4173/ CHROMIUM_EXECUTABLE_PATH=/path/to/chromium node tests/forced-landscape.cjs
```

The suite covers 390×844 and 320×568 mobile portrait, matched 844×390 and 568×320 landscape, then ordinary desktop landscape. It confirms that the browser viewport itself stays portrait while the app and its modal controls are rendered sideways, and that actual touch hits land on the visible Operations, dossier, pad, Deploy, Launch, and Exit controls. It checks safe insets, root scroll, the modal/CTA focus on physical viewport flips, active battle progress without resetting, and 44 CSS px minimum touch regions outside desktop.

The default run disables WebGL to exercise the browser-compatible Canvas 2D renderer. Set `ARK_TEST_NATIVE=1` for SwiftShader-backed Chromium WebGL, `ARK_TEST_PROFILES=notch,compact,desktop` to select a subset, and `ARK_TEST_EVIDENCE` to save screenshots/JSON elsewhere. Proof stays local under `tests/orientation-evidence/forced-landscape/` unless overridden. This is desktop Chromium emulation, not a test of Safari browser chrome or native screen lock. The game never forces device orientation.
