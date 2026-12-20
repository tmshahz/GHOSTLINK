# 008 · The Estate

**Agent** Codex · GPT-6  
**Branch** `codex/007-009-estate` · design `ed00fb2` · implementation `60a39c9`  
**Started / finished** 2026-12-20 20:31 / 20:37 PKT

## What changed

- [Design and entry coordinates](../../docs/estate-design.md) and [ground atlas](../../docs/maps/estate-ground.png) cover 240 × 190 metres, three jetties, seawall, vehicle and garden routes, and three compounds.
- `level/estate.ts` authors 8 floors, 32 labelled rooms, 32 guards, 68 cameras (30 exterior), 51 light circuits, 13 doors, 18 connections and 11 pickups. `types.ts` and `legend.ts` add terrain, fuse banks and mission locations.
- `main.ts` defaults to the Estate. `?level=test` loads the training house. The renderer adds cold dock markers, terrace rails, stepped façades, cages and the drive. `simulation.ts` handles floor fuses.
- `scripts/render-map.mjs` draws the nine PNG sheets in `docs/maps/` from the level. Patrol lines connect authored stops. Actual paths bend around cover.
- `level/estate.test.ts` checks all 18 entrances from the outdoor flood fill, three independent round trips, mounting points, every guard loop, floor lighting and relay message sizes.

## How to try it

Head north from the cyan dock square. The warehouse is west, the pump house east. Each has a front door, east loading door, rear door, west window, south climb and low route. At the pumps go prone and use E by the cyan drain plate, travel north 30 m and turn east. The warehouse and house ducts go straight under the wall. For the drive choose the front and northwest stairs, east loading and southeast ladders, or two successive terrace climbs. Reverse each route to extract. Mission interactions arrive in 009.

## Tuning and verification

76 tests passed, including 135 seconds of simulated patrols. Typecheck, build and map generation passed. Chrome headless on Apple M3 Metal, 1280 × 720 at the jetty looking north with an exterior feed, averaged 60.1 fps over four seconds. The p95 interval was 20.6 ms, with 162 draws and 16 feed updates. This is a sample with the placeholder models. Retest after 010.

## Edits outside my lane

Only the explicitly requested design, maps, exporter, log and report beyond game files. No contract changes.

## Follow-ups

Playtest the long drain, the second set of rungs, the colonel’s sightline and the time to bring the prisoner home. Check how legible the doors and silhouettes are at night. The static map is near the relay limit, so keep the envelope test when extending it.
