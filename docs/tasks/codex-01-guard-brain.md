# Codex task 01: guard brain, perception, cameras, Ghostlink tracking

**Branch:** `codex/guard-brain` (create it from `main`; commit there; do not merge into `main`)
**Lane:** `src/game/ai/**`, `src/game/stealth/**`. You may also make *small additive* edits to `src/game/sim/types.ts` and `src/game/sim/simulation.ts` if you genuinely need them; list every one in your report. Do not touch `src/shared/**`, `src/phone/**`, `src/game/render/**`, `server/**`, or the level data.
**No new dependencies.**

## Read first

1. `AGENTS.md`: architecture, conventions (units, angles), lanes.
2. `docs/GHOSTLINK_MASTER_BRIEF.md` §12 (stealth systems), §13 (enemy AI), §14 (guard and camera), §15 (alert model), §8.4 (information rules), §4.3–4.5.
3. Code: `src/game/sim/types.ts` (the `GuardSystem` and `StealthSystem` interfaces you implement, plus `SimContext`), `src/game/sim/simulation.ts` (how and in what order they're called), `src/game/sim/world.ts` (collision, `hasLineOfSight`, `isIndoor`), `src/game/level/annexYard.ts` + `legend.ts` (the map), and the placeholders `src/game/ai/index.ts` and `src/game/stealth/index.ts`.

## Context

The milestone (brief §31): the player starts in a dark, rainy loading yard, enters the building, crosses a dark security room patrolled by one guard, breaches the security net from a terminal on their phone, disables the camera covering the exit, and leaves unseen. Right now guards walk their route blind and cameras see nothing, so there's no stealth yet. **Your job is to make being seen, heard and caught real, readable and fair.**

The desktop has no detection meter (brief §7). The player reads danger from what guards *do* (stop, turn, walk over, search, run) and *say* (`GuardState.bark`, shown as a subtitle). Precise information goes to the phone through `StealthSystem.trackedEnemies()`.

Simulation order each tick (`Simulation.step`): player moves and emits footstep `SoundEvent`s into `ctx.sounds` → `guards.update(dt, ctx)` → `stealth.update(dt, ctx, guards)`. `dt` is already scaled game time (it is 0.25× while the player is uplinked on the phone, and guards keep moving during that).

## What to build

Keep the two exported factory signatures: `createGuardSystem(level)` in `src/game/ai/index.ts` and `createStealthSystem(level)` in `src/game/stealth/index.ts`. Split the code into readable modules behind them.

### 1. Perception (`src/game/stealth/perception.ts`, shared by guards and cameras)

A pure function that takes an observer (position, eye facing, fov, range, alertness, optional flashlight cone) and the player, and returns whether the player is visible and how fast suspicion should build. Follow brief §12.1:

```text
rate = baseVision * distanceFactor * lightFactor * movementFactor * stanceFactor * alertnessFactor
```

- **Line of sight:** `ctx.world.hasLineOfSight(eye, player, { lowCoverBlocks: player.stance === 'crouch' })`. Crouching behind crates and desks hides you; standing doesn't.
- **Light:** `ctx.lightAt(player.position)` (0..1). A guard's **flashlight** lights the player: inside the beam (about ±0.42 rad, 9 m) treat light as at least 0.8.
- **Movement:** use `player.velocity` speed. Still < walking < sprinting.
- **Stance:** crouched is much harder to see.
- **Field of view:** full rate in the central cone, reduced in the periphery. Nothing outside the fov or beyond range.
- Put every tunable in `src/game/stealth/config.ts` with a one-line comment saying what it does.

**Feel targets** (encode them as tests):

| Situation (guard standing still, facing the player) | Expected |
|---|---|
| Player standing still in darkness (light ≤ 0.15) at 6 m | Not fully spotted within 3 s. May become *suspicious* |
| Player walking in bright light (≥ 0.7) at 5 m | Spotted (suspicion reaches 1) within about 1.0–1.6 s |
| Player crouched behind low cover (crate or desk between them) | Never spotted |
| Player within 1.5 m in front, any light | Spotted in under 0.5 s |
| Player directly behind the guard, walking | Not seen (hearing may still apply) |

### 2. Hearing

Each tick, read `ctx.sounds`. A guard hears a sound if it's within the sound's `radius`. If there's no line of sight between them, the effective radius is halved (walls muffle). A quiet sound (footstep) makes the guard *suspicious* and turn toward it. A loud one (`sprint`, `impact`, intensity ≥ 0.7) sends the guard to *investigate* the sound's position.

### 3. Guard brain (`src/game/ai/`)

A finite-state machine per brief §13, using `GuardState.mood`: `patrol → suspicious → investigate → search → alert → returning → patrol`. (`down` is reserved for takedowns later.) The guard keeps a **suspicion** value (0..1, on `GuardState.suspicion`) that builds from perception and decays when the player isn't seen.

- **patrol:** walk the authored route (`GuardDefinition.route`, `loop`), honour `wait` and `look`. Walk at about 1.35 m/s.
- **suspicious** (suspicion ≥ ~0.35, or a quiet sound): stop, turn toward the stimulus, bark. If suspicion reaches 1 → *alert*. If nothing more happens for ~2 s → *investigate* the last stimulus point.
- **investigate:** walk to the point (pathfinding), look around for ~3–4 s. Then *search* if the evidence was strong (a loud sound, or suspicion peaked above ~0.7), otherwise *returning*.
- **search:** check 2–4 reachable nearby points within ~6 m for ~10 s total, then *returning*.
- **alert:** the player is identified. Call `ctx.raiseAlert(2, ...)`. Run (about 3.4 m/s) to the player's last seen position, keep tracking while visible. If within ~1.0 m with line of sight → `ctx.failMission('Caught by the night guard')`. Lose the player for ~8 s → *search*.
- **returning:** path back to the nearest route point and resume *patrol*.
- **Camera sighting:** when a camera spots the player (section 5), the guard should run to investigate that position. You decide how the stealth system tells the guard system: a shared blackboard object, or a small stimulus channel added to `SimContext`. Document the choice.
- **Disabled camera (systemic touch):** if a guard has line of sight to a camera in mode `disabled` within ~6 m, it becomes suspicious and walks over to look at the camera for a few seconds ("Camera's dead…") before returning. Only once per disable.
- **Barks:** set `GuardState.bark = { text, until }` on transitions (about 2.5 s each). Short, grounded, original lines, a few variants per state. For example: suspicious "Hm?" / "Who's there?"; investigate "Checking it out."; search "I know someone's here."; alert "Contact! Intruder in the building!"; returning "…must be the rain."
- Keep `GuardState.speed`, `facing`, `flashlightOn`, `visionRange` and `visionFov` up to date. The renderer animates and draws debug cones from them.

### 4. Pathfinding (`src/game/ai/pathfinding.ts`)

Grid A* over `ctx.world` walkable tiles: 8-directional, no diagonal corner-cutting, string-pulled or smoothed so guards don't zig-zag. Cache paths per (from-tile, to-tile) where it helps. Patrol must use it too, so authored waypoints no longer need straight-line visibility. Guards must never end up inside a blocked tile.

### 5. Cameras (`src/game/stealth/cameras.ts`)

For each `CameraRuntime` with `mode === 'online'`: run perception from the camera position (`def.height` up), facing `rt.facing` (the sim already sweeps it), with `def.fov` and `def.range`. Cameras look down, so low cover only hides a crouched player farther than about 3 m away. Keep a suspicion value per camera. At 1, the camera has spotted the player: `ctx.raiseAlert(1, 'camera')` and notify guards with the sighting position. A `disabled` or `looped` camera sees nothing.

### 6. Ghostlink tracking (`StealthSystem.trackedEnemies(time)`)

Information must be earned (brief §4.3, §8.4):
- A guard is **confirmed** while an **online** camera **in a zone Ghostlink owns** (`ctx.zones`) can see them (same perception, with the guard as the target; guards don't crouch).
- When that stops, the marker becomes **stale** at the last confirmed position with `lastSeenAt`, then drops off after 30 s.
- Return only guards Ghostlink has information about, never the full list. Use `source: 'camera'`.

(Consequence worth keeping: disabling the exit camera removes Ghostlink's eyes on that room until it reboots.)

## Tests (vitest, colocated `*.test.ts` in your folders)

Use the real `Simulation` + `annexYard` where you can (set `sim.player.position` and stance, step the sim with fixed `1/60` steps). Make the logic deterministic with a seeded RNG.

Required scenarios:
1. Patrol completes two full loops of `g1`'s route: always on walkable tiles, never stuck for more than 3 s.
2. The five feel targets in the perception table.
3. A sprint 5 m behind a guard sends it to *investigate* toward the sound. A crouch-walk at the same spot doesn't.
4. A walking player in the guard's lit path → *alert* → mission `failed` when caught.
5. The exit camera (online) spots a player standing in the exit light → `alertLevel ≥ 1`. The same with the camera `disabled` → no alert.
6. Tracking: with `security` owned and the camera online, a guard in the camera's view is `confirmed`. After the guard walks out of view it's `stale` with the right `lastSeenAt`. Without the zone owned, the list is empty.
7. Hearing through walls is weaker than in the open.

## Definition of done

- `npm run typecheck` and `npm test` pass (existing tests too).
- `npm run dev` → Enter → play: the guard patrols and reacts believably. In the debug overlay (` key) moods and suspicion change sensibly. You can sneak in dark and crouched, get noticed walking through light, get caught if careless, the camera spots you at the exit unless it's breached (use **P** for the desktop phone fallback to breach from the terminal on the west wall).
- No per-tick allocations in hot loops beyond the trivial. One guard plus one camera should cost well under 0.5 ms per tick.
- Commit on `codex/guard-brain` with a clear message.

## Report back (end of your run)

1. What you built, file by file, in a few lines.
2. The tuning values you chose and why (a small table).
3. Every edit outside `src/game/ai/**` and `src/game/stealth/**`.
4. Anything you were unsure about or would change in the level data (Claude Code owns the level files).
5. How to try it in 60 seconds.
