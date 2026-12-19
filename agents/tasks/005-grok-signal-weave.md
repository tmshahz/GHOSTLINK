# 005 · Grok (Cursor): Signal Weave hacking minigame

> **Paste this** into a second Cursor agent with model **Grok 4.7**:
> ```text
> Read AGENTS.md, agents/README.md and .cursor/rules/ghostlink.mdc, then do agents/tasks/005-grok-signal-weave.md. Create and work on branch grok/005-signal-weave. Log start and finish with npm run log, and write your report to agents/reports/005-grok-signal-weave.md.
> ```

**Branch:** `grok/005-signal-weave` · **Lane:** `src/phone/hacking/**` only · **Runs alongside:** 003, 004
Read brief §17 (Signal Weave) and §4.4 (every strong action has a consequence).

## Goal
Replace the inside of `src/phone/hacking/SignalWeave.tsx` (currently "tap 4 nodes") with the real minigame. **Keep `SignalWeaveProps` exactly as it is**: the rest of the phone app depends on it. You can add files in `src/phone/hacking/`.

## The game
- A small network graph on the phone: **entry** node, **target** node (named `targetName`), 4–8 **relay** nodes, 1–2 **security** nodes (red), and an optional **intel** node (amber).
- The player builds a route from entry to target by dragging or tapping between *adjacent* nodes. Each link adds trace. Linking through a security node adds a lot. The intel node is a detour that costs time and trace, and marks the result as "intel gained" (just a `console.info` for now, plus a visible badge).
- A **trace pulse** creeps from a corner of the graph along links toward the player's route. If it reaches the route before the route is complete, the outcome is `failed`.
- **Outcomes:** `clean` (short route, low trace), `noisy` (finished with high trace), `partial` (finished, but cut short by the pulse, i.e. the player tapped "force" with a broken route), `failed` (pulse caught you), plus abort → `onAbort()`. `traceAdded` is 0–100 from links and time taken.
- Generate the graph from `seed` (seeded RNG): always solvable, different each time, fits a 375 px wide portrait screen.
- **Feel:** completable in 10–25 s. Touch-first, big hit areas, haptic ticks (`navigator.vibrate(10)`) on each link, cyan for your links, red for security, and icons or patterns as well as colour. Short, satisfying "breach" moment at the end.
- Call `onStart()` once on mount (already done in the stub), then exactly one of `onFinish(result)` / `onAbort()`.

## Build and test
- Pure logic (graph generation, adjacency, scoring, pulse movement) in `src/phone/hacking/weave.ts` with vitest tests in `weave.test.ts`: always solvable for 200 seeds; a direct route scores `clean`; a route through security scores `noisy`; the pulse reaching the route gives `failed`.
- A dev page is optional: `phone.html?weave=1` may render just the minigame. If you add it, add it inside the hacking folder and mention it in your report; 004 owns `App.tsx`.

## Done when
- `npm run typecheck` and `npm test` pass. Plays well at 375×812 on a phone.
- Against the real game: from the office terminal, breaching the security net with a clean run disables the stairwell camera for 25 s (noisy 15 s, partial 8 s).
- Committed on `grok/005-signal-weave`. Report in `agents/reports/005-grok-signal-weave.md`.
