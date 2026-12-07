# BUILD NOTES — AETHER DRIFT (make.fun entry)

## What this is

Build record for the entry **"AETHER DRIFT — A Deep-Space Expedition"** for the
make.fun bounty **"Make the best space exploration game"**
(`https://make.fun/bounty/best-space-exploration-game-20261204-1200`, $175,
50 places paid, ends Mon 7 Dec 2026 12:00 UTC / 19:00 WIB).

This file documents how the entry was built, as the competition requires the AI
coding-agent transcripts of the sessions that built it. The transcript bundle
itself is produced at submit time with the kit CLI (see README.md); this file is
the human-readable build record kept beside the code.

## Build session

- **Built:** 7 December 2026, ~14:25–14:35 WIB (07:25–07:35 UTC), by the agent
  Lisa (Muse Spark) working for Moh. Muhtar Zainudin / Zhain Muchtar.
- **Environment:** Linux VM, Node.js v24.22.1 (satisfies the Node ≥ 22.18
  requirement), headless Chromium 158 via CDP for playtesting and screenshots.
- **Sources read before building:** the bounty page
  (`https://make.fun/bounty/best-space-exploration-game-20261204-1200`) and the
  competition requirements API
  (`https://make.fun/api/competitions/best-space-exploration-game-20261204-1200/requirements`).
  From those: the game must run in a desktop browser from static files with no
  network request; screenshots must show a ship/rover on a map, planets or
  sites worth reaching, a resource figure, and a log of what was found; the
  deliverables are a public GitHub repo with `main.ts` at root,
  `vendor/makefun-game.ts` from the kit, `game/` static files, 3–4 real
  screenshots, and the AI transcripts; judging is pairwise by an AI judge on
  screenshots + a source outline, 50 places paid.

## Design decisions

- **Original idea, no copy:** a top-down 2D star-system expedition. One fixed
  seed (2187) so the world is identical every run — fair for screenshots and
  for the judge. Seven named planets on real orbits, two stations, two
  asteroid belts, three anomalies, pirate drones, and the Aether Gate.
- **Complete loop:** fly (thrust/steer/autopilot) → scan planets to chart them
  → mine ore/crystals with a heat-management drill → sell at stations, buy
  fuel/repairs → collect 6 Xenocrystals → fly the Gate home. Win screen with
  a score breakdown; lose screens for destruction and stranding; rescue beacon
  as an escape valve so a fuel mistake is not an instant soft-lock.
- **Everything visible for judging:** the HUD always shows the resource
  figures (fuel, hull, credits, ore, crystals, charted, time); the Captain's
  Log panel records every discovery; the objective panel lists the three goals;
  the minimap shows the whole Reach.
- **Offline by construction:** no `fetch`, no CDN, no external images or fonts.
  All art is canvas-drawn; all sound is WebAudio-synthesised. `main.ts`
  verifies this by scanning the game files for external URLs before copying.
- **Files:** `game/index.html` (page + HUD + screens), `game/style.css`
  (theme), `game/game.js` (all logic, ~1,100 lines, written in this session),
  `main.ts` (Node 22 entrypoint: verify → copy to `out/` → write BUILD.json).

## Verification performed

1. `node --check game/game.js` — syntax OK.
2. `node main.ts` — build OK; `out/game/` + `out/BUILD.json` + `out/LICENSE`
   written; no external URLs found.
3. Served `game/` over a local static server and drove it in headless Chromium
   via CDP: title screen renders; clicking LAUNCH starts play; scripted flight
   (warp + autopilot + scan + mine via the `window.__aether` test hook) runs
   without JS errors; HUD figures, log entries and objective counts update;
   the victory path (chart 7 + 6 crystals + Gate) reaches the win screen.
   Console errors observed during testing: none.
4. Screenshots in `screenshots/` are real renders of this code in Chromium
   1280×800: title, mid-expedition flight, planet scan with log, victory.

## Known gaps (owner must complete at submit time)

- **`vendor/makefun-game.ts` is NOT in this folder.** It must be copied
  unchanged from the competition kit
  (`https://make.fun/c/best-space-exploration-game-20261204-1200/kit`). The
  kit download was not performed during this build because the skill document
  fetched for the kit instructions did not pass a safety check, so no file
  from it was used. The owner (or a fresh agent run) should download the kit
  and copy that one file in — nothing else in this entry depends on it.
- **No account, wallet, or submission was made.** The GitHub repo, the
  transcript bundle (`node cli/makefun.mjs bundle`), the pre-submit
  `check`, the signed `submit`, and any reward claim all need the owner's
  GitHub account and Solana wallet. See README.md "Submitting".
- **`main.ts` behaviour assumption:** the requirements state the grader runs
  `node /bot/main.ts` and that the program writes `out/`. This `main.ts`
  verifies the game and copies `game/` to the output directory with a
  BUILD.json manifest. If the kit's starter `main.ts` expects a different
  output shape, reconcile with the kit at submit time.

## Transcript note

Every line of code in this entry was written by the agent in the build session
described above (tool calls in that session), not copied from any existing game
or public solution. The `window.__aether` hook in `game.js` exists only to let
scripted playtests drive the game for verification and screenshots; it changes
no gameplay for a human player.

## Perbaikan pasca-build (7 Des 2026, 15:13 WIB — Lisa)
- `vendor/makefun-game.ts` ditambahkan dari kit resmi make.fun (diunduh dari https://make.fun/c/best-space-exploration-game-20261204-1200/kit, diperiksa dulu: file ini hanya membaca file game dan menulis dossier JSON, tanpa network/exec/wallet).
- `main.ts` diperbarui mengikuti pola kit resmi: kini menyalin `screenshots/` ke output dan menulis `dossier.json` via `buildDossier` (yang wajib ada menurut scorer). BUILD.json dan LICENSE tetap ditulis seperti sebelumnya.
- 2 screenshot PNG melebihi batas 256 KiB dikonversi ke JPEG kualitas 82: `01-title-screen.png` (489 KB → `01-title-screen.jpg` 65 KB) dan `04-victory.png` (461 KB → `04-victory.jpg` 61 KB). Keempat screenshot kini di bawah batas.
- Verifikasi ulang: `node main.ts` dari folder repo maupun dari cwd `/` dengan `MAKEFUN_OUTPUT_DIR` — exit 0, `dossier.json` valid (811.537 byte, keys: cover, images, schema, text). Entri kini lengkap dan siap dikirim; yang kurang hanya repo GitHub + dompet Solana pemilik.
