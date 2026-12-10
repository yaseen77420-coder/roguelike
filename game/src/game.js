// When the Mountain Calls — game state and rules. DOM-free.
// Every function mutates only the passed state and is deterministic given
// the seed: all randomness comes from state.rng, created in createGame.

import { COLS, ROWS, PLAYER_START_HP, TORCH_USES, HERB_HEAL } from './config.js';
import { createRandom } from './random.js';
import { generatePass } from './pass.js';
import { questDoneText } from './quests.js';

// Tiles that can ever be stood on. Gear gates (C/I/K) are passable only
// with the right gear; see walkable().
const GATED = { C: 'rope', I: 'crampons', K: 'torch' };

function log(state, msg) {
  state.log.push(msg);
  if (state.log.length > 6) state.log.shift();
}

export function createGame(seed) {
  const rng = createRandom(seed);
  const pass = generatePass(rng, seed);
  const state = {
    seed,
    quest: pass.quest,
    pass,
    player: { x: pass.start.x, y: pass.start.y, hp: PLAYER_START_HP, maxHp: PLAYER_START_HP },
    gear: { torch: false, rope: false, crampons: false, cloak: false, blade: false, herbs: 0, torchUses: 0 },
    flags: { clueFound: false, objectiveTaken: false, changed: false, won: false, dead: false, deathCause: null },
    turns: 0,
    regionsVisited: new Set([0]),
    log: [],
    pendingChoice: null,
    rng,
    glacierTurns: 0,
  };
  log(state, `Seed ${seed} — ${pass.quest.title}.`);
  log(state, pass.quest.brief);
  return state;
}

export function regionAt(state, x, y) {
  const regs = state.pass.regions;
  for (let i = 0; i < regs.length; i++) {
    const r = regs[i];
    if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return i;
  }
  return 0;
}

export function tileAt(state, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
  return state.pass.grid[y][x];
}

function setTile(state, x, y, ch) {
  const row = state.pass.grid[y];
  state.pass.grid[y] = row.slice(0, x) + ch + row.slice(x + 1);
}

/** True when (x, y) can be entered with the given gear (or the state's). */
export function walkable(state, x, y, gear = state.gear) {
  const t = tileAt(state, x, y);
  if (t === '#' || t === 'T' || t === 'o') return false;
  if (t === 'C') return !!gear.rope;
  if (t === 'I') return !!gear.crampons;
  if (t === 'K') return !!gear.torch && gear.torchUses > 0;
  return true;
}

function beastAt(state, x, y) {
  return state.pass.beasts.find((b) => b.x === x && b.y === y) || null;
}

function adjacentBeast(state) {
  return state.pass.beasts.find(
    (b) => Math.abs(b.x - state.player.x) <= 1 && Math.abs(b.y - state.player.y) <= 1,
  ) || null;
}

function checkDeath(state, cause) {
  if (state.player.hp <= 0 && !state.flags.dead) {
    state.flags.dead = true;
    state.flags.deathCause = cause;
    log(state, outcomeText(state));
  }
}

/** One spent turn: glacier cold bites every 3rd turn on 'G' without a cloak. */
function endTurn(state) {
  state.turns += 1;
  if (tileAt(state, state.player.x, state.player.y) === 'G' && !state.gear.cloak) {
    state.glacierTurns += 1;
    if (state.glacierTurns % 3 === 0) {
      state.player.hp -= 1;
      log(state, 'The glacier cold bites you (-1 HP).');
      checkDeath(state, 'Frozen on the glacier, cloakless in the cold.');
    }
  } else {
    state.glacierTurns = 0;
  }
}

function checkWin(state) {
  if (!state.flags.won && state.flags.objectiveTaken && regionAt(state, state.player.x, state.player.y) === 0) {
    state.flags.won = true;
    log(state, 'THE CALL IS ANSWERED — you stand at the Trailhead, the quest complete.');
  }
}

