# 015 · Claude: rebuild the phone

> **Paste this** into a new Claude Code chat with model **Opus**, opened on the GhostLink folder with the worktree option **off**:
> ```text
> Read AGENTS.md, then do agents/tasks/015-claude-phone-v3.md from start to finish. Work directly on main in this folder: no new branch, no worktree, no new folders. Another agent is working in src/game at the same time, so follow the card's shared-folder rules exactly. Log start and finish with npm run log, and write your report to agents/reports/015-claude-phone-v3.md.
> ```

**Works on:** `main`, in place · **Runs alongside:** 014 (Codex, game) · **Your port:** 5182

**Lane:** `src/phone/**`, `phone.html`, your own report and screenshots. **Not** `src/game/**`, `src/shared/**`, `server/**`, `AGENTS.md`, `CLAUDE.md` or `docs/**`. For this task, that is narrower than Claude's usual lane.

## Goal

The owner isn't fond of the phone app. It's fiddly, it loses your place and it makes you hunt for things while guards are closing in. Rebuild it as a sharp spy device you can use with one thumb in a two-second glance.

**The test that matters most:** every common action takes one or two taps, and the phone never moves you somewhere you didn't ask to go.

## Working in the shared folder

The owner wants **no new folders and no new branches**. You and the other agent work at the same time in the same checkout, `/Users/taimurshahzada/Cursor/GhostLink`, directly on `main`. This replaces the branch rule in `agents/README.md`.

- Do not run `git worktree add`, `git checkout`, `git switch`, `git stash`, `git reset`, `git restore`, `git clean`, `git pull`, `git rebase` or `git commit --amend`. Any of these can destroy the other agent's unsaved work. If your tool put you in a separate worktree, stop and tell the owner.
- Edit only the files in your lane. Changes you see elsewhere belong to the other agent or the owner: leave them.
- Commit small and often, by path. Never use `git add -A`, `git add .` or `git commit -a`. Use `git add <your files>` and then `git commit -m "<message>" -- <your files>`. If git says the index is locked, wait a few seconds and retry.
- If a test or type error comes from a file outside your lane, it is probably the other agent mid-edit. Wait and run it again. If it stays broken, put it in your report. Don't fix it.
- Do not push. Claude Code reviews first, then pushes.
- The owner may have the game running on port 5173. Never stop a server you didn't start. Use `npx vite --port 5182 --strictPort` for yours.
- Every saved file hot-reloads any open copy of the game, so save complete edits, not half-finished ones.

## Look and feel

Reference images are in `art direction/` (note the space). **`revision-02/` wins** wherever it has a newer version. Images 04 and 08 in the main folder still apply. Open the images; don't rely on the prompt text alone.

The interface should feel like an old-school spy codec made today: terminal-like, sparse, sharp, a little dangerous. Thin lines, square corners, condensed capitals for titles, monospace for data, and very light scanlines or flicker on transitions only. No rounded cards, gradients or glass blur. Approximate palette from the reference board:

| Ink | Graphite | Limestone | Seawater | Amber | Signal cyan | Danger |
|---|---|---|---|---|---|---|
| `#0B0D11` | `#35373B` | `#C9B79C` | `#14293E` | `#C0853F` | `#22D0DA` | `#E5383B` |

Limestone for titles and text, cyan for Ghostlink and things you control, amber for caution, red for danger only. Never rely on colour alone: pair it with a shape, icon or word.

## Read first

- This card, then `docs/vision-v2.md` §5 and §6, and rows 28 onward of `docs/decisions.md`. Where they disagree, this card wins.
- `src/shared/events.ts`: the fields marked **014** are new. Codex is filling them in on the game side **while you work**, so they may be missing. Treat each one as optional and hide what depends on it.
- The mock (`src/phone/mock/**`) runs the phone without a game. Add every new field and action to it first, so you can build and test everything without waiting for Codex.

## What's wrong today

1. **Closing a feed strands you.** Opening a feed from the map switches to the Cameras tab (`App.tsx`, `onOpenFeed`), so X leaves you in the camera list instead of back on the map.
2. **The map forgets.** `MapScreen` keeps its view in local state and unmounts on every tab change, so position, zoom and floor reset.
3. **Getting back to yourself isn't obvious.** There's a follow button, but it's a small icon among others.
4. **Disabling a camera needs you within 3 m of it.** That changes: see the remote hack below.
5. **The building breach is too complicated and messy** (`SignalWeave.tsx`, `weave.ts`).

## Build

