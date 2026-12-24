# 014 · codex: Make it a proper game — report

> **This task is done. Do not start or resume it.** Codex built stages A to E and ran out of usage while testing. Claude Code reviewed, finished and tested it, and wrote this report.

**Agent · model:** codex · GPT-6.3-Astra (high), finished by claude · Claude Opus 5.6
**Branch / commits:** `main` · Codex: 3395945 (A), 266e806 (B), a46a2d1 (C), d52ad15 (D), c4a98ec (E), cd55649, de6a1c5, e501704 · Codex's unsaved work, committed by Claude: ff8dada · finishing touches: the commit with this report
**Started / finished:** 2026-12-24 04:47 / 2026-12-24 05:43

The mission can be finished from the title screen, including after being shot. 210 tests, typecheck and build pass.

| | |
|---|---|
| Title, link phone, options, pause | ![](014-screens/menus.jpg) |
| Alert, evasion, caution, end screen | ![](014-screens/hud.jpg) |
| Main house, warehouse, cage, pump house, dungeon | ![](014-screens/buildings.jpg) |
| Rescue, with the phone unlocking the cage | ![](014-screens/rescue-with-phone.jpg) |
| Phone camera feeds (first nine) | ![](014-screens/feeds.jpg) |

## What changed (Codex, by stage)
- **A · Rules:** five health, guards that warn before shooting, headshots, 45 s sleep, smoke, medkits, the alert ring's data, remote camera hack, score.
- **B · Screens:** title, pause, options, controls, end screen, and a HUD that fades when not needed.
- **C · Estate:** hand-made plans for the three buildings in `level/house.ts`, `warehouse.ts` and `pumps.ts`; the caged prisoner; the empty dungeon.
- **D · Polish:** no pop-in, floating pickups, moving doors, staged climbs, lightning, skyline.
- **E · Characters:** the coat-and-pakol operative, taller guards, the prisoner.
- **Unsaved when it stopped:** see-through cage gate, villa stair railings, cleaner feeds, and a fix for a phone released while the game is paused.

## What Claude changed to finish it
- **Rooms were almost black** outside the pool under each lamp. Each building now has its own bounced light: warm house, cold blue warehouse, green pump house. It drops when the lamps near you are off. The dungeon stays nearly black. (`render/gameView.ts`)
- **Building fronts were black** as you approached from the dock. The moon now lights that side, and distant haze is close to the sky colour.
- **Phone feeds** are brighter, so guards stand out, mostly outdoors.
- **Flickering floor patches upstairs:** wall tops from the floor below sat at exactly floor height. They now end just under it. (`render/levelMesh.ts`)
- **Old breach name removed:** the desktop phone uses `Breach` directly and the `SignalWeave` stand-in is deleted.

These are visual only. How visible you are to guards has not changed.

## How it was tested
A scripted player pressed the real keys and moved the mouse in Chrome, with a human-like delay and imperfect aim. It knows the map, so it is faster than a new player. Nothing was moved or changed through the console.

| Run | Result |
|---|---|
| Sneaking, evidence only | Complete, 3m 3s, never hit, 11 knockouts, 800 points |
| Shot first, prisoner rescued with the phone paired, then evidence | Complete, 3m 28s, down to 2 health, 11 knockouts, 1000 points |
| Shot first, evidence only (final build) | Complete, 1m 25s, down to 2 health, 600 points |

The first two ran just before the last feed and floor fixes. The final build ran at 59–60 fps on medium at 1280×720.

About 30 more missions ran without graphics to check balance. Careless players who fought back finished. One who never fought back died in the vault. Taking the colonel's key was tested this way only.

## Tuning numbers
All in `stealth/config.ts`.

| | |
|---|---|
| Health | 5; 0.6 s safe after a hit; own C4 costs 3 |
| Guards | shoot within 18 m, 0.8 s warning, 1.2 s between shots, two at once |
| Body shots | 2, heavies 3; headshots drop anyone |
| Sleep | 45 s, stirring for the last 5 |
| Smoke | 3.5 m for 7 s |
| Losing you | 8 s chase, then 10 s search |

## Not checked
- By a person: feel, difficulty, sound and mouse look.
- Climbing, window and drain animations were not watched closely.
- Low and high graphics settings, and Safari.
- The operative was not compared side by side with image 03.

## Edits outside the lane
`src/phone/hacking/SignalWeave.tsx` deleted, `AGENTS.md`, the board and the card. No contract changes.

## Unsure about / follow-ups
- **It may now be too easy.** Guards rarely hit someone who keeps moving in the dark. If so, raise `dark` (0.16) or `baseAccuracy` (0.88).
- The villa still looks darker from outside than the glowing limestone in image 06.
