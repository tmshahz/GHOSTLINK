# 004 · Grok: phone companion UI — report

**Agent · model:** Grok (Cursor) · Grok 4.7
**Branch / commits:** `grok/004-phone-ui` · see `git log`
**Started / finished:** 2026-12-20 04:41 / 2026-12-20 04:52

## What changed
- `phone.html` — `maximum-scale=1`, `viewport-fit=cover`, telephone format detection off. Pairing input stays ≥ 16 px (40 px) so iOS does not zoom.
- `src/phone/App.tsx` — five-tab shell (Map · GhostNet · Intel · Kit · Comms), top strip (link / alert / trace), floating Breach CTA on every tab when `player.accessPoint` is set. Breach still renders `<SignalWeave>` with the same props as Step 0. `?mock=1` skips pairing and uses the mock hook.
- `src/phone/useMockGhostlink.ts` — same return shape as `useGhostlink`. Buzzes on new comms and alerts.
- `src/phone/mockScenario.ts` — scripted annex session: operative walks yard → bay → office, kit changes, comms arrive, enemies go confirmed → stale, lights/doors/breach respond to phone requests.
- `src/phone/annexMap.ts` — read-only `MapSnapshot` from `src/game/level/annex.ts`.
- `src/phone/MapView.tsx` — tiles, room names, current-room highlight, operative arrow, device glyphs (lights on/off, cameras online/disabled + countdown, doors locked/open, terminals), confirmed filled vs stale dashed/fading tracks. Pinch and double-tap zoom.
- `src/phone/panels.tsx` — GhostNet by zone (owned cyan + actions; locked “breach required”), trace bar with a mark at 60, kit cards with hints, dated comms feed, intel (placeholders in mock only).
- `src/phone/icons.tsx`, `src/phone/itemMeta.ts` — icons plus colour; kit hints such as “Tranq: click a guard on the laptop”.
- `src/phone/phone.css` — near-black / cyan shell, safe areas, tap targets ≥ 44 px, one-thumb tab bar.
- `src/phone/annexMap.test.ts`, `src/phone/mockScenario.test.ts` — map matches annex; mock walk, stale tracks, light toggle, door unlock.
- `src/phone/useGhostlink.ts` — unchanged. Real mode still talks only through this hook.
- `src/phone/hacking/**` — untouched (task 005).

## How to try it (60 seconds)
1. Mock: `npm run dev` → `http://localhost:5173/phone.html?mock=1`. Watch the walk, open GhostNet and kill a light / unlock the storage door, wait until the office Breach CTA appears, finish the placeholder weave. Stairwell camera should read DISABLED with a countdown.
2. Real: start the game, scan the QR or press **P**, Enter. From the phone: toggle a utilities light, unlock the storage door, equip the noise-maker, stand at the office terminal, breach. Camera shows DISABLED with seconds left.

## Tuning / decisions
- Tabs replace the old single scrolling page so each section is one thumb away.
- Breach CTA sits above the tabs on every screen while an access point is in range, matching the card.
- Mock imports annex read-only so the phone map is the real 48×38 layout without a laptop.
- Trace warning colour starts past 60, as specified. Alert uses a dot plus the number (colour is not the only cue).
- Intel placeholders exist only in mock mode. Real Intel shows the mission objective until the game sends files.
- Stale tracks fade over 30 s (`time - lastSeenAt`), matching the planned tracking drop in task 003.

## Verified
- `npm run typecheck` and `npm test` (24 tests) pass.
- Mock at 375×812: tabs, light toggle, door unlock, kit, comms styling, breach → camera DISABLED with countdown.
- Real game (code 4577): linked, yard light off in the sim, storage door unlocked, noise-maker equipped, office breach granted the security net, stairwell camera `disabled` with ~24 s left.
- Tap targets measured ≥ 44 px. Pairing input 40 px.

Screenshots: `agents/reports/004-screens/`.

## Edits outside my lane
- `agents/LOG.md`, this report, and the screenshots folder (required by the agent workflow).
- Read-only import of `src/game/level/annex.ts` (the card asked for this). No edits to level, sim, contract, or hacking.

## Contract wishes
- `useGhostlink` does not yet keep `INTEL_DISCOVERED`. Fine for this slice; needed when intel files start arriving.
- `DeviceSnapshot` has no camera facing/fov, so the map cannot draw vision cones. Optional later.
- Real tracking stays empty until task 003 fills `trackedEnemies()`. The map already draws confirmed vs stale.

## Unsure about / follow-ups
- Default map zoom fits the whole annex, so glyphs are small until pinch/double-tap. Readable, but a “follow operative” default could help on a real phone.
- Task 005 will replace the inside of Signal Weave; this shell only hosts the current props.
- Not tested on a physical iPhone/Android, only Chromium at 375×812 with mobile emulation.
