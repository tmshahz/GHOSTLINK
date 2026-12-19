# 003 · Codex guard brain and items — report

- **Agent · model** Codex · GPT-6.3-Astra, high
- **Branch / commits** `codex/003-guard-brain-and-items` · A `9a9e143` · B `293da44` · C `593acce`
- **Started / finished** 2026-12-20 04:35 / 2026-12-20 04:46 PKT

## What changed

All game paths below are relative to `src/game/`.

| File | Change |
| --- | --- |
| `ai/index.ts` | Guard states, hearing, radio dispatch, pursuit and capture, inspections, room searches, patrol recovery, walking glances, sedation and body discovery. Contact warnings take priority in the single subtitle slot. |
| `ai/pathfinding.ts` | Eight-way A* with reusable scratch arrays, clearance checks, diagonal restrictions and smoothing. Each guard keeps its path between ticks and moves through world collision. |
| `stealth/config.ts` | Named vision and behavior settings with units and comments. |
| `stealth/perception.ts` | Shared cone, cover, light, movement, flashlight and hearing queries. |
| `stealth/cameras.ts` | Independent recognition per camera, reports, zone-gated fixes and frozen last-known positions. |
| `stealth/index.ts` | Creates one camera network per mission. |
| `items/index.ts` | Dart hits and misses, delayed throws, timed EMP outages, comms and effect lifetimes. The sim still owns counts. |
| `items/trajectory.ts` | Traverses grid boundaries to stop shots and throws at obstacles. Darts clear low cover. Throws land on its near side. |
| `render/itemEffects.ts` | Extends the pickup view with pooled cyan tracers, spinning arcing objects and expanding EMP rings. |
| `render/gameView.ts` | One import substitution installs the extended pickup view. |
| `sim/types.ts`, `sim/simulation.ts` | Guard messages and temporary light controls, detailed below. |
| `ai/guards.test.ts` | Two loops per guard, locked doors, corners, hearing, capture, recovery, camera reports, tracking, disabled devices, walking scans and subtitle priority. |
| `stealth/perception.test.ts` | Six visibility targets, camera height and wall attenuation. |
| `items/items.test.ts` | Ammo, shot order, impacts, sleep and wake, body response, throw timing and overlapping EMP recovery. |

## How to try it (60 seconds)

1. Run `npm run dev`, open `http://localhost:5173`, press Enter and toggle debug with the backtick key. Press P to link the fallback. Unlock the storage side door, click outside the phone to restore keyboard focus and close it with P.
2. Move right on screen with D to reach the west alley. Follow the wall to the door at (12.5, 22.5). Inside, go north with W+D along x≈15.5 through storage, cross the corridor and enter the office at x≈16.5. Stay low if a guard is close.
3. At (14.3, 8.5), press P and breach the stairwell camera. Follow the displayed node order. Watch the corridor and dock feeds for a solid guard marker. Disable its camera to see the hollow last-known position. Timing depends on patrols and sweeps.
4. For a quick alternative, equip the starting noise-maker with 2, move the pointer and click near the yard patrol. Step into its beam with F on. Watch for the warning, backup response, phone intercept and capture. R restarts after failure.

The pistol is at (19.5, 9.5) in the office. For the EMP, unlock the server room after the breach and collect it at (41.5, 4.5). Keys 1 and 3 equip these items.

## Tuning / decisions

