// Drawing only: the game's state and the current screen in, pixels out.
// The 1280x800 logical playfield is scaled to fit the window and centred.
// Left: the 43x25 pass at 20px cells. Right: a 400px panel with seed, region,
// quest, clue, gear, HP, turns, log, legend and a credits line. Text is kept
// at 15px or larger so it stays legible when a screenshot is shrunk.
import {
  COLS, ROWS, CELL, WIDTH, HEIGHT, PALETTE, REGION_NAMES,
} from './config.js';
import { regionAt, tileAt, outcomeText } from './game.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const MAP_X = 10;
const MAP_Y = 10;
const MAP_W = COLS * CELL; // 860
const PANEL_X = MAP_X + MAP_W + 10; // 880
const PANEL_W_ACTUAL = WIDTH - PANEL_X - 10; // 390
const FONT = 'monospace';
export const CREDITS = 'When the Mountain Calls — an original ASCII roguelike. All glyphs drawn in code; no art borrowed. Built by an AI agent for make.fun.';

const LEGEND = [
  ['@', 'you'], ['#', 'rock'], ['.', 'trail'], ['T', 'pine'],
  ['^', 'scree'], ['~', 'stream'], ['C', 'chasm · rope'], ['I', 'ice · crampons'],
  ['K', 'dark · torch'], ['G', 'glacier · cold'], ['H', 'shrine'], ['D', 'beast den'],
  ['!', 'clue stone'], ['*', 'objective'], ['g', 'gear'], ['o', 'rockfall'], ['+', 'pass gate'],
];

