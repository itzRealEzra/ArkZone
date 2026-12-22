# Tidewatch Division: lobby cast

The four lobby characters belong to one coastal watch, not four separate factions. Their roles describe life at the station; selecting one opens a dossier, not a combat deployment.

| Atlas cell | Callsign | Read at portrait size | Station detail |
| --- | --- | --- | --- |
| Top left | TW-01 Kestrel, scout | Blue bob, gold eyes, rust scarf | Knots a scarf around the last safe rail on the breakwater. |
| Top right | TW-02 Rook, medic | Silver hair, green eyes, glasses | Knows each watch member by their knock. |
| Bottom left | TW-03 Vesper, guardian | Umber skin, purple braids | Feels changes in the tide through the floodgate wheel. |
| Bottom right | TW-04 Mira, signal specialist | Cropped rose hair | Keeps a pitch log of the harbor bells. |

`src/roster.js` provides the shared dossier copy and atlas coordinates for `assets/roster-icons.webp`. Use square portrait frames to preserve the intended crop. Keep the callsign visible in text rather than relying on hair color or the portrait alone.
