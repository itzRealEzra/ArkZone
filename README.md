# ArkZone

ArkZone is a landscape-first tower-defense game. [Play on GitHub Pages](https://itzrealezra.github.io/ArkZone/).

## Lobby and roster

**Operators** shows the three starter operators you own: Breakwater Guard, Far Lantern Sharpshooter, and Thread Ferry Controller. Select one and choose **Set as lobby operator** to change the animated lobby portrait. This choice is saved in this browser and does not change your battle squad. The same operators and costumes appear as chibi units in battle. The lobby uses Three.js with a Canvas 2D fallback; it does not require Live2D Cubism.

## Battle

Choose **Play**, assemble your squad, and pick a map and difficulty. Select an operator, click or tap clear ground to pin a preview of its circular attack range, and click or tap the preview again to deploy. Clicking a different location moves the preview without spending deployment points. On a keyboard, move with the arrow keys, then use Enter twice; Escape cancels.

Waves start automatically after a 12-second setup period and a 7-second break between waves. **Pause** stops both countdowns and battle time; **1× / 2×** changes the game speed. Tap a deployed ally to inspect or retreat. Protect the relay over four waves, and stop Harbormaw before it reaches the gate.

Operators turn toward their targets and animate distinct attacks: Breakwater lunges into a close sweep, Far Lantern braces against a pulse and can charge **Keelmark**, and Thread Ferry channels energy to targets it actually slows. The world remains landscape and uses phone safe areas; it does not rotate the browser itself.

## Develop locally

Use Node.js 22+. Run `npm ci`, then `npm run dev`. Run `npm test` for game and interaction-model tests. Run `npm run build`, then `npm run test:build` for static build checks. GitHub Pages serves the checked-in build from `main:/docs`.
