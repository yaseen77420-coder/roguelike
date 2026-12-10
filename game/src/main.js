// Boot and the one loop: a turn-based game, so the world advances only on
// input and the renderer paints once per frame. Screens: title, play, over.
//
// ?seed=N fixes the run's seed (a random seed otherwise). ?shot=start|play|
// return|end (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { createGame, move, takeGear, useTorch, attack, retreat, rest, useHerb, outcomeText } from './game.js';
import {
  ACTION_CONFIRM, ACTION_RESTART, ACTION_GET, ACTION_TORCH,
  ACTION_ATTACK, ACTION_REST, ACTION_HERB, createInput,
} from './input.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function runShot(name) {
  const state = createGame(seed);
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let state = createGame(seed);
  let screen = SCREEN_TITLE;

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes and the run's end.
  function announce(message) {
    status.textContent = message;
  }

  function startPlay() {
    screen = SCREEN_PLAY;
    announce(`Playing. Seed ${state.seed}. ${state.quest.title}. ${state.quest.brief}`);
  }

  function newRun() {
    state = createGame(Math.floor(Math.random() * 4294967296));
    screen = SCREEN_PLAY;
    announce(`New run. Seed ${state.seed}. ${state.quest.title}.`);
  }

  function endRun() {
    screen = SCREEN_OVER;
    announce(outcomeText(state) || 'The run is over.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startPlay();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_RESTART)) newRun();
      return;
    }
    // Play screen: one turn per action.
    if (actions & ACTION_ATTACK && state.pendingChoice) attack(state);
    else if (actions & ACTION_TORCH && state.pendingChoice) useTorch(state);
    else if (actions & ACTION_REST) {
      if (state.pendingChoice) retreat(state);
      else rest(state);
    } else if (actions & ACTION_GET) takeGear(state);
    else if (actions & ACTION_HERB) useHerb(state);
    else if (actions & ACTION_RESTART) newRun();
  }

  function handleMove() {
    const step = input.takeMove();
    if (!step || screen !== SCREEN_PLAY) return;
    if (state.pendingChoice) return; // face the beast first
    move(state, step[0], step[1]);
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    handleMove();
    if (screen === SCREEN_PLAY && (state.flags.dead || state.flags.won)) endRun();
    renderer.draw(state, screen, 0);
  }

  announce('When the Mountain Calls. Press Space to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
