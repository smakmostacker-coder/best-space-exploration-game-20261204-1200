// EMBER BELT — the hand-in program (Node 22, standard library only).
//
// The game is plain static files under game/ and its screenshots under
// screenshots/. This program copies both into the output directory and
// writes output/dossier.json with buildDossier from the vendored make.fun
// library, byte for byte what the scorer rebuilds and compares against.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program is deterministic: the same repository always writes the same
// bytes. It never touches the network and reads nothing outside this
// repository. On a refusal it prints every problem it found and exits 1.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// The scorer's caps for this bounty (RULES.txt, "The gate"): game/ holds at
// most 993 files and directories and 48 MiB, paths at most 1000 bytes,
// index.html at most 1 MiB; screenshots/ holds at most 4 images of at most
// 256 KiB; the dossier text is capped at 160 KiB.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function isFile(path: string): boolean {
  try {
    return lstatSync(path).isFile();
  } catch {
    return false;
  }
}

function readDir(path: string, shown: string): { name: string; dir: boolean; file: boolean }[] {
  try {
    return readdirSync(path, { withFileTypes: true }).map((e) => ({
      name: e.name,
      dir: e.isDirectory(),
      file: e.isFile(),
    }));
  } catch {
    fail(`${shown} cannot be read`);
  }
}

/**
 * Every way this entry would fail the dossier caps, one line each.
 * buildDossier itself stops at the first refusal; this walks the same
 * trees first so a local run reports all of them at once.
 */
function checkEntry(outDir: string): string[] {
  const problems: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');

  // game/: plain files and directories only, within the count/bytes/path caps.
  const gameDir = join(outDir, 'game');
  if (!isDir(gameDir)) {
    problems.push('game/ is missing or not a directory');
  } else {
    let entries = 0;
    let bytes = 0;
    let indexBytes = -1;
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of readDir(rel === '' ? gameDir : join(gameDir, rel), `game/${rel}`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        if (Buffer.byteLength(path, 'utf8') > GAME_PATH_MAX_BYTES) {
          problems.push(`game/${path} is a path of ${fmt(Buffer.byteLength(path, 'utf8'))} bytes (max ${fmt(GAME_PATH_MAX_BYTES)})`);
        }
        entries += 1;
        const full = join(gameDir, path);
        if (e.dir) stack.push(path);
        else if (e.file) {
          const size = lstatSync(full).size;
          bytes += size;
          if (path === 'index.html') indexBytes = size;
        } else {
          problems.push(`game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
      }
    }
    if (entries > CAPS.game_max_files!) {
      problems.push(`game/ has ${fmt(entries)} files and directories (max ${fmt(CAPS.game_max_files!)})`);
    }
    if (bytes > CAPS.game_max_bytes!) {
      problems.push(`game/'s files come to ${fmt(bytes)} bytes (max ${fmt(CAPS.game_max_bytes!)})`);
    }
    if (indexBytes === -1) problems.push('game/index.html is missing');
    else if (indexBytes > INDEX_HTML_MAX_BYTES) {
      problems.push(`game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  // screenshots/: 3 or 4 images, each a whole PNG or JPEG under the byte cap.
  const shotsDir = join(outDir, 'screenshots');
  if (!isDir(shotsDir)) {
    problems.push('screenshots/ is missing or not a directory');
  } else {
    const shots = readDir(shotsDir, 'screenshots/')
      .filter((e) => e.file && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length < 3) problems.push(`screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'} (at least 3)`);
    if (shots.length > CAPS.screenshots!.max) {
      problems.push(`screenshots/ holds ${shots.length} files (max ${CAPS.screenshots!.max})`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
        continue;
      }
      const full = join(shotsDir, name);
      const size = lstatSync(full).size;
      if (size > CAPS.screenshots!.max_bytes) {
        problems.push(`screenshots/${name} is ${fmt(size)} bytes (max ${fmt(CAPS.screenshots!.max_bytes)})`);
      }
      const head = readFileSync(full).subarray(0, 8);
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return problems;
}

function main(): void {
  const gameSrc = join(ROOT, 'game');
  const shotsSrc = join(ROOT, 'screenshots');
  if (!isDir(gameSrc)) fail('game/ is missing from this repository');
  if (!isDir(shotsSrc)) fail('screenshots/ is missing from this repository');

  // Copy the entry into the output directory, replacing any earlier run.
  mkdirSync(OUT, { recursive: true });
  cpSync(gameSrc, join(OUT, 'game'), { recursive: true });
  mkdirSync(join(OUT, 'screenshots'), { recursive: true });
  cpSync(shotsSrc, join(OUT, 'screenshots'), { recursive: true });

  // The library's own caps are the ceiling: never let a looser local cap
  // pass an entry the scorer would refuse.
  if (CAPS.screenshots!.max > DOSSIER_MAX_IMAGES) fail('screenshot cap above the library maximum');
  if (CAPS.screenshots!.max_bytes > DOSSIER_MAX_BYTES) fail('screenshot byte cap above the library maximum');

  const problems = checkEntry(OUT);
  if (problems.length > 0) {
    console.error(`main.ts: no dossier.json written: this entry fails ${problems.length} check${problems.length === 1 ? '' : 's'}:`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(OUT, CAPS);
  } catch (err) {
    if (err instanceof DossierError) fail(`no dossier.json written: ${err.message}`);
    throw err;
  }
  writeFileSync(join(OUT, 'dossier.json'), dossier);
  const shots = readdirSync(join(OUT, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  console.log(`main.ts: wrote ${join(OUT, 'dossier.json')} (${dossier.length.toLocaleString('en-US')} bytes) for ${shots.length} screenshots: ${shots.join(', ')}`);
}

main();
