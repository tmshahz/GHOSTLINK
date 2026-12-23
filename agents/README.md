# Agent workspace

The one place where every agent's instructions, results and timeline live, so the owner and every agent (Claude Code, Codex, Grok in Cursor, any API model) can see who did what, when, and why.

```
agents/
  BOARD.md       every task: who has it, which model, status, branch, dates   <- start here
  LOG.md         append-only timeline (one line per event, newest at the bottom)
  tasks/         one card per task: the full instructions + the prompt to paste
  reports/       one report per finished task, written by the agent that did it
  playtests/     the owner's playtest notes (one file per session, from templates/playtest.md)
  templates/     blank task card and report
```

## How a task flows

1. **Claude Code writes the card.** It goes in `agents/tasks/NNN-<agent>-<slug>.md` and gets a row on `BOARD.md` with status `ready`. Every card starts with a short **Paste this** block.
2. **The owner starts the agent.** Open the repo in that tool (Codex, Cursor/Grok, …), pick the model the card names, and paste the **Paste this** block. Nothing else is needed; the card holds the rest.
3. **The agent works on its own branch** (`<agent>/NNN-<slug>`), only in the files its card allows. It logs when it starts and finishes:
   ```bash
   npm run log -- codex 003 "started on codex/003-guard-brain-and-items"
   ```
4. **The agent writes its report** to `agents/reports/NNN-<agent>-<slug>.md` (use `templates/report.md`), commits it on its branch, and logs `done`.
5. **Claude Code reviews and merges.** It reads the report and diff, merges into `main`, updates `BOARD.md` (status `merged`), and logs it.

## The owner's part: playtest notes

After a playtest, copy `templates/playtest.md` to `playtests/<date>-owner.md` (or fill in the one Claude Code prepared) and write freely. Tag each note `[bug]`, `[feel]`, `[idea]` or `[love]`. Then tell Claude Code "read my playtest notes": it turns them into task cards and puts them on the board. Rough notes are fine; voice-to-text is fine.

Statuses: `ready` → `in progress` → `review` → `merged` (or `blocked` / `dropped`, with the reason in the log).

## Running several agents at once

Agents can run in parallel when their cards' **file lanes don't overlap**. Each card lists its lane, and `BOARD.md` shows which tasks can run together. Two agents must never edit the same files at the same time. If an agent needs something outside its lane, it writes that in its report instead of editing.

**Since 2026-12-24 the owner prefers one folder:** agents work directly on `main` in `GhostLink/`, with no worktrees or new branches. The card says so and lists the shared-folder rules (commit by path, never stash, reset or switch). Where a card says this, it overrides the branch steps on this page.

## Rules for every agent

- Read `AGENTS.md` (architecture, conventions) before your card.
- Stay in your lane. Keep `npm test` and `npm run typecheck` green.
- Commit on your branch only. Never merge into `main` yourself.
- Log start and finish with `npm run log`. Write the report: it's how everyone else finds out what you did.
