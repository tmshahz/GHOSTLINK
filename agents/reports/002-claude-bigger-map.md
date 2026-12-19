# 002 · Claude Code: bigger map, room walls, darker lighting, kit — report

**Agent · model:** Claude Code · Opus 5.5
**Branch / commits:** `main` · (see git log: "Bigger Annex, room cutaway, darker lighting, kit, agent workspace")
**Started / finished:** 2026-12-20 04:20 / 2026-12-20 04:45

## What changed
- **Map** `src/game/level/annex.ts` (replaces `annexYard.ts`): 48×38. Outside: fenced yard with gate booth, truck and floodlight pole; a dark back alley on the west; an east strip with a power cabinet. Inside, one building with **seven rooms**: office (Ghostlink terminal), security room (stairwell exit + camera), server room (locked door), main corridor (camera), storage (dark, locked side door to the alley), loading bay, break room (vending machine). **3 guards** (night guard, yard patrol, dock hand), **3 cameras**, **12 lights**, **2 lockable doors**, **5 item pickups**.
- **Walls fixed:** cutaway is now per *room*. Only the room you're in drops its camera-facing (south and east) walls, so walls move only when you change room, never while you run around. Outdoors nothing drops. Instead the operative shows as a **cyan see-through silhouette** when something hides them.
- **Darker:** much lower moon/sky/ambient light, stronger fixture pools. Gameplay ambient is outdoor 0.10, indoor 0.03.
- **Flashlight (F):** a shadow-casting torch. The sim exposes `player.flashlight`; Codex makes guards notice it.
- **Doors:** `D` tiles with door devices. Locked = wall, unlocked = slides open. Phone actions `lock`/`unlock` on owned nets. Storage side door is on utilities (yours from the start); server door is on security (breach first).
- **Kit:** pickups (walk over), inventory, equip with **1–3 / Q** or from the phone, **left click** to use at the mouse cursor (aim point is passed to the sim). *Using* items is a stub for Codex (`src/game/items/index.ts`).
- **Contract** v2: `player.room`, `flashlight`, `inventory`, `equipped`, `MapSnapshot.rooms`, phone → game `EQUIP_ITEM`.
- Phone Step 0 page shows the kit and doors. `SignalWeave` split into `src/phone/hacking/` with a fixed props interface so 004 and 005 can run in parallel.
- **Agent workspace** `agents/` (this folder) + `npm run log`.

## How to try it
`npm run dev` → Enter. Walk into the loading bay through the big door, press F in the storage room, grab the pistol in the office (top-left room) and see the kit indicator, unlock the storage side door from the phone (P).

## Tests
19 passing: level sanity (walkable waypoints and items, rooms contain no walls), doors, pickups and darts merge, hack only from the terminal, stairwell exit.

## Follow-ups
- Sliding door slabs poke above cut-down walls when open; small visual nit.
- Rooms have no ceiling lights you can't control yet; consider a power/generator objective later.
- The operative's silhouette tints the body slightly even when visible (by design for now; it reads as the Ghostlink glow).
