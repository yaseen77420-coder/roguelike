// When the Mountain Calls — quest logic. DOM-free.
// One seed sets exactly one quest; the clue always names the objective's
// true region, so a careful player can trust it.

import { QUESTS } from './config.js';

export { QUESTS };

/** The quest for a seed: deterministic, id = ['relic','curse','beast'][seed % 3]. */
export function pickQuest(seed) {
  return QUESTS[((seed % 3) + 3) % 3];
}

/** The true clue sentence for this run: it names where the objective really is. */
export function clueTextFor(quest, objectiveRegionName) {
  if (quest.id === 'relic') {
    return `The cairn stone reads: "The Sun Relic sleeps in ${objectiveRegionName} — carry it home to the Trailhead."`;
  }
  if (quest.id === 'curse') {
    return `The cairn stone reads: "The cursed bell tolls in ${objectiveRegionName} — shatter it with the iron blade."`;
  }
  return `The cairn stone reads: "The mountain beast dens in ${objectiveRegionName} — slay it with the iron blade."`;
}

/**
 * True when the player is on (or, for the beast quest, beside) the objective
 * and the quest's completion condition is met.
 * state shape: { quest, pass: { objective }, player: {x, y}, flags: {objectiveTaken} }
 */
export function isQuestObjective(state) {
  if (!state.flags.objectiveTaken) return false;
  const dx = Math.abs(state.player.x - state.pass.objective.x);
  const dy = Math.abs(state.player.y - state.pass.objective.y);
  if (state.quest.id === 'beast') return dx <= 1 && dy <= 1;
  return dx === 0 && dy === 0;
}

export function questDoneText(state) {
  if (state.quest.id === 'relic') return 'The Sun Relic is yours — carry it home to the Trailhead.';
  if (state.quest.id === 'curse') return 'The cursed bell lies shattered — the mountain is quiet. Return to the Trailhead.';
  return 'The mountain beast is slain — its den is silent. Return to the Trailhead.';
}

export function questFailText(state) {
  if (state.deathCause) return state.deathCause;
  return 'The mountain keeps its silence.';
}
