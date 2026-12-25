# 016 · Gemini: the estate, inside and out

> **Paste this** into Grok Build with **Gemini 4 Neon**, opened in the GhostLink folder:
> ```text
> Read AGENTS.md, agents/SHARED-FOLDER.md, then do agents/tasks/016-gemini-estate-look-and-layout.md from start to finish, stage by stage. Work directly on main in this folder: no new branch, no worktree. Two other agents are working in this folder at the same time, so stay in your lane. You may download free CC0 textures from Poly Haven and ambientCG as the card describes. Log start and finish with npm run log.
> ```

**Works on:** `main`, in place · **Runs alongside:** 017 (Codex), 018 (Claude) · **Your port:** 5181

**Lane**
- `src/game/level/**` except `patrols.ts`, `types.ts`, `legend.ts`, `testMap.ts`
- `src/game/render/**` except `cameraRig.ts`, `characters.ts`, `itemsView.ts`, `itemEffects.ts`, `signals.ts`, `dronesView.ts` and `goggles.ts`. In `render/models/`, only `props.ts` and `textures.ts` are yours
- `src/game/sim/weather.ts`, `src/game/sim/estateMission.test.ts`, `src/game/audio/estateAudio.ts`
- `src/assets/textures/**`, `scripts/render-map.mjs`, `docs/maps/**`, your report and screenshots

## Goal

The owner likes how the game looks but not how the buildings are put together, and says the rain "looks ass". Make the estate a place you remember: three buildings nobody could confuse, stairs and ladders that make sense, a real storm, and light that matters.

**Do Stage A first and commit it early.** The other two agents build on your layout.

## Known problems (measured on 2026-12-25)

- None of the 64 cameras is on a wall. Most hang about 1.5 m away from one, and eight outdoor ones are over 6 m from any wall.
- On all five staircases the floor above covers every step except the last.
- Four of the five ladders stand in the middle of a room.
- Outdoors the flashlight barely lights the road.
- Rain is one layer of identical one-pixel lines. No splashes, no depth, no effect from lamps.
- Lightning exists but is weak, and the sky just turns flat blue. There are no clouds.
- The main house is a flat, dark front with one door you can hardly see.

---

## Stage A · Layout

**Room to grow.** Buildings may get bigger, but only inside this reserved ground (world tiles, inclusive). Codex keeps guards and drones out of it.

| Building | id | x | z |
|---|---|---|---|
| Main house | `house` | 86–154 | 11–53 |
| Warehouse | `warehouse` | 20–75 | 87–131 |
| Pump house | `pumps` | 163–216 | 87–131 |

Bigger is only better if it is more interesting to move through. Don't add empty floor.

**Make each building its own kind of place.** Current plans are mostly big rectangles. Give every building a different shape from above, a different way of moving, and one landmark you can describe in a sentence. Starting points, yours to improve:
- **Main house:** a stepped limestone villa around an open courtyard. A grand entrance with columns and lit glass, staff corridors running behind the public rooms, terraces you can move between, the vault at the top. Rich, warm, exposed.
- **Warehouse:** a tall hall with a container maze, a gantry crane, catwalks crossing overhead and offices looking down. Outside stairs and a loading dock. Cold, long sightlines, lots of vertical play.
- **Pump house:** brick and pipes around huge round tanks, tight loops, grates, a flooded level. Loud, cramped, easy to get lost in.

Each room needs a purpose, something to hide behind, and more than one way out. Fronts should be readable from the road: you can see where the door is, which rooms are lit, and one tempting second way in.

**Stairs**
- One straight run per `stairs` link, from the foot to the landing (`^`). At least 5 m of run for one storey: the 2 m ones are far too steep. Set `width`, 2 or more.
- On the upper floor, mark every tile above the steps with **`o`** (stairwell opening, new in `legend.ts`): no floor, no walking. Put railings around the hole.
- The player will soon walk up them instead of pressing a key (Claude, 018). Keep the lower floor walkable under the run, and leave the foot and landing clear.

**Ladders**
- Always fixed to a wall, never in the middle of a room. Set `face` to the direction of that wall. The opening above is one tile with a railing or hatch, not a glowing plate.

**Parkour routes**
- New link kinds: **`ledge`** (pull up one floor, onto a terrace or low roof) and **`leap`** (jump a gap of up to 3 m on one floor). Claude is building the movement. They already work with the E key, so you can test them.
- The main house needs at least two different ways to climb the outside to the top floor. The other two need at least one each.
- Show the route by design: a stack of crates, an air conditioner, a trellis, a broken railing. No glowing marks.
- Low cover (`C`, `k`, `h`) will be vaultable, so use it to make good running lines.

