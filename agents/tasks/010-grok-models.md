# 010 · Grok (Cursor): close-up characters and props

> **Paste this** into a Cursor agent (Grok 4.7, or a stronger API model if you prefer):
> ```text
> Read AGENTS.md, agents/README.md, docs/vision-v2.md and .cursor/rules/ghostlink.mdc, then do agents/tasks/010-grok-models.md on a new branch grok/010-models. Take your time and make it look good. Log start and finish with npm run log, and write your report to agents/reports/010-grok-models.md.
> ```

**Branch:** `grok/010-models` · **Lane:** `src/game/render/models/**` only · **Runs alongside:** Codex 007–009 (game), Claude 011 (phone).

## Goal
The game is moving to an **over-the-shoulder third-person camera** (vision §3), so characters and props are now seen up close. Build good-looking **procedural low-poly** models: Three.js primitives and procedural canvas textures only, no model files, no Blender.

## The interface is fixed
`src/game/render/models/index.ts` already exports `createCharacter(kind)`, `CharacterRig` (joints, `pose(name, t, speed)`, `hold(item)`, `eyeHeight`, `dispose`) and `createProp(kind, opts)`, with placeholder bodies. Codex is coding the game against these right now. **Keep every exported name and signature.** Replace the insides, add files in the folder as you like. If you truly need an interface change, add (don't rename) and say so in your report.

## Build
1. **Characters** (`CharacterKind`):
   - **Operative:** dark tactical gear, a few cyan Ghostlink accents (goggles or visor strip, a wrist phone). Readable silhouette from behind at shoulder distance.
   - **Guard**, **heavy guard**, **colonel:** clearly different silhouettes and colours (a guard should read as "guard" in a dark feed at 320 × 180).
   - **Prisoner:** a woman in plain civilian clothes, worn and tired. Respectful, not sexualised.
   - Joint hierarchy as in the interface; origin between the feet; facing +X.
2. **Poses** (`PoseName`): procedural animation for every pose, with smooth blending between them (idle ↔ walk ↔ run by `speed`, crouch, prone crawl, climb, aiming, takedown, throw, place, hand-holding, hiding, stagger, unconscious and dead on the ground). `eyeHeight` follows the pose.
3. **Held items** (`hold`): the tranq pistol, pistol, knife, knuckle duster, binoculars, noise-maker, EMP, C4, phone, flashlight, sitting correctly in the hand.
4. **Props** (`PropKind`): docks (jetty posts, a boat, bollards), estate (lamp posts, benches, planters, hedges, trees, fences, gates, cars, vans, trucks, containers), interiors (desks, chairs, shelves, server racks, filing cabinets, sofas, beds, tables, cages), architecture pieces (doors, windows, railings, stairs, ladder, drainpipe, vent grate, balcony rail), security camera, every item as a pickup, and the data drive. Respect `width/depth/height` and `variant`.
5. **Preview page:** `src/game/render/models/preview.html` (served by Vite at `/src/game/render/models/preview.html`). Turntable, pose picker, item picker, prop grid, a night lighting setup like the game's. This is how the owner and Claude review your work.

## Budgets (the estate has ~30 guards and hundreds of props)
- Character ≤ 3,000 triangles. Props mostly ≤ 500, big ones ≤ 2,000.
- Shared materials and geometries (cache them); merge static prop meshes per prop.
- No per-frame allocations in `pose()`.

## Tests
Add a small vitest file: every `CharacterKind` and `PropKind` builds, respects the triangle budgets, and `dispose()` frees what it made. Keep `npm run typecheck` and `npm test` green.

## Report
`agents/reports/010-grok-models.md`: screenshots from the preview page, triangle counts, anything you'd change in the interface.
