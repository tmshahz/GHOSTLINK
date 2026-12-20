# 007 · Foundations v2

**Agent** Codex · GPT-6  
**Branch** `codex/007-009-estate` · `1c34100`  
**Started / finished** 2026-12-20 20:20 / 20:30 PKT

## What changed

- `level/types.ts`, `legend.ts` and `testMap.ts` define a two-storey training house, five cameras and two patrols. Outdoor ASCII rows set the dimensions. Each building overlays a fixed rectangle with equal-size floor grids. Positions and room labels use absolute metres, with optional floor defaulting to zero. See the header in types.ts for links.
- `sim/world.ts` and `types.ts` handle layered collision, prone ducts and dynamic doors. Same-floor sight walks the grid. Adjacent floors split at the midpoint, requiring an open stair landing or air beyond the terrace.
- `sim/simulation.ts`, `net/companionBridge.ts` and `stealth/cameras.ts` validate proximity, one-use camera prompts, breach, feed access and live tags. The old terminal and stale-fix tests were superseded by `foundations.test.ts` because v3 removes both mechanics. The Annex remains a regression fixture.
- `ai/`, `items/` and `stealth/perception.ts` retain floor coordinates and respect low cover. Full multi-floor pursuit is part of 009.
- `render/` adds the perspective boom, model interface, instanced architecture, fixed pool of five nearby fixtures, flashlight and JPEG feed with projected targets. No shadow maps. `main.ts`, `input.ts`, `ui/` and `style.css` provide controls, prompts and a desktop v3 relay receiver using the existing Signal Weave component.

## How to try it

Enter starts. Click for mouse capture. WASD moves, Shift sprints, C crouches, Z goes prone, F toggles the torch. E opens the door, picks up gear or traverses a marked link. Crawl under the cyan lintel left of the door. Climb the amber rungs on the right. Q cycles and holds the strip open, wheel or 1–9 selects, right mouse aims or zooms binoculars, left uses and T or middle mouse tags. H near a camera while looking at it requests a hack. P opens the desktop receiver. Select a feed and click a target box. Shift P from closed opens the actual phone iframe.

## Tuning and verification

Typecheck, build and 68 tests passed. Chrome headless on Apple M3 Metal at 1280 × 720 averaged 60.1 fps over four seconds at spawn with a watched exterior feed, 39 desktop draws, p95 frame interval 21.4 ms, 16 JPEG updates. This measures the placeholder rigs. The relay has a 64 KiB message limit.

## Edits outside my lane

None. No contract fields added. The requested log and report live on the Codex branch in an isolated worktree because the shared checkout switched to the models branch during work.

## Follow-ups

Headless Chrome rejected pointer lock. Unlocked mouse look and RMB aim worked. Check native capture and close-quarters comfort manually. The phone checkout predates 011, so P supplies a small independent desktop client and reuses the existing puzzle for both hack kinds. The dedicated short game and full phone map belong to 011. Verify again with the final models and physical phone.