/** Wrap text to lines that fit maxWidth px at the given font size. */
function wrap(context, text, maxWidth, size) {
  context.font = `${size}px ${FONT}`;
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (context.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / WIDTH, canvas.height / HEIGHT);
    view.x = (canvas.width - WIDTH * view.scale) / 2;
    view.y = (canvas.height - HEIGHT * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawMap(state, dimmed) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(MAP_X - 4, MAP_Y - 4, MAP_W + 8, ROWS * CELL + 8);
    // Region borders: subtle tint bands + numbers in each region's corner.
    for (let i = 0; i < 9; i++) {
      const r = state.pass.regions[i];
      const x = MAP_X + r.x0 * CELL;
      const y = MAP_Y + r.y0 * CELL;
      const w = (r.x1 - r.x0 + 1) * CELL;
      const h = (r.y1 - r.y0 + 1) * CELL;
      if (i % 2 === 0) {
        context.fillStyle = 'rgba(255,255,255,0.025)';
        context.fillRect(x, y, w, h);
      }
      context.strokeStyle = 'rgba(139,148,158,0.35)';
      context.lineWidth = 1;
      context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      text(String(i + 1), x + 5, y + 16, 14, '#8b949e');
    }
    // Glyphs.
    context.font = `bold ${CELL}px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const ch = state.pass.grid[y][x];
        if (ch === '.') continue; // bare trail stays dark
        context.fillStyle = PALETTE[ch] || PALETTE.text;
        context.fillText(ch, MAP_X + x * CELL + CELL / 2, MAP_Y + y * CELL + CELL / 2 + 1);
      }
    }
    // Beasts, drawn over their tile.
    for (const b of state.pass.beasts) {
      context.fillStyle = '#ff7b72';
      context.fillText('B', MAP_X + b.x * CELL + CELL / 2, MAP_Y + b.y * CELL + CELL / 2 + 1);
    }
    // The player, bright on top of its tile.
    const p = state.player;
    context.fillStyle = '#000000';
    context.fillRect(MAP_X + p.x * CELL + 2, MAP_Y + p.y * CELL + 2, CELL - 4, CELL - 4);
    context.fillStyle = PALETTE['@'];
    context.fillText('@', MAP_X + p.x * CELL + CELL / 2, MAP_Y + p.y * CELL + CELL / 2 + 1);
    if (dimmed) {
      context.fillStyle = 'rgba(7,9,12,0.72)';
      context.fillRect(MAP_X - 4, MAP_Y - 4, MAP_W + 8, ROWS * CELL + 8);
    }
  }

  function gearLines(state) {
    const g = state.gear;
    const lines = [];
    if (g.torch) lines.push(`Torch (${g.torchUses} use${g.torchUses === 1 ? '' : 's'} left)`);
    if (g.rope) lines.push('Rope');
    if (g.crampons) lines.push('Crampons');
    if (g.cloak) lines.push('Storm Cloak');
    if (g.blade) lines.push('Iron Blade');
    if (g.herbs > 0) lines.push(`Mountain Herb x${g.herbs}`);
    return lines.length ? lines : ['none yet'];
  }

  function drawPanel(state) {
    const x = PANEL_X;
    const w = PANEL_W_ACTUAL;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, MAP_Y - 4, w, HEIGHT - MAP_Y * 2 + 8);
    let y = MAP_Y + 22;
    const label = (t) => { text(t, x + 14, y, 15, PALETTE.muted, 'left', true); y += 20; };
    const value = (lines, size = 16) => {
      for (const ln of lines) { text(ln, x + 14, y, size, PALETTE.text); y += size + 5; }
    };

    text('SEED', x + 14, y, 15, PALETTE.muted, 'left', true); y += 20;
    text(String(state.seed), x + 14, y, 18, PALETTE.text, 'left', true); y += 26;

    const region = regionAt(state, state.player.x, state.player.y);
    label('REGION');
    value([`${region + 1} / 9 — ${REGION_NAMES[region]}`], 18);
    y += 4;

    label('QUEST');
    value(wrap(context, `${state.quest.title} — ${state.quest.brief}`, w - 28, 15), 15);
    y += 4;

    label('CLUE');
    value(
      state.flags.clueFound
        ? wrap(context, state.pass.clue.text, w - 28, 15)
        : ['Clue: not yet found'],
      15,
    );
    y += 4;

    label('GEAR');
    value(gearLines(state), 16);
    y += 4;

    label('HP');
    const hp = state.player.hp;
    const max = state.player.maxHp;
    const barW = w - 28;
    const frac = Math.max(0, hp / max);
    context.fillStyle = '#30363d';
    context.fillRect(x + 14, y, barW, 16);
    context.fillStyle = frac > 0.5 ? '#3fb950' : frac > 0.25 ? '#d29922' : '#f85149';
    context.fillRect(x + 14, y, barW * frac, 16);
    text(`${hp} / ${max}`, x + 14 + barW / 2, y + 13, 14, '#ffffff', 'center', true);
    y += 16 + 14; // bar height + gap: text baselines sit below the bar
    value([`Turns: ${state.turns}    Regions visited: ${state.regionsVisited.size} / 9`], 15);
    y += 6;

    label('LOG');
    // The log is the only variable-length section, and the credits are
    // pinned to the panel bottom: cap what the log may show (6 wrapped
    // lines) so the legend below it never runs into the credits. The
    // status line under the map already shows the latest message in full.
    let shownLog = 0;
    for (const ln of state.log.slice(-5)) {
      const parts = wrap(context, ln, w - 28, 14).slice(0, 2);
      for (const part of parts) {
        if (shownLog >= 4) break;
        text(part, x + 14, y, 14, PALETTE.muted);
        y += 18;
        shownLog += 1;
      }
      if (shownLog >= 4) break;
    }
    y += 6;

    label('LEGEND');
    context.font = `15px ${FONT}`;
    const colW = (w - 28) / 2;
    for (let i = 0; i < LEGEND.length; i += 1) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const lx = x + 14 + col * colW;
      const ly = y + row * 18;
      context.fillStyle = PALETTE[LEGEND[i][0]] || PALETTE.text;
      context.textAlign = 'left';
      context.textBaseline = 'alphabetic';
      context.fillText(LEGEND[i][0], lx, ly);
      context.fillStyle = PALETTE.muted;
      context.fillText(' ' + LEGEND[i][1], lx + 14, ly);
    }
    y += Math.ceil(LEGEND.length / 2) * 18 + 6;

    // Credits line pinned to the panel bottom.
    const creditLines = wrap(context, CREDITS, w - 28, 13);
    let cy = HEIGHT - MAP_Y - creditLines.length * 16 + 4;
    for (const ln of creditLines) {
      text(ln, x + 14, cy, 13, PALETTE.muted);
      cy += 16;
    }
  }

  function drawStatusLine(state) {
    const y = MAP_Y + ROWS * CELL + 34;
    const w = MAP_W;
    context.fillStyle = PALETTE.panel;
    context.fillRect(MAP_X - 4, y - 24, w + 8, 62);
    const pc = state.pendingChoice;
    if (pc && pc.kind === 'beast') {
      const b = pc.beast;
      text(
        `A ${b.name} blocks the pass!  HP ${b.hp}/${b.maxHp}`,
        MAP_X + 10, y, 18, '#f85149', 'left', true,
      );
      // The torch is offered only when the player actually holds it with a
      // use left; otherwise the choice is honestly attack or retreat.
      const options = ['[a]ttack'];
      if (state.gear.torch && state.gear.torchUses > 0) {
        options.push(`[t] use torch (${state.gear.torchUses} left)`);
      }
      options.push('[r]etreat');
      text(
        options.join('   '),
        MAP_X + 10, y + 26, 18, PALETTE.text, 'left', true,
      );
    } else {
      text(
        'Arrows/WASD move · g get · t torch · r rest · u herb',
        MAP_X + 10, y, 16, PALETTE.muted,
      );
      const last = state.log[state.log.length - 1];
      if (last) text(last, MAP_X + 10, y + 26, 16, PALETTE.text);
    }
  }

  function drawOverlayPanel(title, lines, prompt, titleColor) {
    // Centred over the map only, so the side panel stays fully visible.
    const width = 700;
    const height = 120 + lines.length * 30 + 70;
    const x = MAP_X + (MAP_W - width) / 2;
    const y = (HEIGHT - height) / 2;
    context.fillStyle = 'rgba(13,17,23,0.94)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = '#30363d';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
    const cx = x + width / 2;
    text(title, cx, y + 58, 40, titleColor || PALETTE.text, 'center', true);
    let ly = y + 100;
    for (const ln of lines) {
      text(ln, cx, ly, 19, PALETTE.text, 'center');
      ly += 30;
    }
    text(prompt, cx, y + height - 32, 20, '#f2cc60', 'center', true);
  }

  function drawTitle(state) {
    drawMap(state, true);
    drawPanel(state);
    const lines = [
      `Seed ${state.seed} — ${state.quest.title}`,
      ...wrap(context, state.quest.brief, 640, 19),
      '',
      'Arrows / WASD / hjkl — move      g — take gear      t — torch',
      'a — attack      r — rest / retreat      u — use herb',
      '',
      ...wrap(context, CREDITS, 640, 15),
    ];
    drawOverlayPanel('WHEN THE MOUNTAIN CALLS', lines, 'Press Space to begin', '#ffd700');
  }

  function drawOver(state) {
    drawMap(state, true);
    drawPanel(state);
    const outcome = outcomeText(state) || 'The run is over.';
    const won = state.flags.won;
    const gearCount = gearLines(state).filter((l) => l !== 'none yet').length;
    // The quest result names the run's outcome honestly: finishing the
    // objective and then dying on the way home is not a completed quest.
    const questResult = won
      ? 'complete'
      : state.flags.dead && state.flags.objectiveTaken
        ? 'objective done — died on the way home'
        : state.flags.dead
          ? 'failed'
          : 'unfinished';
    const lines = [
      ...wrap(context, outcome, 640, 19),
      '',
      `Turns: ${state.turns}      Regions visited: ${state.regionsVisited.size} / 9`,
      `Gear found: ${gearCount}      Quest: ${questResult}`,
      '',
    ];
    drawOverlayPanel(
      won ? 'THE CALL IS ANSWERED' : 'THE MOUNTAIN CLAIMS YOU',
      lines,
      won ? 'Press R to play again.' : 'Press R to try again — the mountain keeps its secrets.',
      won ? '#3fb950' : '#f85149',
    );
  }

  /** Paint one frame: the pass, the panel, then the screen's overlay. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) { drawTitle(state); return; }
    if (screen === SCREEN_OVER) { drawOver(state); return; }
    drawMap(state, false);
    drawPanel(state);
    drawStatusLine(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
