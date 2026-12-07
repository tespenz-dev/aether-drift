/**
 * AETHER DRIFT — make.fun entrypoint (Node 22).
 *
 * The grader runs this file as `node /bot/main.ts` in a sandbox with no
 * network, the repository read-only at /bot, and an output directory at
 * $MAKEFUN_OUTPUT_DIR. This program:
 *   1. Verifies the playable game files exist under game/ and are complete.
 *   2. Checks the game makes no network requests (no external URLs).
 *   3. Copies game/ and screenshots/ into the output directory, writes a
 *      BUILD.json manifest, and writes dossier.json with the vendored
 *      make.fun library (the scorer requires dossier.json to equal what
 *      buildDossier writes from game/ and screenshots/).
 *
 * It uses only Node built-ins and erasable TypeScript syntax, so Node 22.18+
 * runs it as-is. It reads files by its own location (import.meta.url), never
 * by the working directory, because the grader runs it from /.
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const ROOT = dirname(fileURLToPath(import.meta.url));
const GAME_DIR = join(ROOT, 'game');
const REQUIRED_FILES = ['index.html', 'style.css', 'game.js'];
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || join(ROOT, 'out');

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function fail(message) {
  console.error('AETHER DRIFT build FAILED: ' + message);
  process.exit(1);
}

function main() {
  console.log('AETHER DRIFT — building game output');
  console.log('repo root : ' + ROOT);
  console.log('output dir: ' + OUT_DIR);

  // 1. Verify required game files exist and are non-empty.
  const files = [];
  for (const name of REQUIRED_FILES) {
    const path = join(GAME_DIR, name);
    if (!existsSync(path)) fail('missing required file: game/' + name);
    const size = statSync(path).size;
    if (size === 0) fail('empty file: game/' + name);
    files.push({ name: 'game/' + name, size, sha256: sha256(path) });
    console.log('  ok game/' + name + ' (' + size + ' bytes)');
  }

  // 2. No network requests: the game must play offline from its own files.
  const external = /(?:https?:)?\/\/(?!www\.w3\.org)[a-z0-9-]+\.[a-z]{2,}/i;
  for (const name of REQUIRED_FILES) {
    const text = readFileSync(join(GAME_DIR, name), 'utf8');
    const hit = text.match(external);
    if (hit) fail('game/' + name + ' references an external URL: ' + hit[0]);
  }
  console.log('  ok no external URLs in game files');

  // 3. Copy game/ and screenshots/ into the output directory, write the
  // manifest, and write dossier.json with the vendored make.fun library.
  mkdirSync(OUT_DIR, { recursive: true });
  cpSync(GAME_DIR, join(OUT_DIR, 'game'), { recursive: true });
  if (existsSync(join(ROOT, 'screenshots'))) {
    cpSync(join(ROOT, 'screenshots'), join(OUT_DIR, 'screenshots'), { recursive: true });
  }
  const manifest = {
    game: 'AETHER DRIFT — A Deep-Space Expedition',
    author: 'Zhain Muchtar',
    builtBy: 'main.ts (Node 22 entrypoint)',
    builtAt: new Date().toISOString(),
    entry: 'game/index.html',
    files,
  };
  writeFileSync(join(OUT_DIR, 'BUILD.json'), JSON.stringify(manifest, null, 2) + '\n');
  copyFileSync(join(ROOT, 'LICENSE'), join(OUT_DIR, 'LICENSE'));
  console.log('  ok wrote ' + join(OUT_DIR, 'game') + ' + BUILD.json + LICENSE');
  // The scorer's own caps (from the kit's gate): only text_max_bytes shapes
  // the bytes; the others refuse an entry the scorer would refuse.
  const caps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  try {
    writeFileSync(join(OUT_DIR, 'dossier.json'), buildDossier(OUT_DIR, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error('main.ts: no dossier.json written: ' + err.message);
    process.exitCode = 1;
    return;
  }
  console.log('  ok wrote ' + join(OUT_DIR, 'dossier.json'));
  console.log('AETHER DRIFT build OK — open game/index.html in a desktop browser to play.');
}

main();