export function move(state, dx, dy) {
  if (state.flags.dead || state.flags.won) { log(state, 'The run is over.'); return false; }
  if (state.pendingChoice) { log(state, 'Face the beast first — attack, drive it off, or retreat.'); return false; }
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  const tile = tileAt(state, nx, ny);

  const beast = beastAt(state, nx, ny);
  if (beast) {
    state.pendingChoice = { kind: 'beast', beast };
    log(state, `A ${beast.name} bars the way! (a)ttack, (t)orch to drive it off, or (r)etreat.`);
    return false;
  }
  if (tile === '*' && state.quest.id === 'curse' && !state.gear.blade) {
    log(state, 'The cursed bell hangs here — you need the iron blade to shatter it.');
    return false;
  }
  if (!walkable(state, nx, ny)) {
    if (tile === '#') log(state, 'Solid rock blocks the way.');
    else if (tile === 'T') log(state, 'A pine blocks the way.');
    else if (tile === 'o') log(state, 'Rockfall blocks the way.');
    else if (tile === 'C') log(state, 'A chasm yawns ahead — you need a rope to cross.');
    else if (tile === 'I') log(state, 'Treacherous ice — you need crampons to cross.');
    else if (tile === 'K') log(state, 'Darkness ahead — you need a torch to enter.');
    else log(state, 'You cannot go that way.');
    return false;
  }

  state.player.x = nx;
  state.player.y = ny;
  endTurn(state);
  state.regionsVisited.add(regionAt(state, nx, ny));

  if (tile === '!') {
    state.flags.clueFound = true;
    log(state, state.pass.clue.text);
    setTile(state, nx, ny, '.');
  } else if (tile === 'g') {
    log(state, 'Something lies here — press (g) to take it.');
  } else if (tile === 'H') {
    log(state, 'An old shrine. The mountain is quiet here.');
  } else if (tile === '*') {
    if (state.quest.id === 'relic') {
      state.flags.objectiveTaken = true;
      setTile(state, nx, ny, '.');
      log(state, 'You lift the Sun Relic from its cairn!');
      log(state, questDoneText(state));
      triggerChange(state);
    } else if (state.quest.id === 'curse') {
      state.flags.objectiveTaken = true;
      setTile(state, nx, ny, '.');
      log(state, 'You shatter the cursed bell with the iron blade!');
      log(state, questDoneText(state));
      triggerChange(state);
    } else if (!state.flags.objectiveTaken) {
      log(state, "The beast's den — slay the beast first.");
    }
  }
  checkDeath(state, 'The mountain claims you.');
  checkWin(state);
  return true;
}

export function takeGear(state) {
  if (state.flags.dead || state.flags.won) return false;
  if (tileAt(state, state.player.x, state.player.y) !== 'g') {
    log(state, 'Nothing here to take.');
    return false;
  }
  const idx = state.pass.gear.findIndex((g) => g.x === state.player.x && g.y === state.player.y);
  if (idx === -1) { log(state, 'Nothing here to take.'); return false; }
  const item = state.pass.gear.splice(idx, 1)[0];
  if (item.kind === 'herb') state.gear.herbs += 1;
  else if (item.kind === 'torch') { state.gear.torch = true; state.gear.torchUses = TORCH_USES; }
  else state.gear[item.kind] = true;
  setTile(state, state.player.x, state.player.y, '.');
  endTurn(state);
  log(state, `You take the ${item.name}.`);
  checkDeath(state, 'The mountain claims you.');
  return true;
}

export function useTorch(state) {
  if (state.flags.dead || state.flags.won) return false;
  const pc = state.pendingChoice;
  if (!pc || pc.kind !== 'beast') { log(state, 'No beast to drive off.'); return false; }
  if (!state.gear.torch) { log(state, 'You carry no torch.'); return false; }
  if (state.gear.torchUses <= 0) { log(state, 'The torch is spent — no flame left.'); return false; }
  const beast = pc.beast;
  state.pass.beasts = state.pass.beasts.filter((b) => b !== beast);
  state.gear.torchUses -= 1;
  state.pendingChoice = null;
  endTurn(state);
  log(state, `You thrust the torch — the ${beast.name} flees into the dark! (${state.gear.torchUses} uses left)`);
  checkDeath(state, 'The mountain claims you.');
  return true;
}

