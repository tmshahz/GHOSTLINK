# Log

Append-only. Add lines with `npm run log -- <agent> <task> "<message>"`. Newest at the bottom.

| When | Agent | Task | Event |
|---|---|---|---|
| 2026-12-20 03:55 | claude | 001 | started: Step 0 foundation |
| 2026-12-20 04:18 | claude | 001 | done: merged to main (420b2f8). Report: reports/001-claude-step0-foundation.md |
| 2026-12-20 04:20 | claude | 002 | started: owner asked for a bigger map, fix walls dropping while running, darker lighting, weapons/items |
| 2026-12-20 04:30 | claude | 003 | card ready for Codex (GPT-6.3-Astra, high) |
| 2026-12-20 04:30 | claude | 004 | card ready for Grok (phone UI) |
| 2026-12-20 04:30 | claude | 005 | card ready for Grok (Signal Weave) |
| 2026-12-20 04:33 | claude | 002 | done: bigger annex, room cutaway, darker lighting, flashlight, doors, kit, agent workspace |
| 2026-12-20 04:35 | codex | 003 | started on codex/003-guard-brain-and-items |
| 2026-12-20 04:41 | grok | 004 | started on grok/004-phone-ui |
| 2026-12-20 04:41 | grok | 005 | started on grok/005-signal-weave |
| 2026-12-20 04:46 | codex | 003 | done on codex/003-guard-brain-and-items — Parts A, B and C committed, 48 tests passed, typecheck and build green, report ready for review |
| 2026-12-20 04:52 | grok | 004 | done: phone companion UI on grok/004-phone-ui. Report: reports/004-grok-phone-ui.md |
| 2026-12-20 05:06 | grok | 005 | done on grok/005-signal-weave — Signal Weave minigame, 25 tests, typecheck green, clean office breach disabled stairwell camera |
| 2026-12-20 05:10 | claude | 006 | review done: 003, 004, 005 merged together on review/merge-003-004-005, 59 tests green, awaiting owner OK to merge to main |
| 2026-12-20 05:11 | claude | 006 | merged 003, 004, 005 and the review into main |
| 2026-12-20 20:19 | claude | 007 | card ready for Codex: foundations v2 (third person, floors, tagging, feeds, breach) |
| 2026-12-20 20:19 | claude | 008 | card ready for Codex: the Estate map (~240x190 m) |
| 2026-12-20 20:19 | claude | 009 | card ready for Codex: guards across floors, full kit, mission |
| 2026-12-20 20:19 | claude | 010 | card ready for Grok: close-up characters and props |
| 2026-12-20 20:19 | claude | 011 | card ready: phone v2 (Claude) |
| 2026-12-20 20:20 | codex | 007 | started on codex/007-009-estate |
| 2026-12-20 20:21 | grok | 010 | started on grok/010-models |
| 2026-12-20 20:21 | claude | 011 | started on claude/011-phone-v2 (worktree ../GhostLink-claude-011) |
| 2026-12-20 20:30 | codex | 007 | done — training house, v3 relay and feeds, 68 tests, typecheck and build passed |
| 2026-12-20 20:31 | codex | 008 | started on codex/007-009-estate — design before greybox |
| 2026-12-20 20:32 | grok | 010 | done on grok/010-models — close-up characters, poses, props, preview page. 65 tests, typecheck green. Report: reports/010-grok-models.md |
| 2026-12-20 20:37 | codex | 008 | done — Estate default, 18 approaches, nine maps, 76 tests, typecheck and build passed |
| 2026-12-20 20:37 | codex | 009 | started on codex/007-009-estate — guards, kit, mission |
| 2026-12-20 20:56 | codex | 009 | done — guards, full kit, escort and extraction, 105 tests, typecheck, map export, build and local companion rehearsal passed |
| 2026-12-20 21:04 | claude | 011 | done on claude/011-phone-v2: v3 mock estate, map with floors and tap actions, camera feeds with tagging, kit triggers, breach, Shutter quick hack, relay cap 1 MiB. 100 tests, typecheck and build green. Report: reports/011-claude-phone-v2.md |
| 2026-12-20 21:19 | claude | 012 | review of 007-011 on review/merge-007-011: phone synced to the game legend, v2 leftovers dropped, feed-after-retry fixed; real game + phone playtest (map, feeds, tag, breach, Shutter, C4); 156 tests, typecheck and build passed; waiting for owner OK to merge |
| 2026-12-20 22:21 | claude | 012 | second pass (owner asked): fixed operative waist gap + test, place names for cameras/lamps/doors, P no longer kicks a linked phone, phone end card with reason and stats, camera list by place; 158 tests, typecheck, build passed; merging to main |
| 2026-12-24 01:09 | gemini | 013 | started on gemini/013-visual-overhaul |
| 2026-12-24 02:01 | gemini | 013 | done, ready for review |
| 2026-12-24 02:51 | claude | 013 | reviewed and merged gemini/013-visual-overhaul into main |
| 2026-12-24 04:45 | claude | 014 | cards 014 (Codex, game) and 015 (Claude, phone) ready; contract fields added |
| 2026-12-24 04:47 | codex | 014 | started directly on main, game lane and port 5181 |
| 2026-12-24 04:47 | claude | 015 | started directly on main, phone lane and port 5182 |
| 2026-12-24 05:23 | claude | 015 | done: phone v3 on main (map that stays put, feeds over the map, remote camera hack, new breach, status strip, new look); 209 tests, typecheck, build passed; paired with the real game; needs a try on a real phone |
| 2026-12-24 05:43 | claude | 014 | done: finished Codex's task after it ran out of usage (readable rooms, brighter feeds, floor flicker fixed); full mission played in Chrome three times incl. rescue with the phone; 210 tests pass. Do not resume 014. |
| 2026-12-25 16:39 | claude | 016 | cards 016 (Gemini), 017 (Codex) and 018 (Claude) ready to run together; shared formats added (o tile, ledge/leap links, goggles, drone type, patrols.ts, weather.ts) |
