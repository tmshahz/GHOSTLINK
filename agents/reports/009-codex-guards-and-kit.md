# 009 · Codex · Guards, kit and mission

**Agent** Codex · GPT-6

**Branch** `codex/007-009-estate` · guards `4c88a76` · kit `4b0d89f` · mission `977b216`

**Started / finished** 2026-12-20 20:37 / 20:56 PKT

## What changed

- `ai/pathfinding.ts` and `sim/world.ts` add stacked grids, cached routes through stairs and ladders, and invalidation on locks and damage. Guards cannot use vents, pipes or windows.
- `ai/index.ts` and `stealth/perception.ts` handle patrols, bodies, nearby radio calls, searches at landings and vent exits, and muffled sounds across floors. A dead body raises alert 2 and prompts a radio call. An unconscious body raises alert 1. The colonel stays in the office until alarmed.
- `items/index.ts` and `trajectory.ts` cover the kit. Placed charges require a matching remote action. The simulation consumes the charge once and applies the effect on the next fixed step.
- `sim/estateMission.ts`, `simulation.ts`, `types.ts` and `stealth/cameras.ts` track the copy, escort, first sight of the basement, destruction, dock return and final counts. The prisoner follows the actual path around corners. Letting go stops her. A sighting after she is freed alerts the guards.
- `level/estate.ts` moves two obstructions off stair landings found during the walk tests. The house and warehouse atlas sheets were regenerated.
- `render/` updates aim, poses, the prisoner, charges, effects, data and collapsed cages. `input.ts`, `main.ts`, `ui/` and `style.css` add the interactions, fading link status, companion selection and end screen.
- `net/companionBridge.ts` sends one full map per join. A second map on HELLO previously cleared a quick hack that had just opened.
- `ai/floors.test.ts`, `items/kit.test.ts`, `level/estate.test.ts`, `net/companionBridge.test.ts` and `sim/estateMission.test.ts` exercise these paths.

## How to try it in 60 seconds

Start with Enter. Press P and watch Yard 113 / 154, then tap the guard in the picture. Close with P. Select the binoculars with 2, hold right mouse and press T on the other guard. Switch back to 1 and use the silenced darts. Head north for spare darts on the left and knuckles on the right. E picks them up. The smaller training house is at `/?level=test`.

## Tuning and verification

- A heavy absorbs one dart or pistol hit. A successful dart takes 1.5 seconds to work. Knockouts last 90 seconds. Darts reach 23 m. The pistol reaches 39 m and can be heard 46 m away.
- G places a device. A click throws a noise-maker or EMP. The EMP affects 5 m for 15 seconds. Put C4 within 2.5 m of the marked supports and move more than 6 m away. Hold E for two uninterrupted seconds to copy. Extraction requires the data and a return within 2 m of the dock.
- Alarms count increases in facility alert level. Sightings count fresh full detections by a guard or camera. Items used counts successful uses including shots that miss. A remote trigger does not count the placed item twice.
- All 105 tests passed, plus typecheck, production build and the nine-sheet map export. The production tooling reports the pre-existing Vite config loader warning.
- One 60 Hz simulation test walks to the vault and back through the terraces with all 32 guards and 68 cameras active, using five darts for four knockouts and zero kills. Separate tests isolate the inside stairs and the complete prisoner round trip without patrols. Tests supply aim coordinates directly.
- Routing 32 guards to the vault took 58.65 ms cold and 0.13 ms cached in an isolated run. The live planner permits two fresh searches per tick to spread that cost out.
- In a temporary copy with the 010 models and the in-progress 011 companion, Chrome headless on Apple M3 Metal at 1280 × 720 averaged 60.1 fps over four seconds each at the dock and indoors. The dock had 309 desktop draws, a 21.3 ms p95 frame interval and 16 JPEG updates. The house had 146 draws and a 17.4 ms p95 interval. These samples do not cover a sustained mass alert.
- The browser rehearsal used the actual local relay and embedded phone. It tagged a moving guard, completed Shutter for 25 seconds of camera downtime, completed Signal Weave for the house network, and returned to normal speed. Another run picked up C4 with E, placed it with G and confirmed detonation from Kit. The charge disappeared and the dungeon objective completed. Browser checks moved the operative directly between test locations.

## Edits outside the game lane

The only contract addition is optional `CompanionSnapshot.mission.stats?` in `src/shared/events.ts`. Its numeric fields are `kills`, `knockouts`, `alarms`, `timesSpotted` and `itemsUsed`. It appears only after success or failure. Other non-game changes are the requested log, reports and regenerated 008 sheets. No phone, model or server edits.

## Owner note for 007–009

**Two-minute introduction.** Run `npm run dev`, open the game and press Enter. Click for mouse capture. Use WASD, Shift to sprint, C to crouch, Z to go prone and F for light. Q or wheel changes kit. Right mouse aims, left uses, T tags. P opens the desktop phone. H near a camera while looking at it starts a quick hack. Once inside a building, breach from the phone. Try the training house first for a window, a low shaft and a terrace without the long approach.

**The full run.** From the centre jetty, the western shoreline bypasses the drive. Follow the south wall of the main house to the amber rungs east of its front door. Use E for both climbs. Follow the top terrace around the east side into the vault. Watch the relay room while copying. Leave when the motor pool patrol turns away. Return to the cyan dock square. The [atlas](../../docs/maps/estate-ground.png) and [route guide](../../docs/estate-design.md) show two other circuits.

**Optional detours.** Get C4 in ground-floor warehouse stores and find the prisoner one floor up. Hold E to lead her, keep holding and press Space for stairs or doors, release to hide her. Take her home before extraction. At the east pump house, use stairs or go prone and enter the long drain. Face the supports to get the operative’s message, place C4 and use the phone once clear.

**What works well.** The camera view gives a reason to stop and tag a patrol before leaving cover. The shoreline and terrace route lets you avoid the central drive entirely. Watching the placed charge disappear from Kit as the dungeon objective completes ties the two screens together.

**What still needs a playtest.** Check close walls, native mouse capture, a physical phone over Wi-Fi, the long return with the prisoner and guard timing after the first alert. Headless Chrome denied pointer lock, so mouse checks used the unlocked fallback. The branch alone uses the placeholder rigs and a compact P client with Signal Weave for both hacks. With 011 present, P defaults to the full phone and Shift P opens the alternate client. The 010 rehearsal showed a visible gap between the operative’s torso and hips at idle. Please check the model in that pose. Both parallel branches remain separate.
