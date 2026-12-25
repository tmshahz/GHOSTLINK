# Decisions

Short record of choices made while building, with the reason. Newest last. Brief §33 lists the open questions these answer.

| # | Decision | Why |
|---|---|---|
| 1 | One Vite app with two pages (`/`, `/phone.html`), no monorepo yet. | Fastest path to the first playable milestone. Shared code lives in `src/shared`. (Brief §24 allows this.) |
| 2 | Plain Three.js for the game; React only on the phone. | The sim must stay headless and testable; a React render loop adds nothing to the game yet. |
| 3 | No Rapier, no Recast. Grid collision (circle vs tiles) and grid line of sight. Guards get grid A* (Codex task). | Indoor graybox levels on a 1 m grid don't need a physics engine. Fewer dependencies. |
| 4 | Dev relay runs inside the Vite server (`/relay` WebSocket). Phone and laptop must share Wi-Fi. Production will swap `relayClient.ts` for a hosted realtime service (Supabase Realtime). | No accounts or setup to start playing. The client class is the only thing that changes. |
| 5 | Movement: WASD relative to the camera. (§33 Q3) | Most direct feel for a stealth game; matches the fixed iso camera. |
| 6 | Camera: orthographic, fixed 45° yaw, follows the player, mouse-wheel zoom 5–11. No rotation yet. (§33 Q1, Q2) | Readable and simple. Revisit after the 3-room build. |
| 7 | ~~Occlusion: walls between camera and player drop to 0.4 m~~ → superseded by #16. | |
| 8 | Gameplay light is authored: ambient (outdoor 0.18 / indoor 0.06) plus radial fixtures, occluded by walls. (§33 Q9) | Predictable and fair; close enough to the rendered lights. |
| 9 | Uplink (phone engaged for a hack/device command): operative can't move, world runs at 25%. (§33 Q4, Q5) | Brief §8.3. Tunable in `UPLINK_TIME_SCALE`. |
| 10 | If the phone disconnects during an uplink, the uplink ends and that hack is lost. (§33 Q12) | Never leave the player frozen. |
| 11 | Snapshots 5×/s; tracked enemies ride inside `SESSION_STATE.enemies` rather than separate observed/lost events. | Simpler contract; still compact. |
| 12 | The utilities net (yard, dock, bay lights) is owned from the start; the security net (exit camera, desk/exit lights) needs a breach at the terminal. | Teaches the loop in one room: free light control, then earn the camera. |
| 13 | Hack results: clean disables the camera for 25 s, noisy 15 s, partial 8 s; failed breaches raise alert 1. Trace decays 0.4/s; 100 trace raises alert 2. | First pass; tune in playtests. |
| 14 | First slice has no firearms: sneaking, distraction and (later) one rear takedown. (§33 Q7) | Brief §19. |
| 15 | Phone map is north-up (the desktop camera looks north-west). | Standard for tactical maps. Revisit if it confuses players. |
| 16 | Wall cutaway is per room: only the current room's south and east walls drop (to 0.35 m), and the roof fades while you're in the building. Outdoors nothing drops; a cyan see-through silhouette shows the operative when hidden. | Owner saw walls popping up and down while running. Static per-room sets mean walls only move when you change room. |
| 17 | Darker baseline: gameplay ambient outdoor 0.10 / indoor 0.03; render hemisphere 1.15, ambient 0.35, moon 0.9, exposure 1.55. Personal flashlight (F) helps you see but makes you visible. | Owner: "you really need the light." Light becomes a resource and a risk. |
| 18 | Kit: pickups by walking over them; 1–3 / Q to equip, phone `EQUIP_ITEM`, click to use at the mouse point. Tranq darts merge into the pistol's count. Using items is Codex's `ItemSystem`. | Sim owns ownership/counts; behaviour lives with the AI it affects. |
| 19 | Doors (`D` tiles) are walls while locked and open when unlocked; locking is refused if someone stands in the doorway. | Simple, readable, no physics. |
| 20 | Agent coordination lives in `agents/` (board, cards, reports, append-only log via `npm run log`). | One place everyone can see who did what and when. |
| 21 | Level 1 is "The Estate" (docs/vision-v2.md): docks start/extraction, 3 buildings, ~240 × 190 m, main building 3 floors with setbacks. | Owner: room to roam, approach every building from several angles. Replaces the Annex. |
| 22 | Over-the-shoulder third-person camera replaces the isometric view; walls full height, no cutaway (supersedes #6, #16). | Owner's direction. |
| 23 | Floors as stacked grids with authored stairs/ladders/climb spots/crawl tiles ("2.5D"), no physics engine (extends #3). | Keeps the deterministic, tested sim and the guard brain. |
| 24 | No terminals: the exterior network is owned from the start; a building's network needs a breach from inside it. Viewing cameras is remote; switching one off needs a close quick hack. Guards appear on the phone only when tagged or seen on a watched feed. | Information is earned (brief §4.3) and hacking puts you at risk inside. |
| 25 | Lethal options allowed (pistol, knife, C4) alongside non-lethal (supersedes #14). Non-lethal runs become a challenge later. | Owner's direction. |
| 26 | Camera feeds are small JPEG frames rendered by the laptop and sent at 4 Hz over the relay. | No second 3D renderer on the phone; fine on local Wi-Fi. |
| 27 | Ownership from 2026-12-20: Codex = game (`src/game/**`), Grok = models (`src/game/render/models/**`), Claude = phone, contract, relay, orchestration and merges. | Owner wants the strongest available model on the game and Claude on the phone. |
| 28 | Five hits to die; guards shoot after a visible warning; being touched costs health and never ends the mission. Medkits heal fully. | Owner could not finish the mission. |
| 29 | Headshots drop any guard. Body: 2 darts or 2 rounds (heavies 3). Sleep lasts 45 s. Smoke grenades hold guards helpless. Start with tranq, pistol, binoculars and 3 smokes. | Owner's direction. |
| 30 | Any camera in a controlled network can be switched off remotely for 6 s, one at a time (changes "viewing is not controlling" in #24). The close-up quick hack stays as the stronger option. | Having to stand within 3 m made no sense in play. |
| 31 | An alert ring (alert, evasion, caution, clear) calms down again, separate from `alertLevel`. The HUD fades when not needed. | Metal Gear-style feedback without a permanent HUD. |
| 32 | Score: 100 per knockout, 50 per kill, once per guard. | Rewards non-lethal play. |
| 33 | The prisoner is in a locked cage: colonel's key, or the phone after a breach. No guards or cameras in the dungeon. | Owner's direction. |
| 34 | Signal Weave is replaced by a much simpler breach game. Shutter stays. | Owner: too complicated and messy. |
| 35 | Art direction: `art direction/revision-02`. Operative in pakol and long black coat, 1.68 m, no backpack or lights on his body. | Owner's art. |
| 36 | Comms tab is reserved for story calls that will pause the game. Not built yet. | Owner's plan for cutscenes. |
| 37 | New round (2026-12-25): Gemini = layouts, light, storm, surfaces; Codex = drones, goggles, patrols; Claude = movement, item menu, awareness, bodies. Voices, guard chatter and difficulty wait. | Owner's split. |
| 38 | Free CC0 textures and CC0 characters with animations are allowed (relaxes the "procedural only" rule). Blender only if the operative's coat and pakol can't be done without it. | Owner wants smoother characters and better surfaces. |
| 39 | Stairs are walked, ladders are climbed by walking into them, Space is parkour. Ledges and jumps across gaps are authored links (`ledge`, `leap`); vaulting works on any low cover. No free jump. | Owner wants parkour; the grid world has no height physics. |
| 40 | Lightning exposes the operative outdoors and thunder covers noise. Its timing is one function, `sim/weather.ts`. | Owner: people should be careful when it flashes. |
| 41 | Goggles take the item slot: wearing them means no weapon in hand, so they need no battery. Infrared doesn't tag. | Keeps them useful without replacing binoculars and feeds. |
| 42 | Drones fly on the exterior network, so the phone shows them live and can switch them off. No weapons. | Gives the phone more to do outdoors. |
