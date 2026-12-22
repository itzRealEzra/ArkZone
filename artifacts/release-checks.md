# ArkZone lobby v1 — verification

- Manual cloud Chrome: launched the lobby, opened Operations, switched to Rook in Operators, toggled contrast, closed with Escape, and opened Journal. The temporary cloud tab was closed afterward.
- Built production with Vite. Headless Chromium 158 desktop (1440×900) and phone touch emulation (390×844): 16/16 grouped checks passed. All art decodes, each navigation route works, the four dossiers open, settings persist, Escape restores focus, and no runtime or network errors were observed. This is emulation, not a physical iPhone test.
- QA found a doubled asset path for two production sprites and an unsupported icon glyph. Both were fixed and retested.
- Scope is lobby only. No combat level, progression, backend or monetization was built.

## iPhone landscape release

- Layout: fixed visible viewport, left/right/top/bottom safe-area padding, adaptive board grid with the original 16:9 coordinates, bounded modal reading if needed, no page scrolling or history manipulation. Touch controls remain reachable.
- Chromium: 844×390, 812×375, 667×375, and 568×320 checked using simulated safe areas and touch. Native WebGL and canvas fallback verified. Portrait rotates into landscape; page gestures don't move the app.
- Linux Playwright WebKit/WPE at simulated DPR 2: two fresh passes on index-DMpIgB3J.js / index-DSjSmZCs.css. Lobby backing dimensions remain proportional after portrait-to-landscape; active battle remains visible after resizing. Not a physical iPhone/Safari chrome or OS gesture test.
- iOS Safari can still control system/browser Back. ArkZone isn't pinning history; it uses tap-driven internal navigation. Add to Home Screen is available for an optional standalone view, not an offline app.

Public release: https://itzrealezra.github.io/ArkZone/ from main:/docs in https://github.com/itzRealEzra/ArkZone. Live index, JS and CSS SHA-256s were verified against the tested release.

## Landscape-only and compact iPhone update

- Portrait now opens a non-dismissible rotation screen, and live battles pause and resume in place. The web app cannot override the device's Rotation Lock.
- Compact landscape phone styles reduce the visual size of lobby, battle, and dialog chrome without reducing core 44 px touch targets. The battle retains its 16:9 playfield; at 568×320 the usable arena is 391×220.
- Manual cloud browser: opened the lobby, entered Operations, and reached Breakwater Training. Seven simulation unit tests passed. Headless Chromium and WebKit exercised rotation and resume; no physical iPhone was used.

## Forced landscape web candidate

- The page draws the full game sideways in a portrait viewport and uses normal orientation in a landscape viewport. It does not touch browser chrome or operating system orientation. Open dialogs retain native focus behavior.
- Tested the production entry at phone-size viewports in Chromium and Linux WebKit, with Three.js and Canvas 2D paths. Taps reach rotated menus and battle controls, battles stay live through rotation, and the page does not scroll. The smallest phone profile keeps 44 px controls. Physical iPhone Safari was not tested.

## Clean lobby preview

- Removed visible HUD, labels, menus, prototype buttons, and the old Three.js portrait from the active web entry. The background and forced landscape remain; the empty staging area has no interaction. The battle code remains in source, but this lobby cannot launch it.
- Production checks passed at desktop, iPhone-sized portrait forced landscape, and normal landscape in Chromium and Linux WebKit. Backdrop paints, touch-sized viewports stay fixed, Tab finds no hidden game controls, and the build has no script errors. All seven retained battle simulation tests pass. No physical iPhone was tested.
