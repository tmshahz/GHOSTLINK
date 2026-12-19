# 003 · Codex: guard brain, perception, cameras, tracking, and items that work

> **Paste this** into Codex with model **GPT-6.3-Astra**, effort **high**:
> ```text
> Read AGENTS.md and agents/README.md, then do agents/tasks/003-codex-guard-brain-and-items.md. Create and work on branch codex/003-guard-brain-and-items. Commit after each part. Log start and finish with npm run log, and write your report to agents/reports/003-codex-guard-brain-and-items.md.
> ```

**Branch:** `codex/003-guard-brain-and-items` (from `main`; commit there; never merge into `main`)
**Lane:** `src/game/ai/**`, `src/game/stealth/**`, `src/game/items/**`, a new `src/game/render/itemEffects.ts`, plus a **one-line hook-up** of it in `src/game/render/gameView.ts`. Small *additive* edits to `src/game/sim/types.ts` and `src/game/sim/simulation.ts` are allowed when genuinely needed: list every one in your report. Don't touch `src/shared/**`, `src/phone/**`, `server/**` or level data.
**Runs alongside:** 004, 005 (phone only, no shared files). **No new dependencies.**

**Budget note from the owner:** Codex usage is limited. Work in the three parts below, in order, and **commit after each part** so finished work is safe if the run stops early. Part A matters most.

## Read first

