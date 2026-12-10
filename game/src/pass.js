// When the Mountain Calls — seeded pass generation. DOM-free.
// Builds the map by carving: solid rock, one room per region, corridors
// between adjacent regions, then terrain, gear, beasts, clue and objective.
// Invariants: the whole map is connected ignoring gear gates; the objective,
// clue, every gear item and every beast sits on a walkable tile; the start is
// on a walkable tile in region 1; the objective is in region 8 or 9.

import { COLS, ROWS, REGION_NAMES } from './config.js';
import { createRandom } from './random.js';
import { pickQuest, clueTextFor } from './quests.js';

const WALKABLE = new Set(['.', '^', '~', 'G', 'H', '+']);
const BEAST_NAMES = ['Snow Leopard', 'Grey Wolf', 'Rock Goat', 'Raven', 'Marmot', 'Golden Eagle'];

function key(x, y) { return x + ',' + y; }

export function generatePass(rng, seed) {
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill('#'));
  const set = (x, y, ch) => { grid[y][x] = ch; };
  const at = (x, y) => grid[y][x];

  // --- 3x3 regions partitioning the grid (row-major, index 0..8) ---
  const regions = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      regions.push({
        name: REGION_NAMES[r * 3 + c],
        x0: Math.floor((c * COLS) / 3),
        y0: Math.floor((r * ROWS) / 3),
        x1: Math.floor(((c + 1) * COLS) / 3) - 1,
        y1: Math.floor(((r + 1) * ROWS) / 3) - 1,
      });
    }
  }

  // --- one room per region ---
  const rooms = regions.map((reg) => {
    const rx0 = reg.x0 + 1 + Math.floor(rng() * 2);
    const ry0 = reg.y0 + 1 + Math.floor(rng() * 2);
    const rx1 = reg.x1 - 1 - Math.floor(rng() * 2);
    const ry1 = reg.y1 - 1 - Math.floor(rng() * 2);
    for (let y = ry0; y <= ry1; y++) for (let x = rx0; x <= rx1; x++) set(x, y, '.');
    return { x0: rx0, y0: ry0, x1: rx1, y1: ry1 };
  });

  // --- corridors between adjacent regions (horizontal and vertical) ---
  const corridor = new Set();
  const carveH = (y, x0, x1) => {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
      if (at(x, y) !== '.') set(x, y, '.');
      corridor.add(key(x, y));
    }
  };
  const carveV = (x, y0, y1) => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      if (at(x, y) !== '.') set(x, y, '.');
      corridor.add(key(x, y));
    }
  };
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const i = r * 3 + c;
      if (c < 2) {
        const y = rooms[i].y0 + Math.floor(rng() * (rooms[i].y1 - rooms[i].y0 + 1));
        carveH(y, rooms[i].x1, rooms[i + 1].x0);
        set(regions[i].x1, y, '+'); // pass gate on the region boundary
      }
      if (r < 2) {
        const x = rooms[i].x0 + Math.floor(rng() * (rooms[i].x1 - rooms[i].x0 + 1));
        carveV(x, rooms[i].y1, rooms[i + 3].y0);
        set(x, regions[i].y1, '+');
      }
    }
  }

  // --- scatter terrain over room floors (never on 1-wide corridors, so a
  // gated tile can never be the only way through without its gear nearby) ---
  for (let i = 0; i < 9; i++) {
    const reg = regions[i];
    for (let y = reg.y0; y <= reg.y1; y++) {
      for (let x = reg.x0; x <= reg.x1; x++) {
        if (at(x, y) !== '.' || corridor.has(key(x, y))) continue;
        const roll = rng();
        if (i === 2 && roll < 0.28) set(x, y, '^'); // Scree Slope
        else if (i === 6 && roll < 0.22) set(x, y, 'G'); // Glacier drains HP
        else if (i === 6 && roll < 0.30) set(x, y, 'I'); // ice, needs crampons
        else if (i === 3 && roll < 0.12) set(x, y, 'K'); // Mist Hollow dark
        else if (i === 5 && roll < 0.08) set(x, y, 'C'); // Goat Trail chasm
        else if (i === 7 && roll < 0.08) set(x, y, 'I'); // Crag ice
        else if (roll < 0.06) set(x, y, '^');
      }
    }
  }
  // a winding stream through Mist Hollow
  {
    let sx = regions[3].x0 + 2 + Math.floor(rng() * 6);
    let sy = regions[3].y0 + 1;
    for (let n = 0; n < 6 && sy <= regions[3].y1 - 1; n++, sy++) {
      if (at(sx, sy) === '.') set(sx, sy, '~');
      sx += Math.floor(rng() * 3) - 1;
      sx = Math.max(regions[3].x0 + 1, Math.min(regions[3].x1 - 1, sx));
    }
  }
  // pines: decorative impassable trees on rock beside the trail
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (at(x, y) !== '#') continue;
      const nearTrail = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => WALKABLE.has(at(x + dx, y + dy)));
      if (nearTrail && rng() < 0.22) set(x, y, 'T');
    }
  }

  const quest = pickQuest(seed);
  const taken = new Set(); // occupied "x,y" keys for placed features

  function randomWalkable(regionIdx, avoidGateTiles = true) {
    const reg = regions[regionIdx];
    for (let tries = 0; tries < 400; tries++) {
      const x = reg.x0 + 1 + Math.floor(rng() * (reg.x1 - reg.x0 - 1));
      const y = reg.y0 + 1 + Math.floor(rng() * (reg.y1 - reg.y0 - 1));
      const ch = at(x, y);
      if (!WALKABLE.has(ch)) continue;
      if (avoidGateTiles && (ch === 'G')) continue;
      if (taken.has(key(x, y))) continue;
      taken.add(key(x, y));
      return { x, y };
    }
    // fallback: first walkable tile in the region
    for (let y = reg.y0; y <= reg.y1; y++) {
      for (let x = reg.x0; x <= reg.x1; x++) {
        if (WALKABLE.has(at(x, y)) && !taken.has(key(x, y))) {
          taken.add(key(x, y));
          return { x, y };
        }
      }
    }
    return { x: rooms[regionIdx].x0, y: rooms[regionIdx].y0 };
  }

  // --- start: a walkable tile in region 1 (Trailhead) ---
  const start = randomWalkable(0);

  // --- objective: far region 8 or 9 (index 7 or 8) ---
  const objRegion = 7 + Math.floor(rng() * 2);
  const objPos = randomWalkable(objRegion);
  const kind = quest.id === 'relic' ? 'relic' : quest.id === 'curse' ? 'bell' : 'den';
  set(objPos.x, objPos.y, '*');
  const objective = { x: objPos.x, y: objPos.y, kind };

  // --- clue stone: a mid-pass region, always telling the truth ---
  const clueRegion = 2 + Math.floor(rng() * 4); // regions 3..6
  const cluePos = randomWalkable(clueRegion);
  set(cluePos.x, cluePos.y, '!');
  const clue = { x: cluePos.x, y: cluePos.y, text: clueTextFor(quest, regions[objRegion].name) };

  // --- shrines (decorative, walkable) ---
  for (const ri of [4, 1]) {
    const s = randomWalkable(ri);
    set(s.x, s.y, 'H');
  }

  // --- gear: each gating item is placed in an earlier region than the
  // terrain it opens, so the pass is always winnable ---
  const gearPlan = [
    { kind: 'torch', name: 'Torch', regions: [1, 2] },
    { kind: 'rope', name: 'Rope', regions: [1, 2] },
    { kind: 'crampons', name: 'Crampons', regions: [3, 4] },
    { kind: 'cloak', name: 'Storm Cloak', regions: [3, 4, 5] },
    { kind: 'blade', name: 'Iron Blade', regions: [4, 5, 6] },
    { kind: 'herb', name: 'Mountain Herb', regions: [2] },
    { kind: 'herb', name: 'Mountain Herb', regions: [5] },
  ];
  const gear = gearPlan.map((g) => {
    const ri = g.regions[Math.floor(rng() * g.regions.length)];
    const p = randomWalkable(ri);
    set(p.x, p.y, 'g');
    return { x: p.x, y: p.y, kind: g.kind, name: g.name };
  });

  // --- beasts: 3-5 ordinary, plus the den beast for the beast quest ---
  const beastCount = 3 + Math.floor(rng() * 3);
  const beasts = [];
  const names = [...BEAST_NAMES];
  for (let n = 0; n < beastCount; n++) {
    const ri = 2 + Math.floor(rng() * 7); // regions 3..9
    const p = randomWalkable(ri);
    const hp = 3 + Math.floor(rng() * 3);
    const name = names.splice(Math.floor(rng() * names.length), 1)[0];
    beasts.push({ x: p.x, y: p.y, hp, maxHp: hp, name, den: false });
  }
  if (quest.id === 'beast') {
    // the den beast guards the objective: put it on a 'D' tile beside '*'
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    let denPos = null;
    for (const [dx, dy] of dirs) {
      const x = objPos.x + dx, y = objPos.y + dy;
      if (x < 1 || y < 1 || x >= COLS - 1 || y >= ROWS - 1) continue;
      if (WALKABLE.has(at(x, y)) && !taken.has(key(x, y))) { denPos = { x, y }; break; }
    }
    if (!denPos) denPos = randomWalkable(objRegion);
    taken.add(key(denPos.x, denPos.y));
    set(denPos.x, denPos.y, 'D');
    beasts.push({ x: denPos.x, y: denPos.y, hp: 8, maxHp: 8, name: 'The Mountain Beast', den: true });
  }

  return {
    grid: grid.map((row) => row.join('')),
    regions,
    start,
    objective,
    clue,
    gear,
    beasts,
    quest,
  };
}

// Convenience: a fresh rng from a seed, for callers that only have the seed.
export function generatePassForSeed(seed) {
  return generatePass(createRandom(seed), seed);
}
