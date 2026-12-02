// EMBER CIRCUIT: Sunset Grand Prix — entry program (Node 22).
// Copies game/ and screenshots/ beside this file into the output
// directory and writes out/dossier.json, the summary the judge reads.
// Run locally with:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The grader runs it with MAKEFUN_OUTPUT_DIR=/output.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: text budget shapes the dossier bytes; the rest
// refuse an entry the scorer would refuse (too many/large screenshots,
// too many game files or bytes, a game path over the limit).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of findRefusals(out)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// Every refusal buildDossier would make, one line each, so a local run
// shows all of them at once instead of stopping at the first.
function findRefusals(dir) {
  const found = [];
  const n = (v) => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  // game/: count entries, sum bytes, watch path lengths, find index.html.
  try {
    let entries = 0, bytes = 0, sawIndex = false;
    const walk = (d, rel) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = rel === '' ? e.name : `${rel}/${e.name}`;
        entries++;
        if (Buffer.byteLength(p) > GAME_PATH_MAX_BYTES) {
          found.push(`dossier cap: game/${p} is a path of ${n(Buffer.byteLength(p))} bytes (max ${n(GAME_PATH_MAX_BYTES)})`);
        }
        const st = lstatSync(join(d, e.name));
        if (st.isDirectory()) walk(join(d, e.name), p);
        else if (st.isFile()) {
          bytes += st.size;
          if (p === 'index.html') {
            sawIndex = true;
            if (st.size > INDEX_HTML_MAX_BYTES) {
              found.push(`dossier cap: game/index.html is ${n(st.size)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
            }
          }
        } else found.push(`dossier: game/${p} is a symbolic link or special file`);
      }
    };
    walk(gameDir, '');
    if (entries > caps.game_max_files) found.push(`dossier cap: game/ has ${n(entries)} files and directories (max ${n(caps.game_max_files)})`);
    if (bytes > caps.game_max_bytes) found.push(`dossier cap: game/'s files come to ${n(bytes)} bytes (max ${n(caps.game_max_bytes)})`);
    if (!sawIndex) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  } catch {
    found.push('dossier: game/ is missing or not a directory');
  }
  // screenshots/: plain files, name order, PNG/JPEG only, size cap.
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)) {
      found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)})`);
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES)) {
        found.push(`dossier cap: screenshots/${name} is ${n(size)} bytes (max ${n(Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES))})`);
      }
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
    }
    void png;
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  return found;
}
