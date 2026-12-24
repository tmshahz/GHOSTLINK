# 014 · Codex: make it a proper game

> **DONE on 2026-12-24. Do not start or resume this task.** Codex built stages A to E and ran out of usage while testing. Claude Code finished, tested and committed the rest on `main`. If you are Codex and your session has resumed: stop here, change nothing, and tell the owner it is finished. Details: [report](../reports/014-codex-real-game.md). New work needs a new card.

> *(Old prompt, already used.)* **Paste this** into Codex with model **GPT-6.3-Astra** (high), working in the local GhostLink folder, not a worktree:
> ```text
> Read AGENTS.md, then do agents/tasks/014-codex-real-game.md from start to finish. Work directly on main in this folder: no new branch, no worktree, no new folders. Another agent is working in src/phone at the same time, so follow the card's shared-folder rules exactly. Log start and finish with npm run log, and write your report to agents/reports/014-codex-real-game.md.
> ```

**Works on:** `main`, in place · **Runs alongside:** 015 (Claude, phone) · **Your port:** 5181

**Lane:** `src/game/**` (including `render/models/**` for this task), `index.html`, `scripts/render-map.mjs`, `docs/maps/**`, your own report and screenshots. **Not** `src/phone/**`, `src/shared/**` or `server/**`.

## Goal

The game now looks great but isn't yet a game you can finish. The owner has never completed a mission: one touch from a guard ends it, there are no menus, and every building is the same four rooms. Turn it into a complete, fair, stylish stealth game from title screen to extraction.

**The test that matters most:** a new player who makes a few mistakes can still finish the mission.

## Working in the shared folder

The owner wants **no new folders and no new branches**. You and the other agent work at the same time in the same checkout, `/Users/taimurshahzada/Cursor/GhostLink`, directly on `main`. This replaces the branch rule in `agents/README.md`.

- Do not run `git worktree add`, `git checkout`, `git switch`, `git stash`, `git reset`, `git restore`, `git clean`, `git pull`, `git rebase` or `git commit --amend`. Any of these can destroy the other agent's unsaved work. If your tool put you in a separate worktree, stop and tell the owner.
- Edit only the files in your lane. Changes you see elsewhere belong to the other agent or the owner: leave them.
- Commit small and often, by path. Never use `git add -A`, `git add .` or `git commit -a`. Use `git add <your files>` and then `git commit -m "<message>" -- <your files>`. If git says the index is locked, wait a few seconds and retry.
- If a test or type error comes from a file outside your lane, it is probably the other agent mid-edit. Wait and run it again. If it stays broken, put it in your report. Don't fix it.
- Do not push. Claude Code reviews first, then pushes.
- The owner may have the game running on port 5173. Never stop a server you didn't start. Use `npx vite --port 5181 --strictPort` for yours.
- Every saved file hot-reloads any open copy of the game, so save complete edits, not half-finished ones.

## Look and feel

Reference images are in `art direction/` (note the space). **`revision-02/` wins** wherever it has a newer version. Images 04 and 08 in the main folder still apply. Open the images; don't rely on the prompt text alone.

The interface should feel like an old-school spy codec made today: terminal-like, sparse, sharp, a little dangerous. Thin lines, square corners, condensed capitals for titles, monospace for data, and very light scanlines or flicker on transitions only. No rounded cards, gradients or glass blur. Approximate palette from the reference board:

| Ink | Graphite | Limestone | Seawater | Amber | Signal cyan | Danger |
|---|---|---|---|---|---|---|
| `#0B0D11` | `#35373B` | `#C9B79C` | `#14293E` | `#C0853F` | `#22D0DA` | `#E5383B` |

Limestone for titles and text, cyan for Ghostlink and things you control, amber for caution, red for danger only. Never rely on colour alone: pair it with a shape, icon or word.

## Read first

- This card, then `docs/vision-v2.md` and rows 28 onward of `docs/decisions.md`. Where they disagree, this card wins.
- `src/shared/events.ts`: the fields marked **014** are already added for you. You fill them in on the game side.
- `agents/reports/013-gemini-visual-overhaul.md`: how the new lighting, surfaces and quality tiers work.

