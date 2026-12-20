# 011 · Claude Code: Ghostlink phone v2 — report

**Agent · model:** Claude Code · Opus 5.5
**Branch / commits:** `claude/011-phone-v2` · see `git log main..claude/011-phone-v2`
**Started / finished:** 2026-12-20 20:21 / 2026-12-20 21:05 (mock done; the pass against Codex's real v3 game happens in the 007–011 review merge)

## What changed

The phone is rebuilt around vision §5–6 on contract v3. Five tabs: **Map · Cameras · Kit · Comms · Intel**, plus a Breach button and two hack overlays.

**Link and state**
- `linkState.ts` (new): one reducer (`reduceLink`) turns game events into what the screens read: map, state, comms, intel, alert, results by request id, the watched camera and its last frame, the pending hack prompt. The real link and the mock both go through it.
- `useGhostlink.ts`: rewritten on the reducer. `act`, `tag`, `watch`, `clearHackPrompt`; re-sends `WATCH_CAMERA` after a reconnect.
- `useMockGhostlink.ts` + `MockLinked.tsx`: the mock, loaded lazily (its own 45 KB chunk) so real players never download it.
- `haptics.ts` (new): one `buzz()`; skips vibrate before the first tap (no more console errors) and where the API is missing.

**v3 mock (`?mock=1`)** in `mock/`
- `estate.ts`: a 240 × 190 m estate with three buildings and floors (main G/1/2 with terraces, warehouse G/1, third building B/G/1 with the dungeon), docks, gates, roads, climb spots, 10 outside cameras, 20 inside, lights, doors, 16 guards on patrol loops, and a scripted operative route.
- `session.ts`: a headless, seeded mock game. It sends `MAP`, `SESSION_STATE` at 5 Hz, `CAMERA_FRAME` at 4 Hz, comms, intel and alerts, and answers every phone request with the v3 rules: exterior owned from the start, breach only from inside, camera quick-hack via `HACK_PROMPT`/`hackId`, tagging only what the watched camera sees, charges with one fire action, uplink at 25 % time. The operative walks the whole route and waits at the gate, the loading camera, both breaches and the data-room door (each wait times out so the mock never sticks).
- `feed.ts` + `feedCanvas.ts`: camera frames from a grid raycaster (walls, low cover, fences, windows, floor casting, figures, CCTV noise), JPEG at 320 × 180, about 20 KB.
- A **MOCK ▾** menu: skip a wait, trigger a quick hack, jump to the camera hack or either breach, place C4/noise/EMP, raise alert 2, restart.

**Map (main screen)** in `map/`
- `MapScreen.tsx` + `mapRender.ts` + `viewport.ts` + `tiles.ts`: canvas map of the whole estate. Pan, pinch, wheel, double-tap zoom, follow mode, fly-to. Building chips across the top; a floor switcher for the building in view (your floor marked, guard counts per floor). Other floors ghosted underneath. Camera cones only for networks you own (watched one in cyan, disabled ones dashed). Guards: chevrons by status, diamond when tagged, `?` when suspicious, X when down, ghost dots on other floors. Smooth 5 Hz → 60 fps interpolation. Labels keep clear of the on-screen buttons.
- `MapSheet.tsx`: tap anything for a sheet: device actions (kill light, unlock, view/stop feed, detonate/activate/trigger), guard details, the operative, extraction, a building's floors, network and guards.
- A picture-in-picture of the watched feed sits on the map.

**Cameras** (`cameras/CamerasScreen.tsx`): groups by network and floor (the building you are in first, then the grounds). Locked buildings collapse to a floor count. The viewer streams frames; guards in view get a TAG box (big hit area) → `TAG_ENEMY`; swipe or arrows to cycle; show on map; NO SIGNAL / LINKING / SIGNAL LOST states.

**Kit** (`kit/KitScreen.tsx`): placed charges first, with distance and one big fire button (C4 needs a second tap); carried items with counts and equip (`EQUIP_ITEM`); flashlight state.

**Breach and quick hack**
- When `player.breachable` is set, **BREACH <BUILDING>** sits above the tabs → Signal Weave (unchanged) → `HACK_FINISHED { kind: 'breach' }`.
- `hacking/shutter.ts` + `QuickHack.tsx` + `shutter.css` (new): **Shutter**, the quick camera hack. Three rings, outside in; tap as the sweep crosses the gap; narrower, faster, and reversing each ring; 8 s, three misses lock you out. Opens by itself on `HACK_PROMPT` → `HACK_FINISHED { kind: 'camera', hackId }`.
- Abort sends `HACK_FINISHED` with outcome `aborted`, then `PHONE_RELEASED`.
- `hacking/dev.html`: plays either hack on its own (`?game=shutter`).

**Everything else**: `App.tsx` (tabs, overlays, toasts for rejected actions, alert changes, new networks and comms; tap a toast to clear it), `ui.tsx` (two-tap confirm, device action buttons with sending/done/why-not feedback), `panels.tsx` (Comms, Intel with objectives), `icons.tsx`, `itemMeta.ts`, `phone.css`.

**Relay** (`server/relay.ts`, `server/vitePlugin.ts`, `src/shared/relayProtocol.ts`, `src/shared/relayClient.ts`): the message cap goes from 64 KB to 1 MiB (`RELAY_MAX_MESSAGE_BYTES`). The estate `MAP` alone is about 100 KB, so a v3 game could not reach the phone through the old cap. The client now drops and warns about anything over the cap instead of having its socket closed.

**Removed**: the old annex mock and map (`mockScenario.ts`, `annexMap.ts`, `MapView.tsx` and their tests). The phone no longer imports anything from `src/game/`.

**Tests** (+41, 100 in all): `shutter.test.ts`, `linkState.test.ts`, `model.test.ts`, `map/viewport.test.ts` (and the label dodge), `mock/feed.test.ts`, `mock/session.test.ts` (gate wait, breach rules, quick-hack outcomes and expiry, aborts, feeds and tagging, locked cameras, charges, equip, the whole route, uplink time), and a relay test for an estate-sized message.

## How to try it (60 seconds)

1. `npm run dev`, open `http://localhost:5173/phone.html?mock=1` (phone size, or on a phone on the same Wi-Fi).
2. Watch the operative walk up from the pier. When the handler says the gate is locked, tap the orange door on the map → **Unlock**.
3. **Cameras** → *Dock camera*. Tap the TAG box on a guard; they stay on the map.
4. **MOCK ▾ → Jump: warehouse breach** → **BREACH WAREHOUSE** → route IN to TGT. Inside cameras unlock; the floor switcher shows G/1.
5. **MOCK ▾ → Quick hack: nearest camera** → tap when the sweep crosses the bright gap, three times.
6. **Kit**: fire the placed noise-maker; **MOCK ▾ → Place C4 here**, then *Detonate*, tap again.
7. `http://localhost:5173/src/phone/hacking/dev.html?game=shutter` plays Shutter on its own.

## Tuning / decisions

- **Shutter:** gaps 58°/46°/36°, sweeps 200/255/320 °/s, the gap starts 130–230° ahead, ±4° grace, 8 s limit, 3 misses. Clean = all three rings, ≤ 1 miss, ≤ 6 s (camera off 25 s); noisy = all three otherwise (15 s); partial = 1–2 rings when time runs out (8 s); failed = lockout or no rings (alert). A perfect run takes about 2.3 s, a typical one 4–6 s. Trace: clean 2+, noisy 2 + 7/miss + 3/s over 4.5 s, partial 8 + 7/miss, failed 16–36.
- **Map:** 4 px per tile layers, max zoom 28 px/m, room names from 3.2 px/m, guard labels from 5 px/m. Interpolation 210 ms. Follow mode re-centres smoothly; any drag turns it off.
- **Feeds:** 320 × 180 JPEG at quality 0.6 (~20 KB per frame at 4 Hz). Stale after 2.2 s with no frame.
- **Who sees what:** camera cones only for networks you own; locked buildings show their cameras' positions but no cones.
- **Toasts:** at most 3, 3.2 s each, two lines, hidden while a hack is open.

## Edits outside my lane

None. (`agents/**` for this report, the board and the log.)

## Unsure about / follow-ups

Checked against Codex's real v3 game in the review merge, not here:
- **Tile legend:** `map/tiles.ts` maps the characters the mock uses. It must match Codex's `src/game/level/legend.ts`; unknown characters draw as floor.
- **Charges:** the phone reads a charge's kind from `state.item` (or `state.kind`), then from its action (`detonate` = C4, `activate` = noise-maker, `trigger` = EMP).
- **Cameras** must offer `'watch'` in `actions` when watchable; the phone only offers feeds for those.
- **Aborted hacks:** the phone sends `HACK_FINISHED` with outcome `aborted`; the game should treat that as a no-op (the mock does), not as a failure.
- **Floors:** `FloorSnapshot.rooms` are in world coordinates.
- **v2 leftovers** (`accessPoint`, `'terminal'`, `HACK_COMPLETED`) are still in the contract; card item 8 removes them once the v3 game is merged.
- Not yet tried on a real phone (only 375 × 812 in the browser pane).
