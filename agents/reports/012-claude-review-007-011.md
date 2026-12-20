# 012 · Claude Code: review of 007, 008, 009, 010, 011

**Agent · model:** Claude Code · Opus 5.5
**Branch:** `review/merge-007-011` (all three branches merged together, not yet on `main`)
**Date:** 2026-12-20

## Verdict

All five tasks are **done, stayed in their lanes, and work together**. The real game and the real phone now play Level 1 over the relay: the map with floors, live camera feeds with tagging, building breach, the quick camera hack and phone-fired C4 all work end to end. Merged together they pass typecheck, **156 tests** in 20 files and the production build. The only merge conflicts were in `agents/LOG.md`, and I resolved those.

The playtest turned up one phone bug, which I fixed on the review branch, and one visible model bug for Grok (the operative's waist, below). In a second pass the owner asked me to fix the other lanes' issues myself too, merge and push; that pass is at the end. **Merged to `main` and pushed with the owner's OK.**

| Task | Agent | Time taken (log) | Result | In lane? |
|---|---|---|---|---|
| 007 Foundations v2 | Codex · Astra | 10 min (20:20–20:30) | Third person, stacked floors, climbing, training house, v3 link with feeds, tagging and breach | Yes |
| 008 The Estate | Codex · Astra | 6 min (20:31–20:37) | 240 × 190 m waterfront estate, three buildings, 18 approaches, nine-sheet atlas | Yes, plus the requested `docs/estate-design.md`, `docs/maps/*` and `scripts/render-map.mjs` |
| 009 Guards, kit, mission | Codex · Astra | 19 min (20:37–20:56) | Guards on stairs and ladders, full kit, charges, prisoner escort, vault, debrief | Yes, plus one allowed optional contract field (`mission.stats`), reported |
| 010 Close-up models | Grok 4.7 | 11 min (20:21–20:32) | Procedural characters, poses, held items, estate props, preview page | Yes |
| 011 Phone v2 | Claude · Opus 5.5 | 43 min (20:21–21:04), then the integration below | Map with floors and tap actions, feeds with tagging, Kit triggers, breach, Shutter, v3 mock | Yes |

## What I changed on the review branch (integration)

All of it is in the Claude lane (`src/phone/**`, `src/shared/**`).

- **Tiles match the game's legend.** The phone read a few characters differently from `src/game/level/legend.ts` (`b` was balcony, not boardwalk; `g h p J G ^ W` were missing). The phone table now follows the game, and the mock estate is redrawn with the game's characters. A new test reads the game's `LEGEND` and fails if the phone ever lacks a character, draws a sight blocker as open ground, or draws low cover as open floor.
- **Contract clean-up.** `HACK_COMPLETED` is gone: nothing sends it. `player.accessPoint` is now optional and ignored by the phone. The `'terminal'` device type stays for now, because the game's Annex training fixture still has terminals. The contract notes what `aborted` means (no trace, no alert, prompt used up). No breaking change for the game; `PROTOCOL_VERSION` stays 3.
- **Phone v2 leftovers removed.** Terminal drawing and icon, and the mock's `HACK_COMPLETED` handler.
- **Words for the game's refusals.** `invalid-prompt`, `hack-failed`, `invalid-hack`, `doorway-blocked`, `unsupported` now read as plain sentences in the toast.
- **Map overview.** Zoomed out to the whole estate, 68 cameras made the map a red carpet. Below 2.6 px per metre the map now hides devices on networks you don't own and draws the rest smaller. Building labels stay on screen.
- **Bug fix: feed after a retry.** After the game's R retry, the phone's feed stayed on "LINKING…" because the game had forgotten the watch. The phone now asks for the feed again whenever a new MAP arrives. Checked: fail, R, Enter, and the feed came back on its own.

## What I checked myself (merged build, real game + phone over the relay, phone at 375 × 812)

- **Pairing.** The game shows "The Estate" with a code; `phone.html?code=…` links. Retrying keeps the pairing.
- **Map.** Whole estate, the jetty and exfil, the three buildings; [overview](012-screens/phone-estate-overview.jpg). The main house ground floor shows rooms, doors and dimmed locked cameras; [level 2](012-screens/phone-main-house-floor-2.jpg) shows the stepped top floor over the ghosted floor below. Going indoors moves the map to that building and floor.
- **Feeds and tagging.** 30 exterior cameras live from the start, three building groups locked with per-floor counts. Feeds are real 3D renders from the game. Tapping a guard box tagged G-01: "G-01 tagged. They stay on the map." ([screen](012-screens/phone-live-feed-tag.jpg))
- **Breach.** Inside the pump house the phone offered "BREACH PUMP HOUSE". Signal Weave ran with the game in uplink at 0.25 time. A clean route gave "PUMP HOUSE NETWORK IS YOURS", trace 24 ([screen](012-screens/phone-breach-done.jpg)). The game agreed: zones `exterior, pumps`, uplink off, time back to 1, the building's cameras now watchable.
- **Quick hack (Shutter).** A run with no taps scored **failed**: the game raised alert 1 "network intrusion", and the phone said "Hack failed: security logged it". A run with one ring scored **partial**: the game disabled the camera for 8 s, and the map showed the countdown.
- **C4 from the phone.** Placed with G in the game. Kit showed "C4 charge · Outdoors · 12 m away" ([screen](012-screens/phone-kit-c4.jpg)). Two taps on Detonate: the game went to alert 2 "explosion", and the charge left the Kit.
- **Getting caught.** A guard found the operative within seconds: alert 2, "Caught by Dispatch detail · 44s", stats and "R to retry" on the laptop, and OPERATION COMPROMISED on the phone.
- **Console.** No errors on the current loads of either page.

**Shortcuts I took, so you know what was *not* covered.** Walking 140 m past patrols through browser-tool latency isn't practical, so I put the operative inside buildings from the console (`window.ghostlink.sim`). I raised the quick-hack prompt through the sim's own `onPrompt` hook rather than aiming with H. The C4 came from `addItem`, and one failure came from `failMission`. Everything after those starts was the real game and phone. Not covered: the routes themselves, climbing, the prisoner escort, the vault, native pointer lock, a clean Shutter run against the real game (the dev page showed one earlier), and **a real phone**.

## Problems and things to watch

1. **The operative has a gap at the waist** (Grok, `render/models/**`). From the default camera behind the operative, you can see the ground between the jacket and the hips ([crop](012-screens/operative-waist-gap.jpg)). Codex flagged it from the 010 rehearsal too. It's on screen the whole game, so fix it before the owner playtest.
2. **Still no real phone.** Every check so far used a desktop browser set to phone size. iOS Safari, touch on the Shutter pad, vibration and screen sleep remain the biggest unknowns.
3. **Camera names are coordinates.** The exterior list reads "Yard 113 / 154", "Yard 127 / 147"…, and three cameras are all called "Main house perimeter". On a phone you choose cameras by name, so they need place names ("Centre jetty", "Drive, north gate"). That's level data, so Codex's lane.
4. **Tag boxes need a steady feed.** The phone hides tag boxes when the last frame is over 2.2 s old, so it never tags a guard who has moved on. With the game tab in the background, frames came in slower than that and the boxes flickered. With the laptop game in front it's fine. Watch for it on real Wi-Fi.
5. **The exterior camera list is long** (30 rows before the first building). Grouping by area would help. Phone lane, next phone pass.
6. **The relay envelope test is now a budget, not a limit.** The relay takes 1 MiB since 011, and Codex's estate test still holds the MAP under 64 KiB. Keep it: it keeps the phone's first load fast.
7. Minor: the phone's OPERATION COMPROMISED banner sits over the map header. The phone doesn't show the game's debrief stats yet (`mission.stats` arrives, and nothing reads it).

## Second pass: fixes across lanes (owner's request)

The owner asked me to fix Codex's and Grok's issues directly rather than send them back, then merge and push. Lane owners: these are the edits I made in your files.

- **Operative waist gap fixed** (`render/models/character.ts`). The hip boxes stopped 7.5 cm above the hip joint and the torso started 3 cm below the spine joint, which sits 25 cm higher: 14.5 cm of nothing on every character except the colonel (his coat covered it). A waist block on the hips now overlaps a deeper abdomen. New test in `models.test.ts`: every character in idle, walk, run, crouch and aim must be solid along hips to spine. It fails on the old model and passes now.
- **Place names for cameras, lamps and doors** (`level/estate.ts`). The yard cameras were "Yard 113 / 154"; now "Seawall, centre gate", "Main drive, foot", "Forecourt, east"… from the sketch in `docs/estate-design.md`. Building cameras read "Main house · front door"; the three "Main house perimeter" cameras are "southwest corner", "northeast corner" and "rear garden". Yard lamps are "Drive lamp 1–8" (from the water up), "Forecourt lamp, west" and so on. The two "Main house terrace" doors say which level. Ids are unchanged, and all 68 camera and 51 light names are unique.
- **A stray P no longer kicks the real phone** (`ui/overlay.ts`). With a phone linked, P only shows "PHONE LINKED · P AGAIN TO MOVE IT HERE"; a second P within 2.5 s opens the laptop's phone on purpose. The kicked phone now offers "Take the link back", so nobody has to retype a code.
- **Why the mission ended reaches the phone** (`sim/simulation.ts` and an optional `mission.reason` in the contract). The phone's end card shows the reason ("Caught by Drive patrol"), time, required objectives done, and the debrief stats, at the bottom of the screen instead of over the map header.
- **Phone camera list by place.** The exterior group splits into Grounds, then "Around the main house / warehouse / pump house", with the building name dropped from each row there.

Checked in the browser on the merged build: camera list, the end card from a real failure, single and double P with the take-back, the training house (`?level=test`), clean consoles. 158 tests, typecheck and build pass.

**Why the owner saw an old game.** The main `GhostLink` folder was checked out on `grok/010-models`, and port 5173 was held by a dev server started at 04:49 from the old `GhostLink-grok-004` worktree. After the merge the main folder is on `main`. Close that old server so `npm run dev` gets port 5173.

**Still open:** a real phone (the biggest unknown); `'terminal'` and `accessPoint` still in the contract for the Annex fixture; tag boxes hide when feed frames come in more than 2.2 s apart.

## Follow-ups (candidates for the next cards)

- **Grok:** nothing urgent. The waist is fixed and tested; check new characters against the waist test.
- **Codex** (small, when the quota allows): remove terminals and `accessPoint` from the Annex training fixture, so the contract can drop them.
- **Claude:** real-phone fixes from the owner's playtest; drop `'terminal'` and `accessPoint` from the contract after Codex's change.
- **Owner:** play the full run from Codex's 009 owner note with a real phone on the same Wi-Fi, and fill in `agents/templates/playtest.md`.
