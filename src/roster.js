/** Portraits are painted as a 2×2 contact sheet; keep this row-major order. */
export const ROSTER = Object.freeze([
  {
    id: 'kestrel', name: 'Kestrel', role: 'Scout', code: 'TW-01',
    description: 'Kestrel walks the breakwater before dawn. A rust-colored scarf tied to the last safe railing tells the next patrol exactly where to turn back.'
  },
  {
    id: 'rook', name: 'Rook', role: 'Medic', code: 'TW-02',
    description: 'Rook keeps the pier infirmary light on through every fog watch. He can name each crew member by the knock they use at his door.'
  },
  {
    id: 'vesper', name: 'Vesper', role: 'Guardian', code: 'TW-03',
    description: 'Vesper minds the floodgate. At shift change she puts a hand on the old iron wheel; a shiver in its spokes tells her when the tide has turned.'
  },
  {
    id: 'mira', name: 'Mira', role: 'Signal Specialist', code: 'TW-04',
    description: 'Mira runs the signal loft above the ferry steps. Her logbook lists every harbor bell by pitch, including the one that still rings half a note flat.'
  }
].map(Object.freeze));

export const ROSTER_ATLAS_URL = './assets/roster-icons.webp';
const positions = ['0% 0%', '100% 0%', '0% 100%', '100% 100%'];

/** Use on square decorative portraits with an adjacent visible name. */
export function rosterSpriteStyle(id) {
  const position = ROSTER.findIndex(person => person.id === id);
  if (position === -1) return '';
  return `background-image:url('${ROSTER_ATLAS_URL}');background-size:200% 200%;background-position:${positions[position]};background-repeat:no-repeat`;
}