export function attack(state) {
  if (state.flags.dead || state.flags.won) return false;
  const pc = state.pendingChoice;
  if (!pc || pc.kind !== 'beast') { log(state, 'Nothing to attack.'); return false; }
  const beast = pc.beast;
  if (beast.den && !state.gear.blade) {
    log(state, 'Your fists do nothing to its hide — you need the iron blade.');
    return false;
  }
  const dmg = 2 + Math.floor(state.rng() * 2); // 2-3
  beast.hp -= dmg;
  log(state, `You strike the ${beast.name} for ${dmg}.`);
  if (beast.hp <= 0) {
    state.pass.beasts = state.pass.beasts.filter((b) => b !== beast);
    state.pendingChoice = null;
    endTurn(state);
    log(state, `The ${beast.name} falls.`);
    if (beast.den) {
      state.flags.objectiveTaken = true;
      log(state, questDoneText(state));
      triggerChange(state);
    }
    checkDeath(state, 'The mountain claims you.');
    checkWin(state);
    return true;
  }
  const back = 1 + Math.floor(state.rng() * 2); // 1-2
  state.player.hp -= back;
  endTurn(state);
  log(state, `The ${beast.name} bites back for ${back}.`);
  checkDeath(state, `Slain by the ${beast.name}.`);
  return true;
}

export function retreat(state) {
  if (state.flags.dead || state.flags.won) return false;
  const pc = state.pendingChoice;
  if (!pc || pc.kind !== 'beast') { log(state, 'Nothing to retreat from.'); return false; }
  const beast = pc.beast;
  // step to the walkable neighbour farthest from the beast (toward the start)
  let best = null;
  let bestScore = -Infinity;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = state.player.x + dx;
    const y = state.player.y + dy;
    if (!walkable(state, x, y) || beastAt(state, x, y)) continue;
    const distBeast = Math.abs(x - beast.x) + Math.abs(y - beast.y);
    const distStart = Math.abs(x - state.pass.start.x) + Math.abs(y - state.pass.start.y);
    const score = distBeast * 10 - distStart;
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  if (!best) { log(state, 'No way to retreat!'); return false; }
  state.player.x = best.x;
  state.player.y = best.y;
  state.pendingChoice = null;
  endTurn(state);
  state.regionsVisited.add(regionAt(state, best.x, best.y));
  log(state, `You fall back from the ${beast.name}.`);
  checkDeath(state, 'The mountain claims you.');
  return true;
}

export function rest(state) {
  if (state.flags.dead || state.flags.won) return false;
  if (adjacentBeast(state)) { log(state, 'You cannot rest — a beast is too close.'); return false; }
  if (state.player.hp >= state.player.maxHp) { log(state, 'You are already at full strength.'); return false; }
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
  endTurn(state);
  log(state, 'You catch your breath (+1 HP).');
  checkDeath(state, 'The mountain claims you.');
  return true;
}

export function useHerb(state) {
  if (state.flags.dead || state.flags.won) return false;
  if (state.gear.herbs <= 0) { log(state, 'You carry no herbs.'); return false; }
  state.gear.herbs -= 1;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + HERB_HEAL);
  endTurn(state);
  log(state, `You chew a mountain herb (+${HERB_HEAL} HP).`);
  checkDeath(state, 'The mountain claims you.');
  return true;
}

// --- the pass change: seal the way back, open a new way, stay winnable ---

function floodReachesStart(state, fromX, fromY) {
  // BFS ignoring gear gates (C/I/K count as walkable); walls, pines, rockfall block.
  const seen = new Set([fromX + ',' + fromY]);
  const queue = [[fromX, fromY]];
  const startReg = state.pass.regions[0];
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x >= startReg.x0 && x <= startReg.x1 && y >= startReg.y0 && y <= startReg.y1) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const k = nx + ',' + ny;
      if (seen.has(k)) continue;
      const t = tileAt(state, nx, ny);
      if (t === '#' || t === 'T' || t === 'o') continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return false;
}

