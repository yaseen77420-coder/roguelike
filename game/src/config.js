// When the Mountain Calls — every tuning number and colour in one place.
// DOM-free: safe to import in Node or the browser. All map glyphs are single
// ASCII characters so the pass reads at a glance.

export const COLS = 43;
export const ROWS = 25;
export const CELL = 20;
export const PANEL_W = 400;
export const WIDTH = 1280;
export const HEIGHT = 800;

// Map glyphs (single ASCII characters):
// '#' rock wall (impassable)   '.' trail (walkable)   'T' pine (impassable)
// '^' scree (walkable)         '~' stream (walkable)   'C' chasm (needs rope)
// 'I' ice (needs crampons)     'G' glacier (drains HP without cloak)
// 'K' dark stretch (needs torch) 'H' shrine  'D' den  '!' clue stone
// '*' objective                'g' gear spot  'o' rockfall (impassable)
// '+' pass gate (walkable)     '@' the adventurer (drawn, not stored in grid)

export const PALETTE = {
  backdrop: '#0d1117',
  panel: '#161b22',
  text: '#e6edf3',
  muted: '#8b949e',
  '#': '#3d4451', // rock wall
  '.': '#9aa5b1', // trail
  T: '#2ea043', // pine
  '^': '#b09a6a', // scree
  '~': '#58a6ff', // stream
  C: '#d29922', // chasm
  I: '#a5d6ff', // ice
  G: '#79c0ff', // glacier
  K: '#7d8590', // dark stretch
  H: '#d2a8ff', // shrine
  D: '#f778ba', // den
  '!': '#f2cc60', // clue stone
  '*': '#ffd700', // objective
  g: '#56d364', // gear spot
  o: '#6e7681', // rockfall
  '+': '#e3b341', // pass gate
  '@': '#ffffff', // the adventurer
};

export const REGION_NAMES = [
  'Trailhead',
  'Pinewood',
  'Scree Slope',
  'Mist Hollow',
  'Old Shrine',
  'Goat Trail',
  'Glacier',
  'Crag',
  'The Peak',
];

export const PLAYER_START_HP = 10;
export const TORCH_USES = 3;
export const HERB_HEAL = 4;

export const QUESTS = [
  {
    id: 'relic',
    title: 'Recover the Relic',
    brief: 'Climb to the far peak, take the Sun Relic from its cairn, and carry it back to the Trailhead.',
  },
  {
    id: 'curse',
    title: 'Break the Curse',
    brief: 'Find the cursed bell at the far peak and shatter it with the iron blade, then return to the Trailhead.',
  },
  {
    id: 'beast',
    title: 'Drive Out the Beast',
    brief: 'Slay the mountain beast in its den at the far peak, then return to the Trailhead.',
  },
];
