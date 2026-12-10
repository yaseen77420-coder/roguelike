// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the
// real rules forward from a fresh state, steered by a simple autopilot: a
// greedy pilot that BFS-paths toward its current goal, picks up gear on the
// way, attacks beasts it can beat, torches or retreats from the rest, and
// rests when safe; and a reckless pilot that charges the nearest beast,
// picks every fight, and never torches, rests, heals or takes the cloak.
// The frame is what a real run looks like, and the same seed always gives
// the same frame.
//
// stageShot(name, state) mutates the passed state and returns the screen to
// draw: { screen: 'title' | 'play' | 'over', staged: bool } — staged is
// false when the scene did not come out as intended (for the seed check).
import { regionAt, tileAt, walkable } from './game.js';
import { move, takeGear, useTorch, attack, retreat, rest, useHerb } from './game.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function key(x, y) { return x + ',' + y; }

/** BFS path from the player to (tx, ty) using the gear-gated walkable test. */
function bfsPath(state, tx, ty) {
  const startKey = key(state.player.x, state.player.y);
  const prev = new Map([[startKey, null]]);
  const queue = [[state.player.x, state.player.y]];
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x === tx && y === ty) {
      const path = [];
      let cur = key(tx, ty);
      while (cur) {
        const [px, py] = cur.split(',').map(Number);
        path.unshift({ x: px, y: py });
        cur = prev.get(cur);
      }
      return path;
    }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const k = key(nx, ny);
      if (prev.has(k) || !walkable(state, nx, ny)) continue;
      prev.set(k, key(x, y));
      queue.push([nx, ny]);
    }
  }
  return null;
}

function adjacentBeast(state) {
  return state.pass.beasts.some(
    (b) => Math.abs(b.x - state.player.x) <= 1 && Math.abs(b.y - state.player.y) <= 1,
  );
}

function nearestGear(state, kinds, reckless) {
  let best = null;
  let bestLen = Infinity;
  for (const g of state.pass.gear) {
    if (kinds && !kinds.includes(g.kind)) continue;
    if (reckless && g.kind === 'cloak') continue;
    const p = bfsPath(state, g.x, g.y);
    if (p && p.length < bestLen) { bestLen = p.length; best = g; }
  }
  return best;
}

function nearestBeast(state, ordinaryOnly) {
  let best = null;
  let bestLen = Infinity;
  for (const b of state.pass.beasts) {
    if (ordinaryOnly && b.den) continue;
    const p = bfsPath(state, b.x, b.y);
    if (p && p.length < bestLen) { bestLen = p.length; best = b; }
  }
  return best;
}

/** The goal tile the pilot walks toward right now. */
function pickGoal(state, mode) {
  const reckless = mode === 'end';
  if (state.flags.objectiveTaken) return { x: state.pass.start.x, y: state.pass.start.y };
  // Find the true clue first (never for the reckless pilot: it charges
  // straight at beasts, which is why it dies). The clue is a first-criterion
  // feature, so the play and return shots must show it found in the panel.
  if (!reckless && !state.flags.clueFound) {
    return { x: state.pass.clue.x, y: state.pass.clue.y };
  }
  if (mode === 'play') {
    // Hunt an ordinary beast: the shot needs the encounter prompt.
    const beast = nearestBeast(state, true);
    if (beast) return { x: beast.x, y: beast.y };
  }
  if (reckless) {
    // Charge the nearest beast and pick every fight.
    const beast = nearestBeast(state, false);
    if (beast && !(beast.den && !state.gear.blade)) return { x: beast.x, y: beast.y };
    if ((state.quest.id === 'beast' || state.quest.id === 'curse') && !state.gear.blade) {
      const blade = nearestGear(state, ['blade'], true);
      if (blade) return { x: blade.x, y: blade.y };
    }
    return { x: state.pass.objective.x, y: state.pass.objective.y };
  }
  // Greedy: blade first for beast/curse quests, then the objective.
  if ((state.quest.id === 'beast' || state.quest.id === 'curse') && !state.gear.blade) {
    const blade = nearestGear(state, ['blade'], false);
    if (blade) return { x: blade.x, y: blade.y };
  }
  if (state.quest.id === 'beast' && state.player.x === state.pass.objective.x && state.player.y === state.pass.objective.y) {
    const den = state.pass.beasts.find((b) => b.den);
    if (den) return { x: den.x, y: den.y };
  }
  const target = { x: state.pass.objective.x, y: state.pass.objective.y };
  if (!bfsPath(state, target.x, target.y)) {
    const gear = nearestGear(state, null, false);
    if (gear) return { x: gear.x, y: gear.y };
  }
  return target;
}

