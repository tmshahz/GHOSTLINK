# Working in the shared folder

Several agents work at the same time in one checkout, `/Users/taimurshahzada/Cursor/GhostLink`, directly on `main`. The owner wants no new folders and no new branches. This replaces the branch steps in `README.md`.

## Git
- Never run `git worktree add`, `checkout`, `switch`, `stash`, `reset`, `restore`, `clean`, `pull`, `rebase` or `commit --amend`. Any of them can destroy another agent's unsaved work. If your tool put you in a separate worktree, stop and tell the owner.
- Commit small and often, by path: `git add <your files>`, then `git commit -m "<message>" -- <your files>`. Never `git add -A`, `git add .` or `git commit -a`. If git says the index is locked, wait a few seconds and retry.
- Do not push. Claude Code reviews first, then pushes.

## Files
- Edit only the files in your lane. Changes you see elsewhere belong to someone else: leave them.
- **Borrowing a file.** Sometimes you must hook your work into a file another agent owns. That is allowed only as a small, additive edit:
  1. Run `git status --short -- <file>`. If it prints anything, the owner is mid-edit: do something else and try again later.
  2. Make the smallest edit that works, run the typecheck and the tests, and commit that file straight away, all in one go.
  3. List every borrowed edit in your report.
- Owners of files that others borrow (`sim/simulation.ts`, `render/gameView.ts`, `audio/estateAudio.ts`) commit them often and never leave them uncommitted for long.
- If a test or type error comes from a file outside your lane, it is probably another agent mid-edit. Wait and run it again. If it stays broken, put it in your report. Don't fix it.

## Running the game
- The owner may be playing on port 5173. Never stop a server you didn't start. Use the port in your card: `npx vite --port <port> --strictPort`.
- Every saved file hot-reloads any open copy of the game. Save complete edits, not half-finished ones.

## Downloaded assets
- Only CC0 files (free for any use), only from the sites your card names, and only into the folder your card names.
- List each one in that folder's `CREDITS.md`: name, link, licence, date.
- Never use accounts, payments or paid tiers. If a site needs a sign-in or a checkout, ask the owner to download the file.
