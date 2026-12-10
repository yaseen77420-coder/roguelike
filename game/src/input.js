// Keyboard input. One-shot keypresses are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted
// twice; held keys do not repeat a move. Movement keys queue a single step
// each (one step per keypress, not held-key repeat).
//
// createInput() returns { takeActions(), takeMove() }:
//   takeActions() -> ACTION_* flags consumed since the last call.
//   takeMove()    -> { dx, dy } for the oldest queued move, or null.
// Actions are interpreted by main.js against the game state: 'r' rests when no
// choice is pending and retreats while one is; '.' also rests; Space/Enter
// confirm (title -> play, over -> new run); 'R' starts a new run from the
// end screen.

export const ACTION_CONFIRM = 1; // Space or Enter
export const ACTION_RESTART = 2; // Shift+R — new run from the end screen
export const ACTION_GET = 4; // g — take gear
export const ACTION_TORCH = 8; // t — use torch
export const ACTION_ATTACK = 16; // a — attack
export const ACTION_REST = 32; // r (no choice) or '.' — rest; r with a choice pending retreats
export const ACTION_HERB = 128; // u — use herb

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
};
const CONFIRM = new Set(['Space', 'Enter']);
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

export function createInput() {
  let actions = 0;
  let moves = [];

  window.addEventListener('keydown', (event) => {
    if (event.repeat) { if (SCROLL_KEYS.has(event.code)) event.preventDefault(); return; }
    if (MOVES[event.code]) {
      moves.push(MOVES[event.code]);
    } else if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyR') {
      actions |= event.shiftKey ? ACTION_RESTART : ACTION_REST;
    } else if (event.code === 'KeyG') {
      actions |= ACTION_GET;
    } else if (event.code === 'KeyT') {
      actions |= ACTION_TORCH;
    } else if (event.code === 'KeyA') {
      actions |= ACTION_ATTACK;
    } else if (event.code === 'KeyU') {
      actions |= ACTION_HERB;
    } else if (event.code === 'Period') {
      actions |= ACTION_REST;
    } else {
      return; // a key the game does not use: let it pass
    }
    event.preventDefault();
  });

  return {
    /** The one-shot action flags since the last call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The oldest queued move step, or null when none is queued. */
    takeMove() {
      return moves.length ? moves.shift() : null;
    },
  };
}
