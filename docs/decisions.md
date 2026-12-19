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
| 7 | Occlusion: walls between camera and player drop to 0.4 m and roofs fade when the player is inside (or behind) a building. | Lets the camera move between the outdoor yard and the indoor rooms without hiding the player. |
| 8 | Gameplay light is authored: ambient (outdoor 0.18 / indoor 0.06) plus radial fixtures, occluded by walls. (§33 Q9) | Predictable and fair; close enough to the rendered lights. |
| 9 | Uplink (phone engaged for a hack/device command): operative can't move, world runs at 25%. (§33 Q4, Q5) | Brief §8.3. Tunable in `UPLINK_TIME_SCALE`. |
| 10 | If the phone disconnects during an uplink, the uplink ends and that hack is lost. (§33 Q12) | Never leave the player frozen. |
| 11 | Snapshots 5×/s; tracked enemies ride inside `SESSION_STATE.enemies` rather than separate observed/lost events. | Simpler contract; still compact. |
| 12 | The utilities net (yard, dock, bay lights) is owned from the start; the security net (exit camera, desk/exit lights) needs a breach at the terminal. | Teaches the loop in one room: free light control, then earn the camera. |
| 13 | Hack results: clean disables the camera for 25 s, noisy 15 s, partial 8 s; failed breaches raise alert 1. Trace decays 0.4/s; 100 trace raises alert 2. | First pass; tune in playtests. |
| 14 | First slice has no firearms: sneaking, distraction and (later) one rear takedown. (§33 Q7) | Brief §19. |
| 15 | Phone map is north-up (the desktop camera looks north-west). | Standard for tactical maps. Revisit if it confuses players. |
