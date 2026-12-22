# ArkZone

ArkZone is a landscape-first tower-defense game. [Play on GitHub Pages](https://itzrealezra.github.io/ArkZone/).

Choose **Play**, assemble your squad, and select a map and difficulty. The lane chart shows routes and blocked terrain. Select an operator, tap or click clear ground to preview the full circular range, then confirm **Deploy**. Tap a deployed ally to inspect or retreat. The intel strip previews incoming waves. **Pause** stops the battle clock, and **1× / 2×** changes its speed.

Operators face the current target. Breakwater cuts with a close sweep; Far Lantern fires a precise tracer and can charge **Keelmark** for a brief damage boost; Thread Ferry links to its target and marks enemies it actually slows. Protect the relay across four waves and stop Harbormaw before it reaches the gate.

The animated Tidewatch lobby uses Three.js with Canvas 2D and static fallbacks. The game adapts to desktop and keeps a landscape game frame with phone safe areas, including in upright browsers; it does not rotate the browser itself. This is not a Live2D Cubism model.

## Develop locally

Use Node.js 22+. Run `npm ci`, then `npm run dev`. Run `npm test` for model and combat tests. Run `npm run build`, then `npm run test:build` for static build checks. GitHub Pages serves the checked-in build from `main:/docs`.
