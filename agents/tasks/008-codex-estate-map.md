# 008 · Codex: The Estate (Level 1 map)

> Part of one Codex run: **007 → 008 → 009**, branch `codex/007-009-estate`. Start after 007 is committed.

**Lane:** same as 007, plus `scripts/render-map.mjs` (update it for the new level format).

## Goal
Design and build Level 1 from `docs/vision-v2.md` §1–2 and §7: a night-time waterfront estate of about **240 × 190 m**. Start on the docks, the yard in the middle, the warehouse and the third building at the front, and the **3-floor main building** at the back. The owner's top priorities: **room to roam, and every building approachable from several angles.**

## Part A: design first (commit before building)
Write `docs/estate-design.md`. Brainstorm properly. The owner will read it.
1. **Layout:** the docks (start + extraction), the route up, the yard, roads, walkways, gardens, walls and fences, and where each building sits. Include an ASCII overview at a coarse scale.
2. **Each building, floor by floor:** rooms, purpose, stairs. The main building's floors step back (each smaller than the one below), making balconies and terraces. Warehouse: 2 floors, colonel's office + prisoner on top. Third building: 2 floors + **basement dungeon** (keep it non-graphic: cages, chains, a grim dim room; the horror is implied). Where the **data** is (main building, hardest to reach).
3. **Entry routes:** at least **5 per building**, mixing ground doors (front/side/back/loading), windows, climbing (drainpipes, balconies, roofs, stacked crates), and **going under** (drains, service tunnel, crawl space). At least one **long underground or under-building route** across part of the estate. Note each route's risk and reward.
4. **Cameras everywhere:** a camera plan. Exterior cameras covering approaches (viewable from the start), and every floor of every building heavily covered, so hacking a building's feeds really pays. Leave deliberate blind spots that observant players can find.
5. **Guards:** the first two at the docks to learn the silenced tranquilizer on; yard patrols; interior guards per floor; the colonel. Routes, crossings and timings that create windows of opportunity.
6. **Light and dark:** lit routes vs dark routes, light switches and fuse boxes the phone can kill.
7. **Items:** start with the tranquilizer pistol (and darts) and binoculars. Place the rest around the estate with reasons: knife, knuckle duster, pistol + ammo, noise-makers, EMPs, **C4** (needed for the dungeon, *not* in that building).
8. **Critical path and alternatives:** at least three genuinely different ways from the dock to the data and back.

## Part B: build it
- Author the level in the format from 007: all three buildings with every floor, connections, crawl routes, cameras, lights, doors, windows, guards and items.
- Make it the default level (keep the 007 test map loadable, e.g. `?level=test`).
- Greybox quality is fine (simple shapes, using `createProp()` where it helps). Readability first: players must be able to *see* the entry points (lit windows, drainpipes, open grates).
- Update `npm run map` to draw the estate: one PNG for the ground plus one per building floor, labelled, in `docs/maps/`.

## Tests
Every guard route walkable and loops; every entry route in the design doc is actually traversable (test from outside to the floor it leads to); the data is reachable by at least three routes; the docks ↔ every building are connected; no camera sits inside a wall.

## Done when
You can walk from the dock to the data and back several different ways, it holds 60 fps, and the map PNGs and design doc match the build. Commit, then go on to 009.

## Report
`agents/reports/008-codex-estate-map.md`: the design summary, the route list, counts (cameras, guards, lights), performance, and what you'd want playtested.
