# AETHER DRIFT — A Deep-Space Expedition

An original space exploration game built for the make.fun bounty
**"Make the best space exploration game"** (reward $175, ends 7 Dec 2026 19:00 WIB).

Year 2187. The survey ship *SS Meridian Kestrel* has crossed the Aether Gate into
the uncharted Reach — seven worlds, two lonely stations, and a gate home that only
wakes for six Xenocrystals. Chart the worlds, mine them, trade, survive, and come home.

## How to play

Open `game/index.html` in a desktop browser (Chrome recommended). No server, no
internet connection needed — the game plays fully offline from its own files.
(Or serve the folder with any static server, e.g. `python3 -m http.server`.)

| Control | Action |
|---|---|
| W / ↑ | Thrust |
| A D / ← → | Steer |
| S / ↓ | Brake |
| E (hold) | Scan a planet / mine a planet or asteroid |
| E (press) | Dock at a station / investigate an anomaly |
| Click | Autopilot to that point |
| Mouse wheel | Zoom |
| B | Rescue beacon (costs 100 cr, only when fuel is critical) |
| P | Pause · M | Sound on/off · H | Help |

## Goal

1. **Chart all 7 planets** — fly close and hold E to scan.
2. **Collect 6 Xenocrystals** — mine crystal-bearing worlds, or salvage the derelict.
3. **Pass through the Aether Gate** — it wakes once 6 crystals are aboard.

Fuel burns when you thrust. Refuel at stations (buy it) or by skimming the gas
giant Brume. Sell ore at stations. Watch your hull around Pyrrhos, the star,
asteroids, and pirate drones. Your expedition is saved automatically in the
browser (Continue button on the title screen).

## Files

- `main.ts` — Node 22 entrypoint the grader runs; verifies the game files,
  checks for external URLs, and writes the playable game to `out/`.
- `game/index.html` — the game page (HUD, log, screens).
- `game/style.css` — visual theme.
- `game/game.js` — the whole game: world, physics, mining, trading, events.
- `screenshots/` — 4 real renders of the game running in a desktop browser.
- `LICENSE` — MIT.
- `BUILD_NOTES.md` — how this entry was built (build process / transcript notes).

## Submitting (owner's steps — not done by the builder)

1. Create a **public GitHub repository** (created after the competition opened)
   and commit this folder as its root, under the MIT license.
2. Download the competition kit from
   `https://make.fun/c/best-space-exploration-game-20261204-1200/kit` and copy
   `vendor/makefun-game.ts` from the kit **unchanged** into the repo.
3. Make the transcript bundle with the kit CLI
   (`node cli/makefun.mjs bundle --repo . --out transcripts.tar.gz`, plus the
   system prompt / session files), then run
   `node cli/makefun.mjs check --kit . --repo . --transcripts transcripts.tar.gz`.
4. Submit with the kit CLI before the deadline, signing with a Solana wallet
   on the account (`node cli/makefun.mjs submit --keypair <file>`), with
   `.makefun/owner.json` naming that wallet.
5. Claim any reward from the escrow to the same Solana wallet once results post.

The builder did **not** register, log in, or submit anything — this folder is the
built entry, ready to be submitted by its owner.
[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/tespenz-dev/aether-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/tespenz-dev/aether-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
