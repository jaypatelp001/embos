# EmbOS on Git

Repo: https://github.com/jaypatelp001/embos (private)
Branch: `main`
Folder: `C:\Users\jay\Desktop\stictsync`
Started: 26 Dec 2026, at version `v=2026-12-26t`

## Rule
Every change is committed and pushed.

## Steps after a change
1. `npm test`
2. Add one line in `CHANGELOG.md` (newest first).
3. `git add -A`
4. `git commit -m "what changed"`
5. `git push`

## See history
- `git log --oneline` lists all changes.
- `git diff HEAD~1` shows the last change.

## Not in Git
`node_modules`, `.wrangler`, `.vercel`, `dist` (see `.gitignore`).

## Git is not the live site
`git push` only saves the code on GitHub. The live site changes only on upload:
`vercel deploy --prod --yes`

## Not saved by Git
Data typed in the app (production, lots, jobwork, statements) stays in the browser. Use **Backup** in the app for that.

## Vercel and the commit email
Vercel blocks an upload when the last commit's email is not the Vercel account's email.
This folder is set to the right one. On a new PC set it again: `git config user.email <Vercel login email>`
