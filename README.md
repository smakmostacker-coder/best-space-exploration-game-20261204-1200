# best-space-exploration-game-20261204-1200

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/smakmostacker-coder/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/smakmostacker-coder/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Ember Belt** — a deep-space survey game. Pilot the survey ship Kestrel-9 through the Ember Belt: six uncharted worlds, one tank of fuel, twelve minutes on the mission clock. Fly to a world, slow down, hold E to survey it — every survey fills the cargo hold with helium-3, xenocryst, water ice and relics, and writes itself into the discovery log. Chart all six before the clock runs out, dodge the asteroid belts, and dock at Hearthgate Station to refuel and repair. Win by completing the survey catalog; lose by running the clock out, breaching the hull, or drifting out of fuel between the worlds.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — or serve `game/` with any static server and open `game/index.html`. The game plays offline in desktop Chrome with keyboard and mouse, no network requests: WASD / arrows thrust, E survey, click a world to target it, F autopilot, P pause, M mute, R restart.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` (Node 22, standard library only).
- `game/` — the playable game as static files: `index.html` plus `src/` modules (world, sector, physics, rendering, input, sound, screenshot staging).
- `screenshots/` — four real renders of the game's own code: title, in-flight navigation, a survey in progress, and the completed catalog.
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.
- `shots.json` — the `?shot=` scenes each screenshot was staged from.

---

<sub>Entered on [make.fun](https://make.fun/?ref=smakmostacker-coder&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
