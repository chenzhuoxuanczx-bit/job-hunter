# Build Log 003 — GitHub authentication and remote repository

- Date: 2026-11-16
- Type: tooling / config / git
- Phase: 0 — Foundation

## What changed
1. Completed headless GitHub OAuth device flow; `gh` authenticated as account `chenzhuoxuanczx-bit`, token scopes `repo`, `read:org`, `workflow`; git credential helper configured via `gh auth setup-git`.
2. Renamed local default branch `master` → `main`.
3. Recorded L004 in `lesson.md` (missing `read:org` scope; false-success marker bug in the poller script, since fixed).
4. Updated `state.md`: D007/D008 accepted, Phase 0 marked complete.

## Why
The project deliverable is a live GitHub Pages site, so an authenticated remote is the prerequisite for every later push and deploy.

## How it was verified
- `gh auth status`: logged in to github.com, active account, all three scopes present.
- Device-flow poller exits `RESULT=AUTH_DONE` only after a successful `gh auth login` and `gh auth status` (hardened after the first-attempt failure).
- Remote repo creation and push verified via `gh repo view` / `git ls-remote` (results in the commit push step).

## Notes / follow-ups
- The OAuth token lives in the sandbox `gh` config; it will not survive sandbox teardown — re-run the device flow in a future session (see `lesson.md` L003/L004).
- GitHub Pages is intentionally **not** enabled yet: the repo root has no `index.html`. It gets enabled as the first step after Phase 1 produces the real app shell, then the live URL will be `https://chenzhuoxuanczx-bit.github.io/job-hunter/`.
- Repo is public; free Pages requires public. Rename possible at any time before sharing the URL.
