# Landscape gate QA

Run the orientation smoke test against an isolated production build:
```sh
ARK_TEST_URL=http://127.0.0.1:4173/ CHROMIUM_EXECUTABLE_PATH=/path/to/chromium node tests/landscape-lock.cjs
```

The browser uses real Chromium touch events and viewport transitions, with WebGL disabled to exercise the cloud-compatible Canvas 2D path. It checks 390×844 ↔ 844×390 and 320×568 ↔ 568×320. The notch-size landscape uses simulated 47 px left/right safe insets and 21 px bottom. `ARK_TEST_PROFILES=notch` or `compact` selects one; `ARK_TEST_EVIDENCE` overrides the default `tests/orientation-evidence/` location.

The assertions cover the non-dismissible initial portrait gate, native modal focus scope, real tap and keyboard Escape blocking, stable page after repeated swipe and wheel input, landscape unlock without reload, exact Operations CTA focus restored on rotate, deployed-unit/round/supply preservation while portrait during a live wave for over 4.5 seconds, meaningful gameplay progress after rotating back, clean Exit, and absence of History API writes, script errors, and missing assets. The test captures screenshots and source fingerprint. This is a web-app rotation gate check, not a claim that a regular browser tab can force iOS, hardware, or operating-system orientation.