Work through the stages in order. **Commit at the end of each stage with the game playable and the tests passing.** If you run short of budget, finish the current stage properly and report what's left. Stages A and B matter most.

---

## Stage A · Rules: fair fights

**Health**
- The operative survives **4 hits and dies on the 5th**: `maxHealth` 5, one point per hit. No automatic healing.
- A guard who reaches you strikes for 1 point and shoves you back, then needs about 1.5 s before striking again. **Being touched must never end the mission.** Remove the instant "Caught by".
- Your own C4 blast costs 3 points instead of instantly failing the mission.
- Health reaches 0: mission failed, with a clear reason.

**Guards shoot**
- An alerted guard with a clear line of sight within about 18 m stops, calls out, aims for about 0.8 s, then fires. The player must be able to see and hear the warning and break line of sight.
- Leave about 1.2 s between shots per guard, and let at most two guards fire at once. The others move or hold.
- Hit chance falls with distance, with the player sprinting, crouching behind low cover, and especially with darkness: use `lightAt`, the same value perception uses. Use a seeded RNG.
- After any hit, give the player about 0.6 s of invulnerability.

**Your weapons**
- Start with the **tranquilizer pistol (12 darts), pistol (12 rounds), binoculars and 3 smoke grenades**.
- **Headshots drop any guard instantly**, heavies included: tranq = asleep, pistol = dead. Use a real head zone that follows the guard's height and pose, forgiving enough to hit with a mouse. Give it its own sound and hit marker.
- **Tranq to the body: 2 darts.** The first makes the guard stagger and look for you. Forget the first dart after about 20 s.
- **Pistol to the body: 2 rounds.** Heavies take 1 more of either to the body.
- A tranquilized or knocked-out guard sleeps for **45 s**. Show "Zzz" or similar above them, and make them stir for the last 5 s as a warning.

**Smoke grenades** (`'smoke'`)
- Thrown like the noise-maker. The cloud has a radius of about 3.5 m and lasts about 7 s.
- It blocks sight both ways. Any guard inside it, or who runs into it, is helpless and coughing until it clears, then searches. They can be taken down or shot while helpless.
- Make it a soft, lit volume that looks good in lamp and torch light.

**Medkits** (`'medkit'`)
- Heal to full on pickup. Stay in place if you're already at full health. Never enter the inventory.
- Place 6: near the docks, one in or beside each building, one in the grounds, one on the way to the vault.

**Alert and calm**
- `alertLevel` only ever goes up today. Leave it for story and stats, and drive the new `threat` and `lastKnown` fields from what guards are doing right now.
- `alert`: someone can see and is hunting you, `remaining` 1. `evasion`: sight lost, drains to 0 over the hunt. `caution`: someone is suspicious, investigating or searching, drains until they give up. `clear`: nobody is looking. Take the worst state across all guards. The ring must reach empty when the guards really give up, not on an unrelated timer.
- `lastKnown` is where guards last saw you. Set it when sight is lost, clear it when they stop looking. Also show it in the world as a faint outline of the operative at that spot.
- Guards who lose you search around `lastKnown`, then return to their routes. Hiding must work.
- Guards notice a light going out nearby, comment on it and go to check. Those with a flashlight switch it on in the dark.

**Remote camera hack** (camera action `'disable'`)
- Works from any distance on any online camera in a network the player controls. Outside cameras are controlled from the start; inside ones after that building's breach.
- Off for `REMOTE_HACK_SECONDS` (6), one at a time, then `REMOTE_HACK_COOLDOWN` (4) after it comes back. Send `remoteHackReadyIn`. List `'disable'` in the camera's `actions` only while it can be used. Refuse otherwise with reason `'cooldown'`.
- No minigame, no uplink slowdown, no trace. Keep the close-up quick hack (H) as it is: it's the stronger option, and the owner likes it.
- A camera that is off sees nothing and visibly droops, with its light out.

**Score**
- 100 for a guard put to sleep or knocked out, 50 for a kill (`POINTS`). Each guard scores once per mission: putting the same one to sleep again gives nothing, and killing a guard who already scored adds nothing. Send it as `mission.score`.

## Stage B · Screens and HUD