| Setting | Final value | Reason |
| --- | --- | --- |
| Guard sight | 9 m, 1.6 rad full field, 1.65 m eyes | Matches the debug cone. Peripheral recognition loses up to 60%. |
| Recognition | Base 1.04/s, distance factor 1 at 5 m with 0.07/m falloff, ambient floor 0.065 | A 2.8 m/s walker in 0.7 light takes about 1.34 s at baseline. A still target at 6 m in 0.15 light stays below half suspicion after 3 s without a guard beam. |
| Motion and stance | 0.64 at rest, 1 walking, 1.28 sprinting, ×0.42 crouched | Stillness and crouching buy time. Low cover blocks crouched targets except within 3 m of a high camera. |
| Flashlights and contact | Personal light ≥0.6, torch rate ≥0.54/s centrally, direct glare ≥0.86/s within 8 m, guard light ≥0.8 within 9 m and ±0.42 rad | Direct glare draws attention immediately. At ≤1.5 m a clear view identifies in 0.4 s even in darkness. |
| Suspicion and sound | Notice at 0.35, focused ×1.15, decay 0.22/s, loud threshold 0.7, half hearing radius through walls | Quiet cues earn a 2 s look before investigation. Loud impacts and sprints prompt immediate movement. |
| Movement | 1.35 / 2.1 / 3.4 m/s patrol, inspection and run. Turn 4 rad/s, patrol gaze ±0.14 rad every 4.8 s | A gentle scan moves the rig, beam and sight together. A locked path prompts a 2 s pause before retry. |
| Escalation | 3.5 s inspection, 8 s lost pursuit, 10 s search, up to 3 points within 6 m, 1 m capture | The nearest available guard checks camera footage. Visual confirmation raises level 2 and calls all available guards. Escape remains possible. |
| Tracking | Online owned cameras only, 30 s stale lifetime | Last position, facing and timestamp freeze when coverage ends. |
| Pistol | 12 m, 0.45 m hit tolerance, 2.5 m shot and 3 m miss sounds, 1.5 s stagger then 90 s asleep | First unobstructed guard takes the dart. A witness raises level 1 and checks the body. |
| Throws | 9 m, 0.6 s flight, noise radius 8 m at 0.8 intensity, EMP radius 5 m for 15 s | EMP adds no trace. Overlaps preserve the original light state and longer camera outages. |

## Edits outside my lane

No unauthorized edits. The task allowed these additions to the integration lane.

- `sim/types.ts` adds the `GuardStimulus` union, `SimContext.stimuli` and optional `LightRuntime.empUntil`.
- `sim/simulation.ts` imports the stimulus type, owns one queue per mission, exposes it in the context and clears it immediately after guard updates. Darts and EMPs arrive the same tick. Cameras enqueue a copied position for the next tick. The light action query withholds toggle while an EMP is active.
- `render/itemEffects.ts` and the one-line `render/gameView.ts` hook are the card's rendering exception. The task log and this report are the only coordination edits. No new dependencies or changes to shared events, level data, phone or server.

## Verification

- `npm run typecheck`, `npm test` (48 passed, including the original 19), `npm run build` and `git diff --check` passed. Vite warns about future native config loading in the existing Vite and relay files.
- Browser playtest with the desktop fallback verified the noise-maker arc and consumption, the yard patrol reaching alert 2, backup investigation, the intercepted radio line and “Caught by Yard patrol”. A second run reached the office unseen, engaged 0.25× uplink, breached security, showed a solid corridor fix then a hollow marker after disable, and confirmed a missed dart reduced the count on both screens. No browser console errors surfaced.
- Local headless timing used 3,000 warm-up steps and 30,000 measured full simulation steps at 60 Hz with the player at spawn, both networks owned and all three guards and cameras active. Mean 0.0028 ms, p99 0.0072 ms, max 0.381 ms. This measures patrol simulation and excludes rendering. The temporary timing probe was removed.

## Unsure about / follow-ups

All three parts are complete. Automated tests cover successful sedation, waking, body discovery and EMP restoration. I did not visually verify the EMP ring or sleep animation, or test a separate physical phone.

For level review, consider a low crate on the exposed west corridor crossing between storage and the office. It would offer a crouched waiting spot when the night guard doubles back. Keep the office doorway clear. The stairwell trigger can be reached during a quick rush before the sweeping camera identifies a player. If the exit should demand more preparation, move its light farther south to lengthen the lit approach.
