# Ghostlink: agent guide

Read this first, then `agents/README.md` (how tasks, reports and the log work), then your task card in `agents/tasks/`, then the parts of `docs/GHOSTLINK_MASTER_BRIEF.md` it points to. The brief is the source of truth for the *experience*; this file is the source of truth for *how the code is organised*.

Ghostlink is a browser stealth game. The **laptop** runs the 3D world (Three.js). The player's **phone** runs the Ghostlink companion (React) and talks to the laptop through a small **relay**. The laptop is authoritative: the phone only displays state and *requests* actions.

## Commands

```bash
npm install
npm run dev        # game at http://localhost:5173, phone at /phone.html, relay at /relay (all one port)
npm test           # vitest (headless: sim, AI, relay)
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build
npm run log -- <agent> <task> "<message>"   # append to agents/LOG.md
```

`npm run dev` binds to the LAN (`--host`), so a phone on the same Wi-Fi can scan the QR code on the game screen. In the game: **Enter** starts, **WASD** moves (camera-relative), **Shift** sprints, **C** crouches, **F** flashlight, **1–3 / Q** equip, **left click** uses the item at the cursor, **P** opens the desktop phone fallback, **`** shows the debug overlay (guard moods, light level, sounds, room, kit, vision cones). `window.ghostlink` exposes `{ sim, view, bridge }` in the console.

## Architecture

```
index.html / phone.html          two pages, one Vite app
server/
  relay.ts                       RelayHub: pairs 1 desktop + 1 phone per 4-digit room, forwards messages
  vitePlugin.ts                  mounts the relay on the Vite dev/preview server (/relay, /relay-info)
src/shared/                      THE CONTRACT: used by game and phone
  events.ts                      every message type between game and phone  <- change deliberately
  relayProtocol.ts               envelope spoken with the relay
  relayClient.ts                 browser WebSocket client (swap for Supabase later, keep the surface)
src/game/
  level/                         data: annex.ts = ASCII tile map + rooms + devices + guards + items (legend.ts explains tiles)
  sim/                           HEADLESS authoritative simulation (no Three.js, no DOM)
    world.ts                     grid collision, line of sight, rooms, indoor/outdoor, lockable doors
    simulation.ts                player, kit/pickups, devices, doors, light, trace, zones, phone requests, snapshots
    types.ts                     runtime types + GuardSystem / StealthSystem interfaces
  ai/                            guard brain (implements GuardSystem)
  stealth/                       perception, security cameras, Ghostlink tracking (implements StealthSystem)
  items/                         using kit items: tranq pistol, noise-maker, EMP (implements ItemSystem)
  render/                        Three.js view: reads the sim, never writes it
  net/companionBridge.ts         hosts the relay room, sends snapshots, validates phone requests
  ui/overlay.ts                  minimal desktop DOM (pairing, prompts, subtitles, end screens)
src/phone/                       React companion
  useGhostlink.ts                the only phone code that talks to the relay
  hacking/SignalWeave.tsx        the hacking minigame (fixed props interface)
agents/                          task board, task cards, reports, timeline (see agents/README.md)
```

**Data flow:** `input -> Simulation.step()` at a fixed 60 Hz (scaled by `timeScale`, which is 0.25 while uplinked) -> `GameView.render()` reads state. `CompanionBridge` sends `SESSION_STATE` 5×/s plus discrete events. The phone sends requests, and the sim validates them (`requestDeviceAction`, `completeHack`).

**Conventions**
- World units are metres. 1 tile = 1 m. `x` = east, `z` = south. Tile `(c, r)` spans `x∈[c,c+1], z∈[r,r+1]`.
- Angles are radians on the ground plane: direction = `(cos a, sin a)` in `(x, z)`.
- Gameplay light is *authored* (`Simulation.lightAt`: ambient + radial fixtures with wall occlusion), not sampled from pixels.
- Keep the sim headless and deterministic. No `Math.random` in sim/AI logic: use a seeded RNG.
- No permanent desktop HUD (brief §7). Feedback comes from guard behaviour, barks (subtitles), light and sound. Precise info belongs on the phone.
- Procedural primitives only. No model files, no Blender.
- Add dependencies only when they clearly save work.

## Lanes: who owns what

Several agents work in parallel. **Only edit files in your lane.** Your task card names it exactly. If you need something outside your lane, write it in your report instead of editing.

| Lane | Owner (from 2026-12-20) | Files |
|---|---|---|
| Game: sim, world/floors, level data, AI, stealth, items, rendering, camera, input, desktop UI, game side of the bridge | Codex | `src/game/**` except `src/game/render/models/**` |
| Close-up character and prop models | Grok (Cursor) | `src/game/render/models/**` |
| Phone companion + hack minigames, contract, relay, agent workspace, docs | Claude Code | `src/phone/**`, `phone.html`, `src/shared/**`, `server/**`, `agents/**`, `docs/**`, `scripts/**` |

For task 014 (from 2026-12-24) Codex also owns `src/game/render/models/**`. Tasks 014 and 015 run directly on `main` in this folder, with no branches or worktrees; their cards have the rules.

The plan for Level 1 is `docs/vision-v2.md`. Changes to `src/shared/events.ts` (the contract) go through Claude Code. Codex may add **optional** fields there when it truly needs them, and must list each one in its report. Claude Code merges every branch into `main`.

## Decisions so far

See `docs/decisions.md`.
