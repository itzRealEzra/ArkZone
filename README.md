# ArkZone

ArkZone is a landscape-first tower defense game. [Play on GitHub Pages](https://itzrealezra.github.io/ArkZone/).

Choose **Play**, select your squad, then pick Lantern Quay or Twin Sluices and a difficulty. During battle, select an operator, tap or click clear ground to preview its attack range, then confirm **Deploy**. Start each wave when ready. Tap a deployed operator to inspect it or retreat. Hold the relay and stop Harbormaw before it reaches the gate.

The animated Tidewatch lobby uses layered Three.js art with a Canvas 2D fallback. Phones keep a landscape game layout inside the page, including when the browser is upright. This is not a Live2D Cubism model.

## Develop locally

Use Node.js 22+ and run `npm ci`, then `npm run dev`. Run `npm run build` to produce a static `dist/` folder. GitHub Pages serves the checked-in static release from `main:/docs`.
