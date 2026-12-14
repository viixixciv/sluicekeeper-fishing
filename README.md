# sluicekeeper-fishing

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/viixixciv/sluicekeeper-fishing/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/viixixciv/sluicekeeper-fishing/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**SLUICEKEEPER — fish the flood you make.** Four terraced pools (Upper
Reservoir, Mill Race, Reed Flats, Lower Basin) are joined by three sluice
gates. Opening a gate takes 10 seconds and moves water for 20: one pool
floods, its neighbour drains, depth/flow/temperature change on screen,
and fish visibly migrate with the current. Every bite table is a live
function of spot × depth × flow × phase, so the water you move rewrites
what bites where — and every flood has a victim next door.

The centre of the game is a priced dilemma. At Dusk on the Reed Flats,
with an order for 2 Basin Carp (180c each, 420c bonus) and 90 seconds of
phase left, two chips price the choice from the exact model the cast
rolls against (bite % per cast, depth snapshotted at cast start, fight
success carp 85% / eel 75%):

- **HOLD THE WATER** — 6 casts, carp bite 22%/cast, eel 4%:
  EV **441.3c**, P(order complete) 31.3%.
- **OPEN GATE B** — 10s at the gate, 5 casts (first snapshots the
  mid-transfer depth: eel 11% / carp 14%, then eel 18% / carp 6%):
  EV **446.5c**, P(order) 3.5%.

The gap is 1.2% — a real dilemma. Catch one carp first (order 1/2) and
the optimum flips: HOLD 608.7c vs OPEN 551.5c. Press **E** in game for
the full arithmetic, bite sequences and fight-rate sensitivity.

## How it plays

- **Clock:** 1 real second = 1 game minute. Dawn → Midday → Dusk →
  Night, 90s per phase; a cast cycle is 15s, so a fresh phase holds
  exactly 6 casts. Seven days, three priced orders a day, a 5,000c
  keeper's quota, and a day audit that shows what each day was worth.
- **24 species**, 6 homed at each pool, each with its own silhouette,
  behaviour (runner / diver / thrasher), preferred depth/flow/phase and
  price; preferred-phase fish sell ×1.6 (Glass Eel: 375c → 600c at Dusk).
  Open gates let neighbouring species migrate into a pool's table.
- **Fights are telegraphed:** REEL, RELEASE, SLACK LINE, HOLD STEADY.
  Hold Space/mouse to reel; wrong responses build tension toward a
  snapped line or shake the hook loose, and the catch log names the cause.
- **Gear:** 3 rods (bite chance), 3 baits (depth target), 2 lines
  (tension tolerance vs sensitivity) in the shop; upgrades move the real
  numbers and the EV chips recompute from the live table.
- **Keys:** Space cast / hold to reel · G gate B · 1–4 pools · E EV
  math · A atlas · S shop · T bite table · H help. Mouse works too:
  click pools, gate wheels and buttons. Fully offline static files,
  synthesized sound, no network requests.

## Run it

```sh
node serve.ts
# open http://localhost:8080 — Dusk on the Reed Flats, playable at once
```

Hand in / verify the dossier exactly as the grader builds it, and run
the engine tests (locked EV table, bite table, gate transfer, fights,
campaign clock):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node --test tests/engine.test.mjs
```

Screenshot scenes are deterministic staged states of the real engine:
`game/index.html?shot=cover|ev|table|audit&seed=7` (see `shots.json`).

## Layout

- `game/` — the playable game: `index.html`, `styles.css`, ES modules in
  `game/src/` (`data.js` species/spots/orders/gear + locked model
  constants, `engine.js` rules + EV model, `render.js` scene/HUD,
  `panels.js` overlays, `main.js` input + shot scenes, `audio.js`).
- `main.ts` — hand-in program; copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
  (copied unchanged from the make.fun kit).
- `screenshots/` — 4 real renders, 1280×720: cover dilemma, EV
  arithmetic, live bite table, day audit.
- `tests/engine.test.mjs` — 11 tests over the model and rules.