**Cameras**
- Every camera is on a wall bracket, or on a pole or lamp post when no wall is near. Draw the bracket or pole. Move `position` right up to the wall, and aim it where a real one would look: doors, corridors, crossings. `estate.test.ts` expects devices exactly on tile centres in one place; compare by tile instead.
- 64 is a lot. Remove those that only repeat another one, but keep one per room above ground: the phone depends on it.

**Pickups.** Place one **`night-vision`** in the dungeon and one **`thermal`** near the prisoner on the warehouse's upper floor, reachable without opening the cage. Codex makes them work.

**Things that must survive**
- Building ids `house`, `warehouse`, `pumps`; the door id `warehouse-cage`; unique device ids; floor indexes from −1 up; `STOREY` 3.2 m.
- The colonel and the locked cage on the warehouse's upper floor. The data on the main house's top floor. The dungeon under the pump house, with its C4 goal.
- The dungeon has no guards and no cameras. It stays the darkest, most unsettling place in the game through emptiness: empty cages, chains, drips. **Nothing sexual or gory**, in props, images or text.
- At least three kinds of entry per building. Prone ducts (`v`) stay.
- Indoor patrols live in each building's plan. When you move a room, move its patrol. Outdoor patrols belong to Codex.
- Update `estate.test.ts` and `estateMission.test.ts` for the new plans without weakening what they check. Run `npm run map` and commit the maps.

## Stage B · Light

- **Darker overall, with stronger contrast.** Unlit ground and rooms should be properly dark. Lit places should be bright. Not a grey middle. Keep enough edge light that a player can tell floor from wall.
- **A lamp switching on or off must pop.** On: a quick flicker, then a strong pool with a visible edge, a bright lens and light on nearby walls and wet ground. Off: that place really goes dark. Turning a light off should feel like opening a path.
- **What you see must match the rules.** Guards use `Simulation.lightAt`: a lamp's `radius` and `intensity`, plus `ambient` in `estate.ts`. The visible pool must match the radius. If you darken the picture, lower `ambient` to match and list the numbers.
- Give big rooms several lamps, so switching off one matters.
- **Flashlight:** much brighter, with a clear hot spot and soft edge, lighting the ground and walls to about 22 m outdoors, visible in rain. Claude is making guards notice it from further away, so don't shorten it.
- The phone's camera feed (`GameView.frame()`) must stay readable.

## Stage C · The storm

- **Rain:** at least two layers, near and far, with varied length, speed and brightness. Drops light up inside lamp cones and flashlight beams. Splashes and ripples on the ground, drips and small streams from roof edges, none indoors. It should be felt, not cover the picture. Rain must stay dense when running.
- **Clouds:** a moving, layered night sky with the moon breaking through now and then. No flat colour.
- **Lightning:** the shape and timing live in `sim/weather.ts`, which the game rules also read, so keep the function `lightning(time)` returning 0 to 1. Make it irregular but repeatable from the mission time, about every 20 to 45 s. The flash lights the clouds from within and the whole estate with hard shadows for a moment, then drops back.
- **Thunder** follows each flash after a short delay. In `estateAudio.ts`, take the timing from `weather.ts` instead of its own clock.
- Respect the Reduce flashing option.

## Stage D · Surfaces and fronts

- You may use free photo textures from **Poly Haven** and **ambientCG** (both CC0). Put them in `src/assets/textures/`, 1K size, compressed (WebP or JPG), at most 20 MB in total, with a `CREDITS.md`. Wet asphalt, limestone, brick, concrete, rusted metal, wood, grass.
- The style stays the angular, slightly stylised look of images 06 and 07 in `art direction/revision-02/`. Textures add surface, not photorealism. Tint them to fit the palette.
- Finish the fronts: window frames with warm light and curtains, doors with canopies and lamps, balconies, gutters, vents, signs, ivy, cables. Different for each building.

## Rules that must hold

- 60 fps on a MacBook Air M3 at medium quality. Cut effects before cutting rules.
- No new dependencies without asking the owner. Repeatable randomness only: no `Math.random` in `level` or `sim`.
- If you need a new tile, link field or rule, write it in your report. Don't edit `types.ts` or `legend.ts`.

## Done when

- You have walked the real game in a browser: up and down every staircase and ladder, in through every entry, and around all three buildings outside.
- No camera floats, no floor covers a staircase, no ladder stands in the middle of a room. **Add tests for all three.**
- `npm test`, `npm run typecheck` and `npm run build` pass.
- Report in `agents/reports/016-gemini-estate-look-and-layout.md`, with before and after screenshots of each building outside and inside, a lamp on and off, the flashlight, rain by a lamp, and lightning. Say what you couldn't check.
