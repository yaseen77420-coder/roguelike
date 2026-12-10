# When the Mountain Calls — state shape & public API

For the renderer / input / staging agent: everything below is DOM-free ES
modules in `game/src/`. Import from `game.js`; `config.js`, `pass.js`,
`quests.js` are its dependencies.

## State shape (returned by `createGame(seed)`)

```js
{
  seed: number,                       // the run's seed
  quest: { id, title, brief },        // id is 'relic' | 'curse' | 'beast'
  pass: {                             // from generatePass(rng, seed)
    grid: string[25],                 // each string is 43 chars; see glyphs below
    regions: { name, x0, y0, x1, y1 }[9],  // 3x3, row-major; region number = index+1
    start: { x, y },                  // player start, region 1 (Trailhead)
    objective: { x, y, kind },        // kind 'relic' | 'bell' | 'den'; glyph '*'
    clue: { x, y, text },             // glyph '!'; text names the true region
    gear: { x, y, kind, name }[],     // glyph 'g'; kind torch|rope|crampons|cloak|blade|herb
    beasts: { x, y, hp, maxHp, name, den }[],  // den beast has den:true
    quest: { id, title, brief },
  },
  player: { x, y, hp, maxHp },        // maxHp = PLAYER_START_HP (10)
  gear: { torch, rope, crampons, cloak, blade, herbs, torchUses },
  flags: { clueFound, objectiveTaken, changed, won, dead, deathCause },
  turns: number,
  regionsVisited: Set<number>,        // region indices visited (0 = Trailhead)
  log: string[],                      // last ~6 messages, oldest first
  pendingChoice: null | { kind: 'beast', beast },  // set when a beast blocks a move
  rng: function,                      // seeded rng for this run (do not reseed)
  glacierTurns: number,               // consecutive turns spent on 'G' without cloak
}
```

Map glyphs: `#` rock (blocked) `.` trail `T` pine (blocked) `^` scree `~` stream
`C` chasm (needs rope) `I` ice (needs crampons) `K` dark (needs torch, uses left)
`G` glacier (drains 1 HP every 3rd turn without cloak) `H` shrine `D` den
`!` clue stone `*` objective `g` gear spot `o` rockfall (blocked) `+` pass gate.
The player `@` is drawn from `state.player`, never stored in the grid.

## Public functions (game.js)

- `createGame(seed)` → state (starts in play; the renderer owns the title screen)
- `regionAt(state, x, y)` → region index 0..8
- `tileAt(state, x, y)` → glyph char (`'#'` out of bounds)
- `walkable(state, x, y, gear = state.gear)` → bool (gear gates applied)
- `move(state, dx, dy)` → bool (false = blocked, no turn spent; a beast sets
  `pendingChoice` instead of moving; stepping on `*` takes/breaks the relic/bell
  for relic/curse quests; `!` finds the clue; `g` is NOT auto-picked-up)
- `takeGear(state)` → bool (takes the gear under the player, 1 turn)
- `useTorch(state)` → bool (drives off the pendingChoice beast, 1 torch use, 1 turn)
- `attack(state)` → bool (2-3 dmg; beast retaliates 1-2 if it survives; the den
  beast needs the blade; killing it completes the beast quest)
- `retreat(state)` → bool (steps away from the pendingChoice beast, 1 turn)
- `rest(state)` → bool (+1 HP, refused if a beast is adjacent or HP is full)
- `useHerb(state)` → bool (consumes 1 herb, heals HERB_HEAL = 4, 1 turn)
- `triggerChange(state)` → void (rockfall seals the way back, a new way opens;
  called automatically on objective completion; map stays winnable)
- `outcomeText(state)` → victory/death line or null
- `isWon(state)` → bool (objective complete AND player back in region 1)

Win: complete the quest objective, then return to the Trailhead (region 1).
Death: HP reaches 0 (glacier cold, beast retaliation). Key map for the
renderer: arrows/WASD move, `g` take gear, `a` attack, `t` torch, `r` retreat,
`.`/space rest, `h` herb. `pendingChoice` must be resolved before moving.
