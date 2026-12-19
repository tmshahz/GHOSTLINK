# Cursor task 01: phone companion UI and Signal Weave

**Branch:** `cursor/phone-ui` · **Lane:** `src/phone/**`, `phone.html` only · **Model:** Grok 4.7 is fine
Read `AGENTS.md` and `.cursor/rules/ghostlink.mdc` first, then brief §8 (companion experience) and §17 (Signal Weave).

## Goal

Turn the plain Step 0 phone page into the real Ghostlink companion. It should feel like a covert intelligence device: dark, precise, calm, a little paranoid. Keep using `useGhostlink` and the types in `src/shared/events.ts`. Don't change the contract; if you need a field, write it in your report.

## Build

1. **Mock mode:** `phone.html?mock=1` runs the UI against fake data (a fake `useGhostlink` that replays a scripted `MapSnapshot` + `SESSION_STATE`s, enemies going confirmed → stale, comms arriving). This lets you build without the game running. Keep real mode unchanged.
2. **Shell:** five tabs (Map · GhostNet · Intel · Status · Comms) in a bottom tab bar, plus the link status and alert/trace strip at the top. Buzz (`navigator.vibrate`) on alerts and new comms.
3. **Map:** improve `MapView.tsx`: crisp tiles, operative arrow, devices with icons, enemies **solid = confirmed** and **hollow/fading = stale** (fade by `time - lastSeenAt`), terminal "in range" pulse, pinch or double-tap zoom optional.
4. **GhostNet:** devices grouped by network zone. Owned zones are cyan with action buttons; locked zones show a lock and "breach required". When `state.player.accessPoint` is set, show a big **Breach** call-to-action.
5. **Signal Weave** (replaces `PlaceholderBreach` in `App.tsx`; brief §17): a touch network graph. Entry node → relays/security nodes → target node, plus an optional intel node. The player drags or taps to connect adjacent nodes. Each link adds trace, and a trace pulse creeps along the graph. Touching a security node adds a lot of trace. Finish in about 10–25 s.
   - On start, send `{ type: 'PHONE_ENGAGED', mode: 'hack' }`.
   - On finish, send `HACK_COMPLETED` with `outcome` (`clean` / `noisy` / `partial` / `failed`) and `traceAdded` (0–100).
   - On abort, send `PHONE_RELEASED`.
   - Generate the graph from a seed so it differs each time and is always solvable.
6. **Status, Intel, Comms:** simple, well-typeset lists from the snapshot and `COMMS` (Intel can show placeholder entries in mock mode only).

## Done when

- Works at 375×812 portrait in iOS Safari and Android Chrome, one thumb, no zoom-on-input, safe areas respected.
- Against the real game (`npm run dev`, scan the QR or press P for the desktop fallback): breach the security net from the terminal, and the exit camera shows DISABLED with a countdown.
- `npm run typecheck` passes. Commit on `cursor/phone-ui`.
- Report: what changed, screenshots if you can, anything you wanted from the contract.