1. `AGENTS.md`: architecture, conventions (metres, `x` east / `z` south, angles `(cos a, sin a)`), lanes.
2. `docs/GHOSTLINK_MASTER_BRIEF.md` §12 (stealth), §13 (AI states), §14 (guards and cameras), §15 (alert model), §8.4 (information rules), §19–20 (equipment, no-kill), §4.3–4.5.
3. Code: `src/game/sim/types.ts` (`GuardSystem`, `StealthSystem`, `SimContext`, `PlayerState`), `src/game/sim/simulation.ts` (call order, kit, `lightAt`), `src/game/sim/world.ts` (`moveCircle`, `hasLineOfSight`, `roomAt`, `isWalkable`, doors), `src/game/level/annex.ts` + `legend.ts` (the map), and the placeholders: `src/game/ai/index.ts`, `src/game/stealth/index.ts`, `src/game/items/index.ts`.
4. Run it: `npm run dev`, open localhost:5173, press Enter. Press **`** for the debug overlay (moods, suspicion, light, sounds, vision cones). `window.ghostlink.sim` is in the console.

## Context

The map is the Obsidian Annex ground floor: a rainy night yard → a building with seven rooms. There are **3 guards** (`g1` night guard: security room + corridor; `g2` yard patrol with flashlight; `g3` dock hand: bay, storage, break room, no flashlight), **3 cameras** (stairwell, dock exterior, corridor) and pickups: a **tranq pistol** (office), **tranq darts** (break room), **noise-makers** (storage, yard), an **EMP** (server room, behind a door locked by the security net). The player wins by reaching the stairwell `X` in the security room.

Right now guards walk their routes blind, cameras see nothing, and items can be picked up and equipped but do nothing. **Your job: make being seen, heard and caught real, readable and fair, and make the kit work.**

There's no detection meter on the desktop (brief §7). Players read danger from what guards *do* and *say* (`GuardState.bark` shows as a subtitle). Precise info goes to the phone via `StealthSystem.trackedEnemies()`.

Tick order (`Simulation.step`): player moves, emits footstep sounds, picks up items → if the player clicked, `items.use(...)` → `items.update` → `guards.update` → `stealth.update`. `dt` is scaled game time (0.25× while the player is uplinked to the phone, and guards keep acting then). Keep the three factory signatures: `createGuardSystem`, `createStealthSystem`, `createItemSystem`.

---

## Part A: perception, guard brain, pathfinding (commit when green)

### A1. Perception (`src/game/stealth/perception.ts`), shared by guards and cameras
Pure function: observer (eye position and height, facing, fov, range, alertness, optional flashlight cone) + player → visible? + suspicion rate. Brief §12.1:
```text
rate = baseVision * distanceFactor * lightFactor * movementFactor * stanceFactor * alertnessFactor
```
- Line of sight: `world.hasLineOfSight(eye, player, { lowCoverBlocks: player.stance === 'crouch' })`.
- Light: `ctx.lightAt(player.position)`. **`player.flashlight` on → treat light as ≥ 0.6**, and a guard who can see the *beam* (the player's torch pointing roughly at the guard within ~8 m and line of sight) gets suspicious even if the player is in the dark. A **guard's** flashlight cone (±0.42 rad, 9 m) lights the player to ≥ 0.8.
- Movement from `player.velocity` (still < walk < sprint). Stance: crouch is much harder to see. Peripheral vision is weaker than central. Nothing outside the fov or beyond range.
- All tunables in `src/game/stealth/config.ts`, one comment each.

**Feel targets** (encode as tests; guard standing, facing the player):

| Situation | Expected |
|---|---|
| Player still, dark (light ≤ 0.15), 6 m | Not fully spotted within 3 s (may get *suspicious*) |
| Player walking, bright (≥ 0.7), 5 m | Spotted (suspicion → 1) in ~1.0–1.6 s |
| Player crouched behind low cover | Never spotted |
| Player within 1.5 m in front, any light | Spotted in < 0.5 s |
| Player directly behind, walking | Not seen (may be heard) |
| Player in darkness with flashlight on, 7 m | Spotted within ~2 s |

### A2. Hearing
Read `ctx.sounds`. A guard hears a sound inside its `radius`; with no line of sight, the radius is halved. Quiet (footstep) → *suspicious*, turn toward it. Loud (`sprint`/`impact`, intensity ≥ 0.7) → *investigate* the spot.

### A3. Guard brain (`src/game/ai/`)
A finite-state machine (brief §13) on `GuardState.mood`: `patrol → suspicious → investigate → search → alert → returning → patrol`, plus `down`. Suspicion (0..1) builds from perception and decays when unseen.
- **patrol:** authored route (`route`, `loop`, `wait`, `look`) at ~1.35 m/s, using pathfinding between points.
- **suspicious** (≥ ~0.35 or a quiet sound): stop, face the stimulus, bark. Suspicion reaches 1 → *alert*. Quiet for ~2 s → *investigate* the last stimulus.
- **investigate:** path there, look around ~3–4 s. Strong evidence → *search*, else *returning*.
- **search:** check 2–4 reachable points within ~6 m (prefer the same room: `world.roomAt`) for ~10 s → *returning*.
- **alert:** `ctx.raiseAlert(2, …)`. Run (~3.4 m/s) to the last seen position, keep tracking while visible. Within ~1 m with line of sight → `ctx.failMission('Caught by <guard name>')`. Lost for ~8 s → *search*.
- **returning:** path to the nearest route point, resume patrol.
- **Radio:** when a guard goes *alert*, other guards within ~20 m (or all, if alert level ≥ 2) go *investigate* the reported position, and `ctx.say('intercept', '<short radio line>')` puts it on the phone's comms feed.
- **Camera sighting** (from A/B cameras): nearest guards run to investigate. You choose how stealth and AI share it (a blackboard, or a stimulus channel added to `SimContext`); document it.
- **Disabled camera:** a guard with line of sight to a `disabled` camera within ~6 m becomes suspicious and goes to look at it (once per disable). Bark e.g. "Camera's dead…".
- **Locked door in the way:** if a path is blocked by a door that got locked, the guard waits ~2 s, barks, and re-paths (or returns).
- **Barks:** `GuardState.bark = { text, until }` (~2.5 s) on transitions. Short, grounded, original lines, a few variants each.
- Keep `speed`, `facing`, `flashlightOn`, `visionRange` and `visionFov` updated (the renderer uses them).

### A4. Pathfinding (`src/game/ai/pathfinding.ts`)
Grid A* over walkable tiles (respects locked doors at query time): 8-directional, no corner cutting, smoothed paths. Cache where useful. Never end up inside a blocked tile.

### A5. Cameras (`src/game/stealth/cameras.ts`)
Each `online` camera runs perception from `def.height`, facing `rt.facing`, with `def.fov` and `def.range`. Low cover only hides a crouched player more than ~3 m away. Per-camera suspicion; at 1 → `ctx.raiseAlert(1, 'camera')` + sighting for guards + an intercept line. `disabled`/`looped` cameras see nothing.

### A6. Ghostlink tracking (`trackedEnemies(time)`)
Information must be earned (§4.3, §8.4). A guard is **confirmed** while an **online** camera in a zone Ghostlink owns (`ctx.zones`) sees them. When it stops seeing them they become **stale** at the last position with `lastSeenAt`, and drop off after 30 s. Never return the full guard list. (Disabling a camera blinds Ghostlink too; keep that trade-off.)

**Part A tests:** (1) each guard completes two full route loops: always walkable, never stuck > 3 s; (2) the six feel targets; (3) a sprint 5 m behind a guard → *investigate*; a crouch-walk there → not; (4) walking into `g1`'s lit path → *alert* → mission `failed`; (5) the stairwell camera spots a player standing under the stairwell light → alert ≥ 1, and the same with the camera `disabled` → no alert; (6) tracking confirmed → stale → empty without the zone; (7) hearing through walls is weaker.

**Commit:** `Part A: perception, guard brain, pathfinding, cameras, tracking`.

---

## Part B: items that work (commit when green)

Implement `src/game/items/` behind `createItemSystem(level)` (`use(use, ctx)` returns true when a round or charge is spent; the sim then decrements the count).
- **Tranquilizer pistol:** fires toward `use.aim` (max 12 m). The dart hits the first guard within ~0.45 m of the shot line that has line of sight; walls stop it. A hit guard staggers ~1.5 s, then goes `down` (asleep) for **90 s**, then wakes into *search* ("Ugh… who…?"). Shot sound: suppressed (`impact`, radius ~2.5). A miss makes a small impact noise where it lands (radius ~3). No-kill friendly (brief §20).
- **Bodies:** a guard who sees a `down` guard → *alert*-level reaction: run to the body, bark "Man down!", raise alert 1, and search the area. (Hiding bodies comes later.)
- **Noise-maker:** thrown to `use.aim` (max ~9 m; if the line is blocked, it lands where it hits). After ~0.6 s flight, emit `impact` (radius ~8, intensity 0.8). Guards investigate.
- **EMP:** thrown like the noise-maker. On landing, **cameras and lights within 5 m** go out for **15 s** (cameras: `mode = 'disabled'`; lights: off, then restore their previous state). Guards nearby become suspicious ("Lights just died…"). No network trace (it's physical).
- Use `ctx.say('system', …)` for short confirmations (e.g. "Dart hit: Night guard down.").
- **Effects:** fill `ItemSystem.effects` (dart tracer, thrown arc, EMP pulse) and render them in a new `src/game/render/itemEffects.ts` (thin cyan tracer, small arcing object, expanding ring). Hook it into `GameView` with one line. Keep it cheap and subtle.
- The guard `down` pose already exists in `GuardView`.

**Part B tests:** a dart at a guard 6 m away with clear line of sight → `down`, then awake after 90 s; a dart through a wall → no hit; a noise-maker → the nearest guard investigates the landing point; an EMP disables a camera in radius for 15 s and restores lights afterwards; a guard seeing a downed guard raises alert ≥ 1.

**Commit:** `Part B: tranq pistol, noise-maker, EMP, bodies`.

---

## Part C: polish pass (only if budget remains)

- Tune the numbers by actually playing (`npm run dev`). Report the final values.
- Guards turn their heads while walking (small idle scan) so stealth reads alive.
- Performance: 3 guards + 3 cameras well under 1 ms per tick. No allocations in hot loops beyond trivial ones.

## Done when
- `npm run typecheck` and `npm test` pass (the existing 19 tests too).
- Playing: guards patrol and react believably; you can sneak in the dark and crouched; you get noticed walking through light or with your flashlight on; you can get caught; cameras see you unless breached or EMP'd; tranq, noise-maker and EMP work; the phone shows confirmed/stale guards after breaching the security net from the office terminal (press **P** for the desktop phone fallback).
- Committed on `codex/003-guard-brain-and-items`.

## Report (write to `agents/reports/003-codex-guard-brain-and-items.md`, use `agents/templates/report.md`)
1. What you built, file by file. 2. A tuning table and the reasoning. 3. Every edit outside your lane. 4. What you'd change in the level (Claude Code owns it). 5. How to try it in 60 seconds. 6. What's left if you stopped early.