Commit after each part, with the phone working.

**1. Map**
- Follows the operative by default. Dragging or zooming stops following and stays **exactly** where you left it, through tab changes, feeds and hacks, until you change it.
- When you're not following, show a large, labelled **"Back to me"** button within thumb reach. One tap returns to the operative, the right floor and a sensible zoom.
- Feeds open **over** the map or wherever you came from. X, or swiping down, returns you to exactly that place.
- Show `lastKnown` as a clear ghost marker, "They last saw you here", which fades out when it goes null.
- Easy to read at a glance: bigger icons, less clutter when zoomed out, generous tap areas. When things overlap, let the player choose instead of guessing.

**2. Cameras**
- **Remote hack:** a big **"Disable 6s"** button in the feed and in the map popup, shown when the camera's `actions` include `'disable'`. Send `REQUEST_DEVICE_ACTION` with action `'disable'`. One tap, no minigame.
- Show a countdown while the camera is off, and the wait (`remoteHackReadyIn`) before the next one. When it's unavailable, say why in a few words: locked network, already used, recharging.
- Opening a feed must not slow or freeze the game.
- Easy previous and next between feeds. Put the nearest cameras first.
- Keep tagging guards by tapping them in the feed.
- **Keep the close-up quick hack (Shutter) as it is.** The owner likes it.

**3. The building breach: a new, much simpler game**
- Replace Signal Weave completely and delete its code.
- One idea, understood in three seconds without reading instructions. One thumb, about 8–12 s, readable at arm's length. It must feel different from Shutter, which is timing taps on a spinning ring.
- Suggested: a short codec signal appears as 4 big symbols, then you tap them back in order from a small grid. Three quick rounds, each slightly longer. If you find something better after trying it, use that and say why.
- **Forgiving:** a mistake costs a little time and trace, and replays the current round. It should be hard to fail outright. Keep a visible way to back out.
- Keep the existing `HACK_FINISHED` message and result meanings, so the game doesn't change. Rules go in a pure, seeded, tested module.

**4. Status at a glance**
- A slim strip on every screen: health (`health` / `maxHealth`), the alert state (`threat`) and the current objective. Match the game's ring: red and flashing when hunted, red emptying counterclockwise when they've lost you, amber emptying for caution, green and then gone when clear, each with its own icon or word.
- Score on the mission view and end card.
- When `mission.paused` is true, show a calm "Paused" state and disable actions.
- Respect the phone's reduced-motion setting for flashing.

**5. Kit**
- Add smoke grenades. Medkits never appear in the kit.
- Remote triggers (C4, noise-maker, EMP) reachable in one tap from the map as well.

**6. Overall look**
- Apply the look above to every screen. Fewer, larger controls, the main action always near the thumb, and nothing smaller than 44 px to tap.
- Cut anything that isn't used during a mission. Simplify the tabs if you can, but keep Comms.

**7. Comms: leave it alone**
- Don't redesign, move or remove the Comms tab or change what it shows. It may pick up shared colours and fonts, and nothing else.
- For context only: later, the computer screen will flash "CALL", you'll answer on the phone, the game will pause, and the story scene will play there as a phone call. **Don't build this now.** Just don't make it harder.

## Rules that must hold

- The phone displays state and asks. The game decides. Never assume a request worked before `ACTION_RESULT` or the next snapshot, but do show the tap registered at once.
- The game sends state 5 times a second. Animate countdowns and rings smoothly between updates.
- Works in portrait on small iPhones and Android phones, in Safari and Chrome, with safe areas. No accidental zooming or page scrolling.
- Also works embedded in the desktop game (**P** opens it in a frame).
- No new dependencies unless clearly worth it. If you need a contract change, put it in your report.

## Tests

Cover at least: the map view surviving tab changes and feeds, Back to me, X returning to where the feed was opened, the remote hack's available, active and cooldown states, the new breach game (deterministic, forgiving, finishable), and older games that don't send the new fields.

## Done when

- You've used it in a browser at 375 × 812 and 390 × 844 against the mock: every screen, every action, with screenshots.
- You've paired it with the real game on your port and opened a feed, tagged a guard, switched a light and breached a building. Check the new fields too if Codex has landed them, and list clearly what you couldn't check.
- `npm test`, `npm run typecheck` and `npm run build` pass.

## Report

`agents/reports/015-claude-phone-v3.md` from the template, with before and after screenshots in `agents/reports/015-screens/`, taps needed for each common action before and after, how the new breach works and why, and what still needs a real phone to confirm.
