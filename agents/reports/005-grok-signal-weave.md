# 005 · Grok: Signal Weave — report

**Agent · model:** Grok (Cursor) · Grok 4.7
**Branch / commits:** `grok/005-signal-weave` · (this commit)
**Started / finished:** 2026-12-20 04:41 / 2026-12-20 05:06

## What changed
- `src/phone/hacking/weave.ts` — seeded graph generation, adjacency, route helpers, trace/scoring, pulse movement.
- `src/phone/hacking/weave.test.ts` — 200-seed solvability + spacing, direct route = `clean`, security route = `noisy`, pulse catch = `failed`, force = `partial`.
- `src/phone/hacking/SignalWeave.tsx` — real minigame. `SignalWeaveProps` is unchanged.
- `src/phone/hacking/weave.css` — self-contained phone styles (did not touch `phone.css`).
- `src/phone/hacking/dev.html` + `dev.tsx` — optional local preview. Vite serves it at `/src/phone/hacking/dev.html`. Did not add `phone.html?weave=1` because 004 owns `App.tsx` / `phone.html`.

## How to try it (60 seconds)
1. `npm run dev` in this worktree (or after merge).
2. Fast preview: open `http://localhost:5173/src/phone/hacking/dev.html` at 375×812.
3. Real loop: start the game, stand at the office terminal, link the phone, **Breach SECURITY net → Stairwell camera**. Drag or tap adjacent nodes from ▶ IN to ◎ TGT. FORCE cuts a broken route short. ABORT backs out.

Verified on this branch against the live game: a clean office-terminal breach disabled the stairwell camera (`DISABLED 23s` a couple of seconds after the 25 s clean window started) and granted the security net.

## Tuning / decisions
- Graph: 1 entry, 1 target, 4–8 relays, 1–2 security, optional intel (~74%). Always has a security-free path so `clean` is possible. Nodes are separated so they fit a 375 px portrait screen with ≥44 px hit areas.
- Trace: 6 per link, +26 per security node on the route, +8 for intel, +1.4/s after 7 s, +14 if forced. Clamped 0–100.
- `clean`: finished, no security, hop count ≤ shortest safe path + 1, trace ≤ 38. Otherwise a finished route is `noisy`.
- Pulse: 4.5 s grace, then 2.6 s per hop, starts on a far corner node and walks toward the unfinished route. Touching the route fails the breach.
- Intel: visiting the amber ◆ node logs `console.info('Signal Weave: intel gained')` and shows an INTEL GAINED badge. The contract has no intel field yet, so the game does not receive it.
- Seed is frozen for the lifetime of one mount. The current Step 0 `App.tsx` passes `seed={Date.now()}` on every render; without the freeze the graph reshuffled under the pulse and crashed.

## Edits outside my lane
none

## Unsure about / follow-ups
- 004 / Claude: pass a stable `seed` into `<SignalWeave>` (for example the terminal id hashed with a breach counter) instead of `Date.now()` each render.
- 004: `phone.html?weave=1` still needs a one-line App/main check if you want that URL. The hacking-folder preview works without it.
- Contract wish: `HackResult` could carry `intelGained: boolean` so a detour can award intel instead of only a console line.
- The Step 0 phone page still shows the map above the breach, so the minigame sits below the fold until 004's shell lands. The weave itself is sized for 375 px.
