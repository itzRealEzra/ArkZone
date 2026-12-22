# ArkZone

ArkZone is an original landscape-first tower defense project. The current web lobby shows the harbor scene with no visible text, navigation, panels or controls.

## Web lobby
- The lobby rotates within an upright browser and stays upright in a landscape browser. This does not rotate the browser toolbar or change the device orientation setting.
- Phone safe areas are respected and the page does not scroll. The future Back icon is not part of this build.
- Battle and menu prototypes are kept in source, not exposed or loaded by this lobby.

## Character
The future character area has no placeholder character or animation. The earlier layered Three.js portrait is not Live2D Cubism. A new original character will use a separately rigged Cubism model, including the exported `.moc3`, `.model3.json` and texture atlas, with a licensed Cubism Web runtime. The battle prototype remains Three.js.

## Run and test
Node.js 22+: `npm ci`, then `npm run dev`. `npm run build` builds the static site in `dist/`. `npm test` runs current browser QA against `ARK_TEST_URL`; see `tests/WEB-SHELL-QA.md`. `npm run test:unit` checks the retained battle simulation.
