# 018 · Claude: movement, item menu, awareness and new bodies

> **Paste this** into a new Claude Code session in the GhostLink folder:
> ```text
> Read AGENTS.md, agents/SHARED-FOLDER.md, then do agents/tasks/018-claude-movement-hud-bodies.md from start to finish. Work directly on main in this folder: no new branch, no worktree. Gemini and Codex are working in this folder at the same time, so stay in your lane. You have my OK to download the free CC0 character and animation packs from Quaternius that the card names. Log start and finish with npm run log.
> ```

**Works on:** `main`, in place · **Runs alongside:** 016 (Gemini), 017 (Codex) · **Your port:** 5183

**Lane**
- `src/game/sim/**` except `weather.ts` and `estateMission.test.ts`; `src/game/stealth/**`
- `src/game/ui/**`, `src/game/main.ts`, `src/game/input.ts`, `src/game/style.css`, `index.html`
- `src/game/level/types.ts`, `legend.ts`, `testMap.ts`; `src/game/net/**`
- `src/game/render/cameraRig.ts`, `characters.ts`, and in `render/models/`: `character.ts`, `index.ts`, `cache.ts`, `items.ts`, `models.test.ts`, preview files
- `src/assets/models/**`, `src/phone/**`, `src/shared/**`, `server/**`, `agents/**`, `docs/**`

**Files others borrow from you:** `sim/simulation.ts` above all. Commit it after every working step.

## Goal

Make moving through the estate feel good, make being noticed readable, and get rid of the blocky bodies. Work in this order: A and B are what the owner feels most.

## Stage A · Screen

**Awareness arc.** Like Far Cry and the newer Metal Gear games: a curved mark around the centre of the screen, pointing at whoever is noticing you.
- Add `Simulation.watchers(): Watcher[]` (type already in `sim/types.ts`) covering guards and cameras. Camera suspicion is private in `stealth/cameras.ts` today. **Commit this first:** Codex adds drones to it.
- It fills as they get surer: pale, then amber, then red when spotted. Cameras and drones get a different end shape, so it never relies on colour alone.
- It turns with the camera, shows several at once without clutter, and fades quickly when they lose you.

**Item menu.** The owner wants the Metal Gear feel. Today it is three loose icons over one label, and any scroll switches items by accident.
- **Hold Q to open, scroll to move, release to equip.** Scrolling with the menu closed does nothing. A quick tap on Q swaps back to the previous item. Keys 1–9 still work.
- It opens from the bottom left corner as an L of tiles: weapons go **up**, gear goes **right**. Scrolling runs along the L as one continuous line.
- Each item is its own small tile: thin light-blue line, dark see-through fill, icon, count, and its name inside the tile. The selected one is brighter and slightly larger. **Smaller overall than today. Nothing may overlap**, at 1280×720 with every item in the game carried.
- Closed, it shows one small tile with the current item, then fades. Keep it clear of the health bar.

**Markers.** Remove the glowing blue plates at stairs, ladders, climb spots and drains, and the cyan strip on windows. They are drawn in the links loop of `render/levelMesh.ts`, which is Gemini's: borrow it, early. Replace them with nothing but a small prompt when you are close, where a key is still needed.

## Stage B · Movement

- **Stairs: just walk.** The body rises along the run and changes floor partway. Works in both directions, at any stance, while sprinting, aiming and leading the prisoner. The camera must not catch on the floor above: `o` tiles are open.
- **Ladders: walk into them** and climb with W and S. Space or stepping back lets go. Use the link's `face`.
- **Space is the parkour key.** Vault low cover (crates, desks, hedges) and windows, pull up at `ledge` links, jump at `leap` links, drop from terrace edges. Sprinting into it is faster and louder; crouching is slower and nearly silent. It should pick the obvious thing you are facing and never do something surprising. While leading the prisoner, Space keeps its present use.
- No free jump that does nothing. If Space has nothing to do, a small hop is fine if it looks good.
- **Keep every link working through `interact` in the sim**, so the tests Gemini is editing keep passing. Just stop asking the player for it where walking is enough.
- Guards don't use parkour routes. If you reach a place they can't, they must cover the exits and search, not freeze.
- Build and tune this in `level/testMap.ts` (`?level=test`), since the estate is being rebuilt.

## Stage C · Light and noise rules

- **Flashlight:** Gemini is making it much brighter. Guards who can see the beam or its bright spot should notice from about 16 m and go to look. Pointing it at someone is worst.
- **Lightning** (`sim/weather.ts`) raises `lightAt` outdoors for the moment of the flash, so being in the open is a risk. Not indoors.
- **Thunder** covers noise: for about 2 s after it reaches you, your sounds carry half as far. Share the timing with the audio.

## Stage D · Bodies and animation

- Replace the rigid block bodies with smooth, skinned ones that play real animation clips. **Free CC0 packs from Quaternius only:** Universal Base Characters, Universal Animation Library and Universal Animation Library 2, standard (free) versions, from quaternius.com or quaternius.itch.io. If a download needs a checkout, ask the owner to fetch it. Into `src/assets/models/`, GLB, trimmed to what we use, at most 15 MB, with a `CREDITS.md`.
- First, list the clips the free packs really contain. It isn't confirmed that they include crouch, ladder, takedown or prone. Where a clip is missing, blend or pose by code. Don't buy anything.
- **Guards first**, then the prisoner, then the operative. Keep outlines readable: peaked caps, square shoulders, the heavy and the colonel recognisable by shape. Clothes in the angular style of images 06 and 07 in `art direction/revision-02/`.
- **The operative** needs his pakol and long split coat (image 03). If they can't be made to look right on the new skeleton in code, keep the present model, animate it better, and say so. That is the point where we'd start using Blender, and it is the owner's decision.
- Animate `GuardState.gesture` (talk, smoke, shelter and so on) for Codex's patrols, and all the new moves from Stage B.
- Keep the exports of `models/index.ts` working, headless tests without loading files, and the present bodies as the fallback while files load.

## Stage E · Phone

- Draw drones on the map: moving, with their view cone, and a tap to switch one off. Show both goggles properly in the kit.
- Check the map still reads well when Gemini's bigger buildings land.

## Rules that must hold

- The simulation stays headless and repeatable. Numbers in config files.
- 60 fps on a MacBook Air M3 at medium quality, with all guards using the new bodies.
- Anything new on screen fades when it isn't needed.

## Done when

- You have played the real game: walked every staircase, climbed the main house from outside, vaulted at a sprint, been noticed by a guard and by a camera with the arc pointing the right way, and used the item menu with everything carried.
- Tests cover stairs both ways, ladders, vaults, ledges, leaps, `watchers()`, the flashlight range, lightning and thunder. `npm test`, `npm run typecheck` and `npm run build` pass.
- Report in `agents/reports/018-claude-movement-hud-bodies.md`, with screenshots and what you couldn't check.

**Then, when 016 and 017 are also done:** review all three, play the full mission from title to extraction, update the board and tell the owner. That can be a new session.
