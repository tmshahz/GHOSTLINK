# 004 · Grok (Cursor): phone companion UI

> **Paste this** into a Cursor agent with model **Grok 4.7**:
> ```text
> Read AGENTS.md, agents/README.md and .cursor/rules/ghostlink.mdc, then do agents/tasks/004-grok-phone-ui.md. Create and work on branch grok/004-phone-ui. Log start and finish with npm run log, and write your report to agents/reports/004-grok-phone-ui.md.
> ```

**Branch:** `grok/004-phone-ui` · **Lane:** `src/phone/**` **except `src/phone/hacking/**`** (that's task 005), and `phone.html` · **Runs alongside:** 003, 005
Read brief §8 (companion experience) first.

## Goal
Turn the plain Step 0 phone page into the real Ghostlink companion: a covert intelligence device. Dark, precise, calm, a little paranoid. Use only `useGhostlink` and the types in `src/shared/events.ts` (contract v2). Don't change the contract; ask in your report.

## Build
1. **Mock mode:** `phone.html?mock=1` runs the UI on fake data. Write a `useMockGhostlink` with the same return shape as `useGhostlink`. It replays a scripted `MapSnapshot` (use the real `annex` tiles and rooms: import from `src/game/level/annex.ts`, read-only) and `SESSION_STATE`s: the operative walking, enemies going confirmed → stale, comms arriving, the kit changing. Real mode stays unchanged.
2. **Shell:** a bottom tab bar with **Map · GhostNet · Intel · Kit · Comms**, plus a top strip with link status, alert level and trace. Buzz (`navigator.vibrate`) on alerts and new comms. When `player.accessPoint` is set, a **Breach** call-to-action floats above the tabs on every screen.
3. **Map:** crisp tiles, room names (from `MapSnapshot.rooms`), operative arrow, devices with icons (lights on/off, cameras online/disabled with countdown, doors locked/open, terminals). Enemies: **solid = confirmed**, **hollow + fading = stale** (fade by `time - lastSeenAt`). Highlight the room the operative is in. Pinch or double-tap zoom is optional.
4. **GhostNet:** devices grouped by network zone. Owned zones are cyan with their actions (`actions[]`); locked zones show a lock and "breach required". Show trace as a bar with a warning past 60.
5. **Breach flow:** render `<SignalWeave … />` from `src/phone/hacking/SignalWeave.tsx` exactly as `App.tsx` does today (same props). Task 005 is rebuilding its inside in parallel, so don't edit that folder.
6. **Kit:** `player.inventory` as cards (name, count, an icon), tap to equip (`EQUIP_ITEM`), flashlight state, and a hint line per item ("Tranq: click a guard on the laptop").
7. **Intel / Comms:** comms as a dated feed (handler / system / intercept styled differently). Intel can be placeholder entries in mock mode only.

## Done when
- Works at 375×812 portrait in iOS Safari and Android Chrome, one thumb, tap targets ≥ 44 px, safe areas respected, no zoom-on-input.
- Against the real game (`npm run dev`; scan the QR or press **P** for the desktop fallback): toggle lights, unlock the storage door, equip items, breach from the office terminal (→ the camera shows DISABLED with a countdown).
- `npm run typecheck` and `npm test` pass. Committed on `grok/004-phone-ui`.
- Report in `agents/reports/004-grok-phone-ui.md`: what changed, screenshots if you can, contract wishes.
