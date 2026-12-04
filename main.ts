// The hand-in program (Node 22, standard library only). It copies this repository's game/ and
// screenshots/ into the output directory and writes dossier.json with the kit's vendored
// buildDossier. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, as the starter passes them: only text_max_bytes shapes the dossier's bytes;
// the rest refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(output, { recursive: true });

// A clean copy of the two trees: a second run must write the same bytes, so stale files from an
// earlier run are removed rather than merged.
for (const tree of ['game', 'screenshots'] as const) {
  const to = join(output, tree);
  rmSync(to, { recursive: true, force: true });
  const from = join(here, tree);
  if (!existsSync(from)) {
    console.error(`main.ts: ${tree}/ is missing beside main.ts`);
    process.exit(1);
  }
  cpSync(from, to, { recursive: true });
}

try {
  const dossier = buildDossier(output, caps);
  writeFileSync(join(output, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(output, 'dossier.json')} (${dossier.byteLength} bytes)`);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`main.ts: buildDossier refused this entry: ${error.message}`);
    process.exit(1);
  }
  throw error;
}
