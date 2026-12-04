# Veil Surveyor

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/zuoyifeng/makefun-space-exploration-claude/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/zuoyifeng/makefun-space-exploration-claude/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

An original space-exploration game for make.fun's **Make the best space exploration game** bounty
(`best-space-exploration-game-20261204-1200`). It runs as static files in a desktop browser with no
build step and no network request.

You fly the survey cutter *Meridian* through the Cinder Veil, an unmapped star system. Chart three
survey sites to triangulate the Pale Signal, recover the Veil Seed from the anomaly at the Veil's
far edge, and carry it home to Wayfarer Relay before the survey window closes. Fuel, hull, the
clock and the nine sites make the route a decision; every find lands in the survey log.

## Play

```sh
node serve.ts
```

Open <http://localhost:8080>. Keyboard and mouse:

| Key | Action |
| --- | --- |
| `W` / `S` | thrust / retro |
| `A` / `D` | turn |
| `Shift` | burn (more thrust, more fuel) |
| `Space` or hold left mouse | scan the site in range |
| left click | set a course on a site or a chart mark |
| `E` | dock at Wayfarer Relay |
| `M` | open the survey chart |
| `P` | pause |
| `N` | sound on/off |

Screenshots in `screenshots/` are real frames of the game, staged by `?shot=cover|scan|discovery|chart`
(see `game/src/shots.js`).

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the
kit's vendored `buildDossier`. The game source is plain ES modules under `game/src/`, each file with
one job:

| File | Job |
| --- | --- |
| `config.js` | tuning numbers, palette, fonts |
| `catalog.js` | the star system, sites and lore |
| `random.js` | seeded randomness and shared maths |
| `input.js` | keyboard and mouse |
| `world.js` | simulation, flight, scan rules, survey log, docking |
| `space-art.js` | procedural stars, planets, comet, station, site markers |
| `render.js` | camera, frame and ship/scan effects |
| `hud.js` | instrument panel, log, chart, title and ending cards |
| `audio.js` | synthesised ambience and effects |
| `shots.js` | the four fixed screenshot scenes |
| `main.js` | boot, input loop and screens |

## Licence

MIT. See `LICENSE`.

Every name, line of art, note of sound and rule here is original to this entry. The game itself
vendors no library, engine or asset, and makes no network request; `vendor/makefun-game.ts` is the
kit's unchanged hand-in library that `main.ts` uses to write the dossier.


---

<sub>Entered on [make.fun](https://make.fun/?ref=0pee88k3&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
