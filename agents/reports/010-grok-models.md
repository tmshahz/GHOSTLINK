# 010 · Grok: close-up characters and props — report

**Agent · model:** Grok (Cursor) · Grok 4.7
**Branch / commits:** `grok/010-models` · see `git log`
**Started / finished:** 2026-12-20 20:21 / 2026-12-20 20:32

## What changed
- `src/game/render/models/index.ts` — same exports and signatures. Placeholder bodies replaced by calls into the new kit. Added `CHARACTER_KINDS`, `PROP_KINDS`, `POSE_NAMES`, `HELD_ITEMS` for the preview and tests.
- `src/game/render/models/character.ts` — five close-up rigs (operative, guard, heavy, colonel, prisoner). Joint names and rest positions match the old placeholder. Origin between the feet, facing +X. Procedural poses for every `PoseName`, blended each `pose()` call. `eyeHeight` follows the pose. `hold()` parents a cached item to `handR`.
- `src/game/render/models/items.ts` — held kit meshes and floor pickups, including the data drive.
- `src/game/render/models/props.ts` — every `PropKind`, merged per material, scaled by `width` / `depth` / `height`, restyled by `variant`. Each group has `userData.dispose()`.
- `src/game/render/models/cache.ts`, `textures.ts` — shared geometries, materials and canvas textures (solid colours in node tests).
- `src/game/render/models/preview.html`, `preview.ts` — turntable, pose/item/prop pickers, lineup, feed framing, night lights plus a review fill.
- `src/game/render/models/models.test.ts` — every kind builds, triangle budgets hold, crate scaling works, prop dispose frees merged geometry.

## How to try it (60 seconds)
1. `npm run dev`
2. Open `http://localhost:5173/src/game/render/models/preview.html`
3. Click **lineup** to compare silhouettes. Pick a pose and a held item. Click **feed** for a close guard. Click **props**, then any prop name to inspect it. Drag to orbit, wheel to zoom.

Screenshots: `agents/reports/010-screens/`.

![Lineup](010-screens/010-lineup.png)
![Operative](010-screens/010-operative.png)
![Prisoner](010-screens/010-prisoner.png)
![Car](010-screens/010-car.png)
![Security camera](010-screens/010-camera.png)
![Prop grid](010-screens/010-props.png)

## Triangle counts
Characters (budget 3,000): operative 384, guard 424, guard-heavy 440, colonel 400, prisoner 368. Holding the tranq pistol adds about 160.

Props (budget 500, big ones 2,000): all under 500. Largest: truck 448, car 384, tree 372, hedge 368, van 336, cage 276.

## Tuning / decisions
- Angular boxes, not capsules: reads as the PS1-era tactical look from the brief, and stays cheap.
- Operative stays the darkest figure, with a cyan visor, backpack strip and wrist phone so the silhouette reads from behind.
- Guard: peaked-less cap, grey uniform, red radio LED. Heavy: helmet, wide plates. Colonel: olive coat, amber cap band, red tab. Prisoner: smaller, worn sweater, hair, tired eyes, no kit.
- Pose blend uses an estimated dt from `t` (or 1/60). No per-frame allocations.
- Shared cache is not disposed by a single rig. Props dispose their merged geometries. Tests call `disposeModelCache()` at the end.
- Preview adds a cool fill light so the owner can review detail. The game scene itself is unchanged.

## Interface
Kept every original name and signature. Additions only:
- `CHARACTER_KINDS`, `PROP_KINDS`, `POSE_NAMES`, `HELD_ITEMS`
- `createProp()` groups expose `userData.dispose()`

Codex should call `rig.pose(name, t, speed)` every frame, `rig.hold(item)` when the equipped item changes, and read `rig.eyeHeight`. Downed poses already lay the body on the ground; the root should stay unrotated.

## Edits outside my lane
- `agents/LOG.md` — start and finish lines (`npm run log`)
- `agents/reports/010-grok-models.md` and `agents/reports/010-screens/` — this report

## Unsure about / follow-ups
- `npm run typecheck` and `npm test` (65 tests) are green on this tree.
- Codex 007 is editing `src/game/**` in the same working copy. I did not touch those files.
- Held-item orientation is tuned for the right hand in aim and idle. If the game wants a two-hand rifle later, that would be a new `HeldItem`.
- Window and security-camera origins sit on the floor; the mesh is authored at wall height. The game can still pass `height` to scale them.
