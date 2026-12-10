// When the Mountain Calls — hand-in program (Node 22, standard library only).
// It copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun
// game library. Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in
// for /output: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's own caps (reference/gate.json in the kit): these must match what
// the scorer allows, so the dossier this writes is the one the gate accepts.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    console.error(listProblems(out));
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// A short, plain-English list of what looks wrong in the handed-in tree, so a
// local run shows every problem at once instead of only buildDossier's first
// refusal. This is diagnostics only; the dossier itself comes from buildDossier.
function listProblems(dir: string): string {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (max 4)`);
    for (const name of shots) {
      const path = join(shotsDir, name);
      const bytes = lstatSync(path).size;
      if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
      const head = readFileSync(path).subarray(0, 3);
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return problems.length > 0
    ? problems.map((problem) => `  ${problem}`).join('\n')
    : '  (no further problem found by this check)';
}
