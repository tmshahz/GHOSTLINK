# Board

| # | Task | Agent · model | Status | Branch | Lane (files) | Created | Done |
|---|---|---|---|---|---|---|---|
| 001 | [Step 0 foundation](tasks/001-claude-step0-foundation.md) | Claude Code · Opus 5.5 | merged | main | everything (initial) | 2026-12-20 | 2026-12-20 · [report](reports/001-claude-step0-foundation.md) |
| 002 | [Bigger map, room walls, darker lighting, kit](tasks/002-claude-bigger-map.md) | Claude Code · Opus 5.5 | merged | main | level, render, sim core, contract | 2026-12-20 | 2026-12-20 · [report](reports/002-claude-bigger-map.md) |
| 003 | [Guard brain, perception, cameras, tracking, tranq/noise/EMP](tasks/003-codex-guard-brain-and-items.md) | Codex · GPT-6.3-Astra (high) | merged | `codex/003-guard-brain-and-items` | `src/game/ai/**`, `src/game/stealth/**`, `src/game/items/**`, `src/game/render/itemEffects.ts` | 2026-12-20 | 2026-12-20 · [report](reports/003-codex-guard-brain-and-items.md) |
| 004 | [Phone companion UI](tasks/004-grok-phone-ui.md) | Cursor · Grok 4.7 | merged | `grok/004-phone-ui` | `src/phone/**` except `src/phone/hacking/**`, `phone.html` | 2026-12-20 | 2026-12-20 · [report](reports/004-grok-phone-ui.md) |
| 005 | [Signal Weave minigame](tasks/005-grok-signal-weave.md) | Cursor · Grok 4.7 | merged | `grok/005-signal-weave` | `src/phone/hacking/**` | 2026-12-20 | 2026-12-20 · [report](reports/005-grok-signal-weave.md) |
| 006 | Review of 003–005 | Claude Code · Opus 5.5 | merged | main | `agents/**` | 2026-12-20 | 2026-12-20 · [report](reports/006-claude-review-003-004-005.md) |

| 007 | [Foundations v2: third person, floors, climb, tagging, feeds, breach](tasks/007-codex-foundations-v2.md) | Codex · GPT-6.3-Astra | merged | `codex/007-009-estate` | `src/game/**` except `render/models/**` | 2026-12-20 | 2026-12-20 · [report](reports/007-codex-foundations-v2.md) |
| 008 | [The Estate (Level 1 map), ~240 × 190 m](tasks/008-codex-estate-map.md) | Codex · GPT-6.3-Astra | merged | `codex/007-009-estate` | as 007 + `scripts/render-map.mjs` | 2026-12-20 | 2026-12-20 · [report](reports/008-codex-estate-map.md) |
| 009 | [Guards across floors, full kit, the mission](tasks/009-codex-guards-and-kit.md) | Codex · GPT-6.3-Astra | merged | `codex/007-009-estate` | as 007 | 2026-12-20 | 2026-12-20 · [report](reports/009-codex-guards-and-kit.md) |
| 010 | [Close-up characters and props](tasks/010-grok-models.md) | Cursor · Grok 4.7 | merged | `grok/010-models` | `src/game/render/models/**` | 2026-12-20 | 2026-12-20 · [report](reports/010-grok-models.md) |
| 011 | [Ghostlink phone v2](tasks/011-claude-phone-v2.md) | Claude Code · Opus 5.5 | merged | `claude/011-phone-v2` | `src/phone/**`, `phone.html`, `src/shared/**`, `server/**` | 2026-12-20 | 2026-12-20 · [report](reports/011-claude-phone-v2.md) |
| 012 | Review of 007–011 | Claude Code · Opus 5.5 | merged | `review/merge-007-011` | `agents/**`, phone and contract integration | 2026-12-20 | 2026-12-20 · [report](reports/012-claude-review-007-011.md) |
| 013 | Visual overhaul: lighting, surfaces, flashlights, characters (prompt given in chat, no card) | Grok Build · Gemini 4 Neon | merged | `gemini/013-visual-overhaul` | `src/game/render/**` | 2026-12-24 | 2026-12-24 · [report](reports/013-gemini-visual-overhaul.md) |
| 014 | [Make it a proper game: rules, menus, HUD, buildings, polish, characters](tasks/014-codex-real-game.md) | Codex · GPT-6.3-Astra (high), finished by Claude Code · Opus 5.6 | done | `main` (in place) | `src/game/**`, `index.html`, `scripts/render-map.mjs`, `docs/maps/**` | 2026-12-24 | 2026-12-24 · [report](reports/014-codex-real-game.md) |
| 015 | [Rebuild the phone](tasks/015-claude-phone-v3.md) | Claude Code · Opus | done | `main` (in place) | `src/phone/**`, `phone.html` | 2026-12-24 | 2026-12-24 · [report](reports/015-claude-phone-v3.md) |
| 016 | [The estate, inside and out: layouts, stairs, cameras, light, storm, textures](tasks/016-gemini-estate-look-and-layout.md) | Grok Build · Gemini 4 Neon | ready | `main` (in place) | `src/game/level/**`, `src/game/render/**` (see card), `sim/weather.ts`, `audio/estateAudio.ts` | 2026-12-25 | |
| 017 | [Drones, goggles, livelier patrols](tasks/017-codex-drones-goggles-patrols.md) | Codex · GPT-6.2-Sol (high) | ready | `main` (in place) | `src/game/ai/**`, `items/**`, `drones/**`, `level/patrols.ts`, goggles and drone views | 2026-12-25 | |
| 018 | [Movement, item menu, awareness, new bodies](tasks/018-claude-movement-hud-bodies.md) | Claude Code · Opus 5.6 | ready | `main` (in place) | `src/game/sim/**`, `stealth/**`, `ui/**`, input, characters, `src/phone/**`, `src/shared/**` (see card) | 2026-12-25 | |

**Now:** 016, 017 and 018 can all run at the same time, in one folder: see [SHARED-FOLDER.md](SHARED-FOLDER.md). The shared formats they need (new tile, links, item kinds, outdoor patrol file) are already on `main`. 014 and 015 are done: nobody should pick them up again. **Later:** voice lines, guard chatter, difficulty.
