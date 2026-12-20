# 011 · Claude Code: Ghostlink phone v2

**Branch:** `claude/011-phone-v2` · **Lane:** `src/phone/**` (including `hacking/`), `phone.html`, `src/shared/**`, `server/**` · **Runs alongside:** Codex 007–009, Grok 010.

## Goal
Rebuild the phone around vision §5–6: fewer screens that each do more, built on contract v3, working first against a v3 mock and then against Codex's game.

## Build
1. **v3 mock:** rewrite the mock (`?mock=1`) for a v3 session: buildings with floors, exterior + building networks, tagged guards, camera feeds (generated frames), placed charges, breach availability, a camera `HACK_PROMPT`.
2. **Map (main screen):** the whole estate, pan and zoom, a follow-the-operative mode, a floor switcher per building. Tap anything for a popup of its actions (kill light, unlock door, view feed, detonate/activate/trigger a charge). Tagged guards with status; camera cones. GhostNet folds into this.
3. **Cameras:** feeds by building and floor; outside cameras from the start, inside after a breach. A feed viewer (`WATCH_CAMERA` / `CAMERA_FRAME`) with tap-to-tag on targets.
4. **Kit:** carried items, placed charges with their trigger buttons, equip.
5. **Breach:** when `player.breachable` is set, a Breach button starts the long Signal Weave → `HACK_FINISHED` `breach`.
6. **Quick hack:** on `HACK_PROMPT`, open a new short (5–8 s) camera minigame → `HACK_FINISHED` `camera`.
7. Comms and Intel stay simple for now (vision: later).
8. Remove v2-only paths once Codex's v3 game is merged; then drop the v2 fields from the contract.

## Done when
Mock and real game both work at 375 × 812 and on a real phone; typecheck, tests and build pass.
