# 017 · Codex: drones, goggles and livelier patrols

> **Paste this** into Codex with model **GPT-6.2-Sol** (high), working in the local GhostLink folder, not a worktree:
> ```text
> Read AGENTS.md, agents/SHARED-FOLDER.md, then do agents/tasks/017-codex-drones-goggles-patrols.md from start to finish. Work directly on main in this folder: no new branch, no worktree. Two other agents are working in this folder at the same time, so stay in your lane and follow the borrowing rule exactly. Log start and finish with npm run log.
> ```

**Works on:** `main`, in place · **Runs alongside:** 016 (Gemini), 018 (Claude) · **Your port:** 5182

**Lane:** `src/game/ai/**`, `src/game/items/**`, `src/game/drones/**` (new), `src/game/level/patrols.ts`, `src/game/render/dronesView.ts` (new), `src/game/render/goggles.ts` (new), `src/game/render/itemsView.ts`, `src/game/render/itemEffects.ts`, `src/game/render/signals.ts`, your report and screenshots.

**You will need to borrow** (small hooks only, see `SHARED-FOLDER.md`): `sim/simulation.ts` and `stealth/index.ts` (Claude), `render/gameView.ts` and `audio/estateAudio.ts` (Gemini). Keep all the logic in your own files, so each hook is a few lines.

## Goal

The outside of the estate feels empty and mechanical: lone guards walking back and forth between two points. Make it feel watched and lived in, without crowding it.

## 1 · Outdoor patrols (`level/patrols.ts`)

- There are 12 outdoor guards. **Never go above 14.**
- **Two pairs** who walk side by side, talk, stop together and move on. Prefer re-using existing guards. If one goes down or hears something, the other reacts. They split up to investigate and meet again afterwards.
- Replace back-and-forth lines with rounds that have a reason: checking a gate, a smoke under cover, sheltering from the rain, looking over the water, meeting another guard and swapping a few words. Vary the waiting times so they can't be read like a clock, but keep it repeatable (seeded, no `Math.random`).
- Leave gaps a patient player can use. The docks stay a gentle start: two lone guards, no pairs, no drones.
- **Stay out of the ground reserved for buildings.** They are being redesigned right now: x 86–154, z 11–53 · x 20–75, z 87–131 · x 163–216, z 87–131. Walk around it, not through it. Add a test.
- Set `GuardState.gesture` (`sim/types.ts`) for these small acts. Claude is animating them.
- Two guards sharing a route need a clean way to say so in `patrols.ts`. `estate.ts` belongs to Gemini: borrow it once if you must change how patrols are loaded.

## 2 · Drones

- **Three drones** patrolling the roads and garden paths, about 6 m up. Slow, smooth, a little unsettling. A visible searchlight sweeps the ground ahead of them.
- They see what their searchlight cone covers, through the same `perceive` rules as cameras: darkness, crouching and movement all matter. From above, low cover doesn't hide you. Roofs, solid walls and smoke do.
- They have no weapons. Spotting fills up as it does for cameras. When full, the drone calls guards to that spot and hovers over it for about 8 s, following slowly, then returns to its route.
- **Fair warning:** you hear one before you see it, and see its light before it sees you.
- **Ways to beat them:** pistol, 2 hits (loud; it crashes and guards come to look). EMP grounds it for good. Tranq darts do nothing. The phone can switch it off for `REMOTE_HACK_SECONDS`, sharing the camera hack's cooldown.
- **On the phone:** send each one as a device of type `'drone'` (already in the contract) in the `exterior` zone, with position, facing, fov, range, `state.mode` and the `disable` action. Claude draws it on the map. Drones fly on a network the player already controls, so showing them live is intended.
- Keep them away from the docks, the reserved ground and anything taller than they fly.
- Report them to `Simulation.watchers()` (Claude adds it in 018), so the on-screen awareness arc covers them. If it doesn't exist yet, do this last.
- Model: small, angular, dark, four rotors, one red light. Built in code.

## 3 · Goggles

Item kinds `'night-vision'` and `'thermal'` already exist, with names and icons. Gemini places the pickups. **Equipping one puts it on. Switching away takes it off.** That means you can't aim a weapon while wearing them, and that trade-off is the balance: no battery.

- **Night vision:** dark places become clearly readable in green, with grain and a soft edge. Lamps, flashlights and lightning bloom painfully bright, so it's a poor choice in lit areas.
- **Infrared:** the world goes cold and dim. People, running machines, cameras and drones glow as heat. Visible up to 40 m in the open and through walls within 12 m. Knocked-out guards stay warm, dead ones cool down over about a minute. Wearing it does **not** tag anyone: tagging still needs binoculars or a feed.
- It must be obvious when they're on and how to take them off. A short, quiet sound for each.
- They change only the desktop picture, never the phone's camera feed, and never how guards see you.
- Do the picture in `render/goggles.ts` as one extra full-screen step, with one hook in `gameView.ts`. Gemini is reworking the light at the same time, so don't depend on exact brightness values.

## Rules that must hold

- The simulation stays headless and repeatable. Numbers live in one config file per system.
- 60 fps on a MacBook Air M3 at medium quality.
- No model files, downloads or new dependencies.
- Contract changes: optional fields only, listed in your report.

## Tests

Cover at least: pairs stay together, split and regroup; nobody walks on reserved ground; at most 14 outdoor guards; a drone sees over low cover but not through roofs or smoke; darkness slows its spotting; it calls guards, hovers and returns; pistol, EMP and phone hack each work; goggles on, off and lost on restart; wearing them never changes `perceive`.

## Done when

- You have watched each patrol and drone do a full round in the real game, been spotted by a drone and escaped it, beaten one in each of the three ways, and worn both goggles indoors and out.
- `npm test`, `npm run typecheck` and `npm run build` pass.
- Report in `agents/reports/017-codex-drones-goggles-patrols.md`: what changed, every tuning number, every borrowed edit, screenshots, and what you couldn't check.
