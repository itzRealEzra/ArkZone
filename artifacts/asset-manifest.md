# Generated art, ArkZone lobby v1

All four production illustration files were generated specifically for this lobby, then optimized to local WebP. No stock or franchise art is used. Buttons are semantic HTML, and labels/line accents are typography and layout, not downloaded assets.

| File | Contents |
| --- | --- |
| public/assets/lobby-bg.webp | Breakwater Station command room, rainy harbor and night skyline |
| public/assets/operator.webp | Full-body original chibi scout Kestrel, transparent cutout |
| public/assets/roster-icons.webp | 2×2 original portraits: Kestrel, Rook, Vesper, Mira, in row-major order |
| public/assets/ui-emblem.webp | Transparent 2×2 UI art: gateway emblem, compass, dossier cards, settings dial |

The references are visual direction only. The crew, insignia and setting were designed for ArkZone.

## File hashes

```text
96dcb5fdeb0078ecd98800912eb966acaf4ac98323ec842dd451f27f2e302f8b  public/assets/lobby-bg.webp
1e4ab9d32fb63d31209529a6c0d49dbe958e79055a8da214e1af2f0930bb7082  public/assets/operator.webp
526e452502b7ca4296d958496918c5519d3907c91bedf7f2c25ab729005d2606  public/assets/roster-icons.webp
1a66521dfaab144b12d0e959535d9b7a5c43d41f7758fea7febbe5e9608f307e  public/assets/ui-emblem.webp
```

## Landscape / Three.js release
- New generated environment: `public/assets/battle-bg.webp`, the Breakwater Training deck.
- Generated lobby component atlas supplied four separate optimized transparent assets: jacket/torso, open-eye head, closed-eye head, and scarf tail. No static lobby art is substituted while the animated rig is working. The previous full image remains as a load-error fallback.
- Generated gameplay component atlas supplied nine standalone transparent assets: head, body, scarf, both arms, both legs, radio and bag.
- All 13 extracted parts are listed with source-cell indices and optimized pixel sizes in `rig-asset-index.json`. All art is local. No external service is needed at runtime.
