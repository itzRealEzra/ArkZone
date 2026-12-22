# ArkZone

ArkZone is a landscape-first tower-defense game. [Play on GitHub Pages](https://itzrealezra.github.io/ArkZone/).

Choose **Play**, assemble your squad, and select a map and difficulty. Before you launch a wave, the intel strip shows the incoming enemy count and the number of routes. In battle, select an operator and click or tap open ground to preview its circular range; **Deploy** confirms the position. Tap a deployed ally to inspect or retreat. **Pause** and **Resume** stop and restart the battle clock, and **1× / 2×** change its speed.

Deploy Far Lantern and select them during a wave to see **Keelmark**. It charges during active combat and briefly boosts Far Lantern's damage when triggered. Protect the relay across four waves and stop Harbormaw before it reaches the gate.

The animated Tidewatch lobby uses Three.js with Canvas 2D and static fallbacks. The game keeps a landscape layout within upright phone browsers; it does not rotate the browser itself. This is not a Cubism model.

## Develop locally

Use Node.js 22+. Run `npm ci`, then `npm run dev`. Run `npm test` for game rules and simulation checks. Run `npm run build`, then `npm run test:build` to check the static build. GitHub Pages serves the checked-in release from `main:/docs`.