/** One autopilot turn. Returns 'dead' | 'won' | 'stuck' | 'ok'. */
function pilotStep(state, mode) {
  const reckless = mode === 'end';
  if (state.flags.dead) return 'dead';
  if (state.flags.won) return 'won';
  if (state.pendingChoice) {
    const b = state.pendingChoice.beast;
    if (b.den && !state.gear.blade) { retreat(state); return 'ok'; }
    if (!reckless && !b.den && state.gear.torch && state.gear.torchUses > 0 && state.player.hp <= 6) {
      useTorch(state);
      return 'ok';
    }
    attack(state);
    return state.flags.dead ? 'dead' : 'ok';
  }
  if (tileAt(state, state.player.x, state.player.y) === 'g') {
    const item = state.pass.gear.find((g) => g.x === state.player.x && g.y === state.player.y);
    if (!(reckless && item && item.kind === 'cloak')) { takeGear(state); return 'ok'; }
  }
  if (!reckless) {
    if (state.player.hp <= 5 && state.gear.herbs > 0) { useHerb(state); return 'ok'; }
    if (state.player.hp < 8 && !adjacentBeast(state)) { rest(state); return 'ok'; }
  }
  const target = pickGoal(state, mode);
  if (!target) return 'stuck';
  const path = bfsPath(state, target.x, target.y);
  if (!path || path.length < 2) return 'stuck';
  const step = path[1];
  move(state, step.x - state.player.x, step.y - state.player.y);
  if (state.flags.dead) return 'dead';
  if (state.flags.won) return 'won';
  return 'ok';
}

/**
 * Set `state` (fresh from createGame) to the named scene and return the
 * screen to draw over it. 'start' plays nothing; 'play' stops at an ordinary
 * beast's choice prompt; 'return' stops on the way back after the pass
 * changed; 'end' plays recklessly until death.
 */
export function stageShot(name, state) {
  if (name === 'start') return { screen: 'title', staged: true };

  if (name === 'play') {
    for (let turn = 0; turn < 4000; turn += 1) {
      if (state.pendingChoice) {
        return { screen: 'play', staged: state.pendingChoice.beast.den === false };
      }
      if (state.flags.dead || state.flags.won) return { screen: 'play', staged: false };
      if (pilotStep(state, 'play') === 'stuck') return { screen: 'play', staged: false };
    }
    return { screen: 'play', staged: false };
  }

  if (name === 'return') {
    const objRegion = regionAt(state, state.pass.objective.x, state.pass.objective.y);
    let changedTurns = 0;
    for (let turn = 0; turn < 4000; turn += 1) {
      if (state.flags.dead || state.flags.won) return { screen: 'play', staged: false };
      if (pilotStep(state, 'return') === 'stuck') return { screen: 'play', staged: false };
      if (state.flags.changed) {
        changedTurns += 1;
        const back = regionAt(state, state.player.x, state.player.y) !== objRegion;
        const logged = state.log.some((l) => l.includes('The pass has changed behind you'));
        if (back && changedTurns >= 2 && logged) return { screen: 'play', staged: true };
      }
    }
    return { screen: 'play', staged: false };
  }

  if (name === 'end') {
    for (let turn = 0; turn < 6000; turn += 1) {
      const result = pilotStep(state, 'end');
      if (result === 'dead') return { screen: 'over', staged: true };
      if (result === 'won' || result === 'stuck') return { screen: 'over', staged: false };
    }
    return { screen: 'over', staged: false };
  }

  return { screen: 'title', staged: true };
}