**Start screen**
- The live dock at night, slow camera drift, rain, and the GHOSTLINK title in tall condensed limestone capitals, as on the revision 2 cover. You may put a compressed copy of the cover art in `src/game/ui/`, under 400 KB.
- **Start mission · Link phone · Options · Controls.** Link phone shows the existing QR code, address and session code, and clearly shows when a phone is connected. The game must be startable without a phone.
- Works with mouse and with arrow keys + Enter. Sound starts on the first click or key.

**Pause menu**
- Esc pauses. So does losing mouse lock, except when the player opened the desktop phone or a hack did.
- **Resume · Objectives · Options · Controls · Restart mission · Quit to title.** Confirm before restart and quit.
- The simulation fully stops and sound ducks. Send `mission.paused`, keep sending snapshots, and refuse phone requests with reason `'paused'`. Restart and quit must keep the phone paired; don't make the player scan again.
- Build it as a general "hold the game" state. Later, phone calls will pause the game the same way. **Don't build calls now.**

**Options** (from both menus, saved in `localStorage`)
- Graphics quality: low, medium, high. `?quality=` still wins if present. If a change needs a reload, say so and do it cleanly.
- Brightness, master volume, mouse sensitivity, invert look, and **Reduce flashing** (calms the alert flash, muzzle flashes and lightning).

**HUD: everything fades when it isn't needed**
- **Alert ring**, top right. Alert: red, flashing, full. Evasion: red, emptying **counterclockwise**. Caution: amber, emptying counterclockwise. Clear: turns green, holds a moment, fades out. Put a distinct icon or word in the centre of each. Move the phone status out of its way.
- **Health**, bottom left above the weapon: 5 segments. Appears when you're hit or healed, stays while you're at 2 or less, otherwise fades after about 3 s.
- **Weapon wheel**, bottom left. Scrolling spins through the kit with the current icon large and its neighbours small, plus ammo. Fades after about 2 s. Drawn icons for every item, matching the rest of the interface. Q and 1–9 still work.
- **Objective and score**, top centre. Appear whenever the weapon or health UI does, when the objective changes and when points are earned (+100, +50). Write objectives as a mission: "Find the incriminating evidence", then "Return to the dock".
- Hit feedback: a red edge pointing toward the shooter, brief camera kick, muzzle flashes that light the room, sparks on walls.
- The end screen shows result, reason, time, score, knockouts, kills and sightings, with restart and quit.

## Stage C · The estate

Replace the `building()` generator. **Each building gets its own hand-authored plan** in its own file under `src/game/level/`, readable as plain data so a visual editor can load it later. Keep the building ids (`house`, `warehouse`, `pumps`) and stable ids for devices.

- **Main house:** a modern pale limestone villa. Entrance hall with a wide staircase, a gallery looking down into it, big windows, terraces, library, dining room, study, and the vault on the top floor. Warm, rich, exposed.
- **Warehouse:** one tall open floor with container and shelving aisles, a loading bay, and offices along an upper walkway. Cold, industrial. Long sightlines, plenty of cover.
- **Pump house:** tight corridors around large machinery, pipes, valves and grates. Loud, cramped, wet.
- Rooms should vary in size and shape, each with a purpose, something to hide behind, and more than one way out. Every building keeps at least three kinds of entry. Give each its own walls, floors and light colour, plus clutter: pipes, cables, papers, signs, furniture.
- Replace the triangular routes with patrols that make sense: a guard checks a desk, looks out of a window, stops for a smoke. Leave gaps to slip through. Fewer, better guards beat many. Make the docks a gentle introduction.

**The prisoner**
- She is in a **locked cage** in the warehouse's upper floor, clearly visible from outside it.
- Two ways to open it: take the key from the colonel once he's down (E beside him), or unlock the cage from the phone after breaching the warehouse (make it a door device). Then escort her as now.
- Update the optional objective as the player learns more: find her, open the cage, bring her to the dock.

**The dungeon** (pump house basement)
- The scariest place in the game. Almost black, a few failing deep red lights, wet concrete, heavy doors, rusted empty cages, chains, dripping water, a low hum. Disturbing because of what's implied: people were held here.
- **No enemies.** No guard spawns, patrols or searches down there, and no cameras. The silence is the point.
- Nothing sexual or gory: no such props, imagery or text. The cages stay empty.
- The C4 objective stays.

