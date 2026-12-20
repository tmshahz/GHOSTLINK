# 007 · Codex: Foundations v2 (third person, floors, climbing, tagging, feeds, breach)

> Part of one Codex run: **007 → 008 → 009**. The paste prompt is in `agents/BOARD.md` (and below in 009's header). Work on branch `codex/007-009-estate`.

**Lane:** `src/game/**` except `src/game/render/models/**` (Grok's, task 010; import from its `index.ts` only). You may add **optional** fields to `src/shared/events.ts` if you truly need them; list each one in your report. Don't edit `src/phone/**`, `server/**`.
**Runs alongside:** 010 (Grok, models), 011 (Claude, phone v2). Both code against the fixed interfaces you'll find already on `main`: contract v3 in `src/shared/events.ts`, and `src/game/render/models/index.ts`.

## Read first
- `docs/vision-v2.md` (the plan; it overrides the brief where they differ), `AGENTS.md`, `agents/README.md`.
- `src/shared/events.ts`: **contract v3**. Every v3 field and event in it is something the game must now send or handle.
- What exists: the grid sim (`src/game/sim/*`), your own guard/stealth/item systems from task 003, the isometric renderer (`src/game/render/*`), `companionBridge.ts`.

## Goal
Turn the top-down single-storey prototype into a **third-person, multi-floor** game, proven in a **small test map**, before the big estate (008) gets built on top of it.

## Build

### 1. World v2: floors (headless, deterministic, tested)
- Keep the grid approach ("2.5D", see vision §8): the outdoor ground plus buildings, each with **floors** (`-1` basement, `0`, `1`, `2`…). Each floor is a grid over the building's rectangle.
- Connections between floors and to outside: **stairs**, **ladders**, **climb spots** (ledge → balcony or roof, drainpipes, crates under a balcony), **drops** (from a balcony down), **windows** you can climb through, **crawl tiles** (prone only: drains, vents, crawl spaces, including routes that go *under* a building), **balconies/terraces** (open-air floor tiles on upper floors).
- Design the level data format so a 240 × 190 m estate with three buildings stays easy to author and read (008 will write it). Document the format at the top of the level types file. Update `legend.ts`.
- Line of sight across floors: same floor via the grid; between floors only where it makes sense (balcony ↔ ground, through open stairwells). Keep it simple and documented.
- Light stays authored, with floors.

### 2. The operative
- Stances **stand / crouch / prone** (prone needed for crawl tiles; very hard to see in low cover).
- **Climbing** at climb spots: walk up, press a key, play a short climb (no control during it), arrive on the floor above. Drops the other way.
- Interact key for doors, windows and pickups (and later the data and the prisoner).

### 3. Third-person camera and controls
- **Over-the-shoulder** perspective camera: pointer-lock mouse look, WASD relative to the camera, character turns to the move direction, and faces the aim while aiming.
- **Aim** (right mouse): tighter shoulder view, small reticle, slower turn. Left click uses the item.
- Camera collision: pull in rather than clip through walls and ceilings. It must feel good indoors in narrow rooms.
- Remove the isometric camera, room cutaway and see-through silhouette: walls are full height, floors have ceilings.
- Character models: use `createCharacter()` / `createProp()` from `src/game/render/models/index.ts` (placeholders now; Grok is building the real ones against the same interface). Map game states to `PoseName`s.

### 4. The one HUD element: item selector
Small, bottom corner: the equipped item and its count. Hold **Q** (or the mouse wheel) for a quick wheel or strip to switch, plus **1–9**. It fades out when you aren't touching it. Nothing else on screen (vision §3, brief §7).

### 5. Tagging (vision §5)
- **Binoculars** item: zoomed view; look at a guard and press the tag key (e.g. **T** or middle mouse). Also tag while aiming any weapon.
- Tagged guards are tracked **live** in `SESSION_STATE.enemies` (`tagged: true`, `floor`, `status`). Untagged guards only appear while a camera the phone is watching sees them.

### 6. Networks, cameras and feeds
- **No more terminals.** Networks: `'exterior'` owned from the start; one per building id, gained by a **breach** (`HACK_FINISHED` with `kind: 'breach'`, `targetId` = building id). Accept it only while the operative is inside that building. Set `player.breachable` when a breach is possible. Keep the uplink slow-motion while the phone is engaged.
- **Feeds:** a camera on an owned network has the action `'watch'`. On `WATCH_CAMERA`, render that camera's view small (around 320 × 180, JPEG data URL) at `FEED_HZ`, and send `CAMERA_FRAME` with `targets` (screen boxes of visible guards). Stop on `null`. Keep it cheap: one extra render at 4 Hz.
- **Tag from a feed:** `TAG_ENEMY` is accepted if that guard is visible to that camera right now.
- **Quick camera hack:** operative within ~3 m of a camera, looking at it, presses the hack key → send `HACK_PROMPT` → `HACK_FINISHED` with `kind: 'camera'` switches it off (clean 25 s / noisy 15 s / partial 8 s; failed = alert 1).
- Send everything in contract v3: `MapSnapshot.buildings` and `extraction`; devices' `building`, `floor`, `facing`, `fov`, `range`; `player.building`, `floor`, `breachable`, `activity`; `mission.objectives`. The old phone's v2 hack flow may break; the new phone (011) uses v3.

### 7. Guards in the test map
Make your 003 guard brain work with floors enough to test here (one guard per floor, stairs). The full multi-floor AI is card 009.

### 8. Test map
Replace the Annex as the default level with a small test map: one 2-floor building with a balcony and a climb spot, an outside window, a crawl shaft under one wall, stairs, 4–6 cameras (inside and out), 2 guards, a few items. Keep the Annex only if it costs nothing.

### 9. Performance
The estate (008) is about 240 × 190 m with three buildings and many lights, cameras and guards. Build for that now: merged or instanced static geometry, very few shadow-casting lights (budget), hide buildings' interiors and floors you can't see, and keep a steady 60 fps on a normal laptop. Measure it and put the numbers in your report.

## Tests
World v2 (floors, connections, crawl rules, climbing, line of sight between floors), breach accepted only inside the building, tag from a feed only when visible, quick hack outcomes, contract snapshot has all v3 fields. Keep the existing tests passing or update them with the reason.

## Done when
In the test map: it feels good to move, aim, climb to the balcony, crawl through the shaft and tag a guard with binoculars. The phone (desktop fallback **P**) can breach the building from inside, watch a feed and tag from it, and the quick camera hack works. `npm run typecheck`, `npm test` and `npm run build` pass. Commit, then go on to 008.

## Report
`agents/reports/007-codex-foundations-v2.md` (template in `agents/templates/report.md`). Include controls, level-format docs, performance numbers, and any contract fields you added.