function findPathToStart(state) {
  // BFS path from the player to the start tile, ignoring gear gates.
  const startKey = state.pass.start.x + ',' + state.pass.start.y;
  const prev = new Map([[state.player.x + ',' + state.player.y, null]]);
  const queue = [[state.player.x, state.player.y]];
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x + ',' + y === startKey) {
      const path = [];
      let cur = startKey;
      while (cur) {
        const [px, py] = cur.split(',').map(Number);
        path.unshift({ x: px, y: py });
        cur = prev.get(cur);
      }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const k = nx + ',' + ny;
      if (prev.has(k)) continue;
      const t = tileAt(state, nx, ny);
      if (t === '#' || t === 'T' || t === 'o') continue;
      prev.set(k, x + ',' + y);
      queue.push([nx, ny]);
    }
  }
  return null;
}

export function triggerChange(state) {
  if (state.flags.changed) return;
  state.flags.changed = true;

  // 1. Seal a short run of the trail back toward region 1.
  const path = findPathToStart(state);
  const sealed = [];
  const SEALABLE = new Set(['.', '^', '~', 'G', 'H', '+']);
  if (path && path.length > 4) {
    for (const step of path.slice(1, 5)) {
      if (!SEALABLE.has(tileAt(state, step.x, step.y))) continue;
      sealed.push({ x: step.x, y: step.y, was: tileAt(state, step.x, step.y) });
      setTile(state, step.x, step.y, 'o');
    }
  }

  // 2. Open a new way: a wall cell with walkable neighbours in two regions.
  const boundaryWalls = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (tileAt(state, x, y) !== '#') continue;
      const regs = new Set();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const t = tileAt(state, x + dx, y + dy);
        if (t !== '#' && t !== 'T' && t !== 'o') regs.add(regionAt(state, x + dx, y + dy));
      }
      if (regs.size >= 2) boundaryWalls.push({ x, y });
    }
  }
  let opened = false;
  for (let attempt = 0; attempt < 25 && boundaryWalls.length; attempt++) {
    const pick = boundaryWalls[Math.floor(state.rng() * boundaryWalls.length)];
    const openedTiles = [];
    // open the picked wall plus up to 2 wall neighbours along the boundary
    const cells = [{ x: pick.x, y: pick.y }];
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      if (cells.length >= 3) break;
      if (tileAt(state, pick.x + dx, pick.y + dy) === '#') cells.push({ x: pick.x + dx, y: pick.y + dy });
    }
    for (const c of cells) { openedTiles.push(c); setTile(state, c.x, c.y, '.'); }
    if (floodReachesStart(state, state.player.x, state.player.y)) { opened = true; break; }
    for (const c of openedTiles) setTile(state, c.x, c.y, '#');
  }
  if (!opened) {
    // No opening restored the way home: undo the sealing, keep any opening.
    for (const s of sealed) setTile(state, s.x, s.y, s.was);
    // open one boundary wall anyway so the pass visibly changed
    if (boundaryWalls.length) {
      const pick = boundaryWalls[Math.floor(state.rng() * boundaryWalls.length)];
      setTile(state, pick.x, pick.y, '.');
    }
  }
  log(state, 'The pass has changed behind you — a rockfall seals the old trail, and a new way opens.');
}

export function outcomeText(state) {
  if (state.flags.won) return 'THE CALL IS ANSWERED — you stand at the Trailhead, the quest complete.';
  if (state.flags.dead) return `THE MOUNTAIN CLAIMS YOU — ${state.flags.deathCause || 'the mountain keeps its silence.'}`;
  return null;
}

export function isWon(state) {
  return state.flags.objectiveTaken && regionAt(state, state.player.x, state.player.y) === 0;
}
