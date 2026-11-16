# Build Log 002 — Hybrid design demo and GitHub auth setup

- Date: 2026-11-16
- Type: new file / tooling / config
- Phase: 0 — Foundation

## What changed
1. Added `demos/04-hybrid-editorial-brutalist.html` — the chosen design direction.
2. Installed GitHub CLI 2.104.0 into `~/.local/bin` (user-local, no system package needed).
3. Added a headless OAuth device-flow login script under the session `tmp/` dir and started the authorization poller.
4. Updated `state.md` (D004 accepted, D005 hybrid accepted, D007 auth in progress; stage and checklist refreshed) and `lesson.md` (L002, L003).

## Why
- User picked Editorial Warm's color palette + Neo-Brutalist elements and JS motion.
- User requested an authentication link; device flow gives a clickable link + one-time code with no secret passing through chat.

## Hybrid demo composition
- From Editorial Warm (demo 2): cream/paper background, terracotta `#b4502e` and forest `#3f5e4e` accents, gold and muted browns, Georgia serif display numerals/headings, italic supporting text, rotating tip card.
- From Neo-Brutalist (demo 3): 2.5px ink borders, hard offset shadows, hover lift, physical press-down on active, springy `cubic-bezier` pop-in, scrolling marquee, hard shadow badges, spring-grow chart bars with hover recolor.
- Kept all dynamic behavior: count-up stats, live clock/greeting, tab switching with re-entry animation, weekly bar chart, rotating tips, marquee.

## Files
- `demos/04-hybrid-editorial-brutalist.html` (new, self-contained, zero dependencies)
- `state.md`, `lesson.md` (updated)
- Session-only, not committed: `tmp/gh-device-auth.sh`, `~/.local/bin/gh`

## Verification
- HTML tag-balance validator: `04-hybrid-editorial-brutalist.html OK`.
- `gh --version` → 2.104.0.
- Device endpoint returned a verification URL, user code, and 899s expiry; poller running in background and will run `gh auth login --with-token` + `gh auth setup-git` on approval.

## Follow-ups
- User completes browser authorization → confirm `gh auth status`, create remote repo (`job-hunter`, public), push `main`, enable GitHub Pages.
- Then Phase 1: real app shell + Summary built on demo 04's tokens and components.
