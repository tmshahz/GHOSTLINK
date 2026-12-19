# Ghostlink: agent guide

Read this first. Then read the parts of `docs/GHOSTLINK_MASTER_BRIEF.md` your task points to. The brief is the source of truth for the *experience*; this file is the source of truth for *how the code is organised*.

Ghostlink is a browser stealth game. The **laptop** runs the 3D world (Three.js). The player's **phone** runs the Ghostlink companion (React) and talks to the laptop through a small **relay**. The laptop is authoritative: the phone only displays state and *requests* actions.

## Commands

```bash
npm install
npm run dev        # game at http://localhost:5173, phone at /phone.html, relay at /relay (all one port)
npm test           # vitest (headless: sim, AI, relay)
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build
```

`npm run dev` binds to the LAN (`--host`), so a phone on the same Wi-Fi can scan the QR code on the game screen. In the game: **Enter** starts, **WASD** moves (camera-relative), **Shift** sprints, **C** crouches, **P** opens the desktop phone fallback, **`** shows the debug overlay (guard moods, light level, sounds, vision cones). `window.ghostlink` exposes `{ sim, view, bridge }` in the console.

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
  level/                         data: ASCII tile map + devices + guards (legend.ts explains tiles)
  sim/                           HEADLESS authoritative simulation (no Three.js, no DOM)
    world.ts                     grid collision, line of sight, indoor/outdoor
    simulation.ts                player, devices, light, trace, zones, phone requests, snapshots
    types.ts                     runtime types + GuardSystem / StealthSystem interfaces
  ai/                            guard brain (implements GuardSystem)
  stealth/                       perception, security cameras, Ghostlink tracking (implements StealthSystem)
  render/                        Three.js view: reads the sim, never writes it
  net/companionBridge.ts         hosts the relay room, sends snapshots, validates phone requests
  ui/overlay.ts                  minimal desktop DOM (pairing, prompts, subtitles, end screens)
src/phone/                       React companion
  useGhostlink.ts                the only phone code that talks to the relay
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

Several agents work in parallel. **Only edit files in your lane.** If you need something outside it, say so in your report instead of editing.

| Lane | Owner | Files |
|---|---|---|
| Foundation, rendering, integration | Claude Code | `src/game/render/**`, `src/game/net/**`, `src/game/ui/**`, `src/game/main.ts`, `src/game/input.ts`, `server/**`, `src/shared/**`, `src/game/level/**` |
| Guard brain, perception, cameras, tracking | Codex | `src/game/ai/**`, `src/game/stealth/**` (+ small additive edits to `src/game/sim/types.ts` / `simulation.ts` when needed, listed in your report) |
| Phone companion UI + Signal Weave | Cursor | `src/phone/**`, `phone.html` |

Changes to `src/shared/events.ts` (the contract) go through Claude Code.

Each task has a card in `docs/tasks/`. Work on the branch the card names, keep `npm test` and `npm run typecheck` green, and end with a short report: what changed, how to try it, what you were unsure about.

## Decisions so far

See `docs/decisions.md`.
