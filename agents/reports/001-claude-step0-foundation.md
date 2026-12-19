# 001 · Claude Code: Step 0 foundation — report

**Agent · model:** Claude Code · Opus 5.5
**Branch / commits:** `main` · 420b2f8
**Started / finished:** 2026-12-20 03:55 / 2026-12-20 04:18

## What changed
- Vite + TypeScript app: game at `/`, phone companion at `/phone.html`.
- `server/relay.ts` + `vitePlugin.ts`: local WebSocket relay on the dev server, 4-digit rooms, host reclaim after reload, empty-room expiry. `/relay-info` gives LAN URLs for the QR code.
- `src/shared/events.ts`: the game ↔ phone contract. `relayClient.ts`: reconnecting browser client.
- `src/game/sim/*`: headless simulation (grid collision, line of sight, authored light, devices, network zones, trace, hack validation, snapshots).
- `src/game/render/*`: rainy, foggy night yard → loading bay → security room; procedural props, lights with fake volumetric beams, iso camera.
- `src/phone/*`: pairing, map, device toggles, placeholder breach, comms.
- `AGENTS.md`, `CLAUDE.md`, `.cursor/rules`, `docs/decisions.md`, first Codex and Cursor cards.

## How to try it
`npm run dev` → open localhost:5173 → scan the QR code (same Wi-Fi) or press P → Enter.

## Verified
16 tests, typecheck and build passed. Tested in the browser with the desktop fallback: pairing, light toggle, uplink slow-mo, breach → camera disabled. Not yet tested on a real phone.

## Follow-ups
Guards are blind and cameras see nothing (→ task 003). Phone UI is plain (→ 004/005).
