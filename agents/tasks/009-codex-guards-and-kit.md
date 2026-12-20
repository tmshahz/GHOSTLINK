# 009 · Codex: Guards across floors, the full kit, the mission

> **Paste this** into Codex with **GPT-6.3-Astra** (effort **high**, or **xhigh** if you have the quota). One prompt runs all three cards:
> ```text
> Read AGENTS.md, agents/README.md and docs/vision-v2.md. Then do agents/tasks/007-codex-foundations-v2.md, 008-codex-estate-map.md and 009-codex-guards-and-kit.md, in that order, on a new branch codex/007-009-estate. Take your time and do it properly. Commit after every part, log start and finish of each card with npm run log, and write one report per card in agents/reports/.
> ```

**Branch:** `codex/007-009-estate` · **Lane:** as in 007.

## Goal
Make the estate a full mission: guards that work across floors, the whole kit, the prisoner, the objectives.

## Part A: guards across floors (commit)
- **Pathfinding over floors:** stairs, ladders (guards may use ladders and stairs, not climb spots or crawl tiles), doors and locked doors. Fast with ~30 guards on a 240 × 190 m map (hierarchical or cached; measure it).
- **Perception across floors:** same floor as now; balcony ↔ ground and stairwell sightlines; hearing passes between floors, weakened.
- **Searches and alerts** spread across floors and buildings sensibly (radio). Guards check balconies, stairwells and crawl exits during searches.
- **Bodies:** unconscious and dead guards. Finding a dead body is a stronger reaction than an unconscious one.
- Guard types: standard, heavy (slower, tougher, sees further), the colonel (stays in his office unless alarmed).

## Part B: the kit (commit)
Vision §4. Laptop does the physical part; the phone fires placed devices.
- **Tranquilizer pistol** (exists): keep, retune for third person.
- **Pistol:** lethal, loud (guards hear it far away), limited ammo.
- **Knife:** lethal takedown from behind or on an unaware guard. **Knuckle duster:** non-lethal knockout. Both need you close; a short animation; nearby guards may hear.
- **Noise-maker** and **EMP:** **throw** (as now) or **place** (put it down). A placed one becomes a `'charge'` device with action `'activate'` (noise) or `'trigger'` (EMP) that the phone fires.
- **C4:** place only; `'detonate'` from the phone. Lethal radius, very loud, destroys the dungeon objective when placed in the right spot.
- **Binoculars:** from 007; make sure it feels good.
- Effects for each (rendering in your lane).

## Part C: the mission (commit)
- **Objectives** in `mission.objectives`: steal the data (hold interact at the data spot), reach extraction at the dock. Optional: rescue the prisoner, destroy the dungeon.
- **Prisoner escort:** hold the interact key near her to take her hand; she follows. Let go and she stays put and hides. Guards who see her raise the alarm. She counts as rescued when she reaches the extraction point with you.
- **Dungeon:** first sight of it sends a short `COMMS` line (the operative's reaction; keep it tasteful) and reveals the optional objective.
- **Stats** for future challenges: kills, knockouts, alarms, times spotted, items used. Kept in the sim, sent at mission end.
- Mission complete when the data is stolen and the operative extracts. Show a short end screen with the stats.

## Tests
Cross-floor paths (stairs, ladders, locked doors), sight and hearing between floors, takedowns (lethal vs non-lethal state), placed devices fire only from the phone action, C4 destroys the dungeon objective, the escort follows/stays/extracts, mission completes only with data + extraction.

## Done when
The whole mission is playable from the dock to extraction, with the optional prisoner and dungeon, at 60 fps. `npm run typecheck`, `npm test`, `npm run build` pass.

## Report
`agents/reports/009-codex-guards-and-kit.md`, plus a final note in the 009 report summarising all three cards for the owner: how to play it in 2 minutes, what's great, what's rough.