Update `estate.test.ts` for the new plans, keeping the checks that everything is reachable, routes are walkable and links work. Run `npm run map` and commit the new maps.

## Stage D · Polish

- **No more pop-in.** `gameView.ts` hides any guard the grid says you have no line of sight to, so they appear out of thin air at corners. Draw guards by distance and let real walls hide them. Props vanish at 48 m, cameras at 48 m and lamps at 55 m: extend all of it so nothing visibly appears or disappears. Lit windows and lamps should be visible right across the estate. Use simpler distant versions, instancing and fog fades to pay for it.
- **Pickups** float at about waist height, turn slowly and glow softly, visible from about 20 m without lighting up the area. Each item type should be recognisable. Medkits must stand out.
- **Doors** currently just vanish. Make them swing or slide, with frames, handles and sound.
- **Windows, drainpipes and drains** look and feel clunky. Rebuild them, and give each move proper stages: approach, grab, move, settle. Vault the sill, climb hand over hand and pull over the ledge, crawl through the drain. The camera should follow smoothly, and feet and hands should meet surfaces.
- **Storm:** occasional distant lightning lights the whole estate for a moment, with thunder after a delay. Generate the sound in code. It's visual only and doesn't affect detection. Respect Reduce flashing.
- **Skyline:** cypresses, rocky slopes, stepped limestone walls and the small lit fort on the hill from images 06 and 07, as cheap distant scenery.
- **Dock:** strong amber reflections in the wet boards, as in image 06.

## Stage E · Characters

Get as close to the revision 2 sheets as code-built models allow, and stop there. The target is the angular, slightly stylised look of images 06 and 07, not the painted portrait.

- **Operative** (image 03): 1.68 m tall and compact. Black pakol with a thick rolled brim, dark hair to the nape, short beard, cigar with a faint ember, high collar, long black single-button coat to mid-calf with a split back, black gloves and boots. **No backpack, straps or glowing parts on the body.** The coat should swing with movement and flare when running, without clipping badly when crouched, prone or climbing.
- With no cyan strip, he must still be readable from behind in the dark: use rim light and a slightly lighter coat edge.
- **Guards** (image 07): peaked caps, dark uniforms, square shoulders, small orange shoulder patch, some with a red chest light, clearly taller than the operative. Heavy and colonel recognisable by outline alone.
- **Prisoner:** plain worn clothes, treated with dignity.
- Keep the exports in `models/index.ts`. The budget may rise to 6,000 triangles for the operative and 4,000 for others, with simpler distant guards.

## Rules that must hold

- The simulation stays headless and deterministic. New rules live in `sim`, `ai`, `stealth` and `items`, with numbers in one config file.
- What looks dark must be harder to be seen in, and what looks lit must be risky.
- 60 fps on a MacBook Air M3 at medium quality. Cut effects before cutting rules.
- Everything is generated in code. No model files, no downloads, no new dependencies.
- The phone's camera feed (`GameView.frame()`) must keep working and stay readable.
- If you need a contract change, put it in your report. Don't edit `src/shared`.

## Tests

Cover at least: 5 hits to die, touch never fails the mission, invulnerability, darkness lowering hit chance, headshots and body shots for both guns and for heavies, 45 s sleep, smoke, medkits, every `threat` phase and its return to clear, `lastKnown`, the remote hack's 6 s and cooldown, scoring once per guard, pause freezing the simulation, the cage with key and with phone, and no guard ever entering the dungeon.

## Done when

- You have played it in a real browser from the title screen to extraction **twice**: once sneaking, and once after being spotted and shot at least twice. Say honestly how it went. If you could only reach the end by using the console, it isn't done.
- The prisoner has been freed and brought to the dock.
- `npm test`, `npm run typecheck` and `npm run build` pass.

## Report

`agents/reports/014-codex-real-game.md` from the template: what changed by stage, every tuning number and why, screenshots in `agents/reports/014-screens/` (title, pause, options, HUD in each alert state, each building, the dungeon, the cage, the operative beside image 03), fps, what you couldn't verify, and what you'd do next.
