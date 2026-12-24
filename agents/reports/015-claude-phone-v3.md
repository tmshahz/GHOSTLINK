# 015 · claude: Phone companion v3 — report

**Agent · model:** claude · Claude Opus 5.6
**Branch / commits:** `main` (not pushed) · ad5178a, f538120, a94937e, e8c14d1, f00529d, ab6820c, plus the commit with this report
**Started / finished:** 2026-12-24 04:47 / 2026-12-24 05:23

The phone is rebuilt around two rules: common actions take one or two taps, and the phone never changes tab or moves the map unless you ask. 209 tests, typecheck and build pass.

## Before and after

| | |
|---|---|
| Map (before, following, after dragging) | ![](015-screens/compare-map.jpg) |
| Cameras (before, list, feed over the map) | ![](015-screens/compare-cameras.jpg) |
| Kit (before, Kit tab, triggers on the map) | ![](015-screens/compare-kit.jpg) |
| Breach (before ×2, after ×2) | ![](015-screens/compare-breach.jpg) |
| Remote camera hack | ![](015-screens/after-camera-hack.jpg) |
| Alert ring: hunted, lost, suspicious, clear | ![](015-screens/after-alerts.jpg) |
| Chooser, paused, mission, end, Comms | ![](015-screens/after-states.jpg) |
| Paired with the real game | ![](015-screens/real-game.jpg) |
| The P phone inside the game | ![](015-screens/real-p-phone.jpg) |

## Taps per action

| Action | Before | Now |
|---|---|---|
| Back to yourself on the map | 1, small unlabelled icon | 1, large "Back to me" |
| Open a feed from the map | 2, and it moved you to Cameras | 2, slides over the map |
| Return from that feed | 3 or more: X, Map tab, find your place again | 1: X or swipe down, same place |
| Next or previous camera | 1 | 1, or swipe sideways |
| Switch a camera off from afar | not possible (within 3 m, plus Shutter) | 1 in a feed, 2 from the map |
| Fire a noise-maker or EMP | 2 to 3 | 1 from the map; 2 from another tab |
| Detonate C4 | 3 | 1; 2 if you are close to the blast |
| Switch a light | 2 | 2 |
| Tag a guard in a feed | 1 | 1 |
| Start a breach | 1 | 1 |
| Hold another item | 2 | 2 |
| Objectives and score | 1 (Intel tab, no score) | 1, tap the status strip from any screen |

## What changed
- `map/mapCamera.ts`: where the map looks, kept above the screens, so tabs, feeds, hacks and restarts can't move it.
- `map/MapScreen.tsx`, `mapRender.ts`, `MapSheet.tsx`, `pick.ts`: bigger icons, less drawn when zoomed out, "Which one?" when things overlap, "They last saw you here", charge triggers, short popup with large buttons.
- `cameras/Feed.tsx`, `CamerasScreen.tsx`: feed slides over any screen; nearest cameras first; order fixed while a feed is open.
- `remoteHack.ts`, `clock.ts`, `ui.tsx`: "Disable 6s", its countdown and wait, and the reason when it can't be used. Countdowns run smoothly between updates.
- `StatusStrip.tsx`, `status.ts`: alert ring, health, objective and short notices on every screen. Notices no longer float over buttons.
- `hacking/Breach.tsx`, `signal.ts`: the new breach. `weave.ts`, `weave.css` and their test are deleted. Shutter plays as before; only its colours changed.
- `kit/KitScreen.tsx`, `panels.tsx`: smoke added, medkits and loose ammo hidden, mission view, end card with score. The Intel tab is gone: its content is in the mission view.
- `App.tsx`, `phone.css`, `icons.tsx`: four tabs, new look. Comms changed only in colours and fonts.
- `mock/`: sends every 014 field. `phone.html?mock=1&legacy=1` plays an older game without them.

## How the breach works, and why
Watch 3 symbols light up, then tap them back on a pad of six. Three rounds: 3, 4, then 5 symbols. A wrong tap adds 8 trace and replays the round. After two slips the symbols stay lit, so it can always be finished. It fails only at 60 trace. After 15 seconds, trace also rises by 1 per second.

It needs no instructions, works with one thumb, and a mistake costs time instead of the breach. A clean scripted run takes about 10 seconds. The same seed always gives the same puzzle.

## How to try it (60 seconds)
1. `npm run dev`, open `/phone.html?mock=1` on a phone. The small "Mock" label at the top opens test actions.
2. Drag the map, change tabs, come back: same place. Tap **Back to me**.
3. Tap a camera, **View feed**, **Disable 6s**, then swipe the feed down.
4. Mock menu: "Place C4 here", "Spotted", "Jump: warehouse breach", "Pause".

## Checked
- **Mock**, 375×812 and 390×844: every screen and action, older-game mode, pause, both end cards. Also 375×667 and 360×640. No button under 44 px, nothing cut off.
- **Real game**, paired on 5182 in headless Chrome: feed, tag, light, breach, remote disable and its return, Shutter played to the end (camera off for 25 s), a door unlocked, C4, noise-maker and EMP placed and fired, hunted → lost → suspicious with the last-seen marker, health, pause, restart, end card, P phone.
- **A feed does not slow the game.** Game time ran at normal speed (1.0×) with a feed open, and the operative walked 2.39 m in the same time with and without one. Frame rate was 51 and 60 fps without a feed (before and after), 56 with one.
- To reach those moments quickly I moved the operative, added items and ended the mission from the console. I did not play a mission from start to finish.
- **A bug found and fixed on the way:** a tap on the map could also press the trigger that slid under the finger, and it fired charges. After the fix, 27 taps across the map fired none.

## Not checked
- **A real phone.** Touch feel, vibration, Safari, notch spacing, one-handed reach and reading it outdoors all need one.
- In the real game: throwing smoke (selecting it on the phone works on the mock) and freeing the prisoner.
- The alert ring going back to "clear" in the real game (seen on the mock).
- Radio sound: the button is there, I did not listen to it.

## Tuning / decisions
- **C4 fires on one tap,** unless you are within 8 m on the same floor; then it asks once more. The blast reaches 6 m, and at close range it took 3 of 5 health in my test.
- Up to three placed charges get a trigger on the map, always in the order they were placed so they never swap under your thumb.
- "Back to me" keeps your zoom if it is sensible, otherwise shows about 65 m across.
- The feed stays open while its camera is off, and reconnects by itself.
- The phone stops the feed while you hack or when its screen is off, so the laptop doesn't draw a picture nobody sees.
- The map redraws at 30 fps when idle, to save battery and keep the P phone light.

## Edits outside my lane
None in `src/game`, `src/shared`, `server` or `docs`. No contract changes needed.

## Unsure about / follow-ups
**Update, 2026-12-24:** the `SignalWeave` stand-in is gone and the feeds are brighter; see report 014. The original notes for Codex:
- `src/game/ui/desktopLink.tsx` still imports `SignalWeave`. I left `src/phone/hacking/SignalWeave.tsx` as a one-line alias to the new breach. Once that import points at `Breach`, delete the alias.
- Several outdoor feeds are close to black (Main drive, Freight road), so guards are hard to spot and tag. A brighter feed picture would help.
- "Seawall, centre gate" showed a large dark-blue shape in the middle of the picture in one run (visible in `real-game.jpg`).
- Outdoor areas have no names in the real level, so the phone can only say "Outdoors".
