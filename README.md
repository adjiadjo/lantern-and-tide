# LANTERN & TIDE — Duel on the Drowned Lighthouse

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/adjiadjo/lantern-and-tide/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/adjiadjo/lantern-and-tide/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

BRYN, the Lantern Knight (brass and gold, war-hammer and lantern-shield), duels MIRE, the Tidecaller (teal and indigo, trident-whip), on a dusk lighthouse cliff above a grey sea. It is a complete two-player fighting game: four distinct moves per fighter with different reach, startup and recovery, blocking with a guard meter and guard-break, hitstop with sparks and damage numbers, a Surge meter that turns the next special into a screen-freezing elemental clash when both Surge specials meet, and a best-of-3, 60-second round structure that ends in a K.O. banner and a win screen with rematch. Everything is drawn procedurally on a canvas — no external assets, no network, no build step.

## Controls

| Action | Player 1 — BRYN | Player 2 — MIRE |
| --- | --- | --- |
| Move left / right | A / D | ← / → |
| Jump | W | ↑ |
| Block (hold away from opponent) | S | ↓ |
| Light attack | F | , (comma) |
| Heavy attack | G | . (period) |
| Special / Surge | H | / (slash) |

Mouse is for menus only: Start, character-swap, Rematch and Pause. Press R on the win screen to rematch. Playing alone, Player 2 is a simple CPU dummy so the game is demonstrable solo.

## How to run

Requires Node 22 (standard library only, no dependencies):

```sh
node serve.ts
```

Then open http://localhost:8080 in a browser. To use a different port: `node serve.ts --port 9000`.

## How to build the entry

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into the output directory and writes `dossier.json` there.
