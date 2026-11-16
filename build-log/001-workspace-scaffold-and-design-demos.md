# Build Log 001 — Workspace scaffold and three design demos

- Date: 2026-11-16
- Type: scaffold / new files
- Phase: 0 — Foundation

## What changed
Created the project workspace, the three operating docs, and three standalone design-direction demos.

## Why
User kickoff: establish the AGENTS.md-driven workflow (state / lesson / build-log discipline, context engineering with sub-agents) and choose an aesthetic with dynamic elements before any component work begins.

## Files
- `AGENTS.md` — agent operating manual: communication rules, mandatory workflow, context engineering, engineering constraints, git rules
- `state.md` — vision, phased checklist, key decisions (D001–D006), open questions
- `lesson.md` — append-only lessons log, seeded with L001 (GitHub credential constraint)
- `demos/01-aurora-glass.html` — dark glassmorphism direction
- `demos/02-editorial-warm.html` — light editorial direction
- `demos/03-neo-brutalist.html` — bold brutalist direction
- `build-log/001-workspace-scaffold-and-design-demos.md` — this entry

## Verification
- All three demos are valid, self-contained HTML5 with zero external dependencies (system font stacks, inline CSS/JS) and open directly in any browser.
- Same five-tab shell and identical mock data in each, so the comparison is aesthetic-only.
- Dynamic behavior in every demo: count-up stat animation, live clock/greeting, staggered entrances, clickable tab switching with placeholder panels for the four unbuilt components.

## Follow-ups
- User picks a direction → record as decision D005 in `state.md`, then scaffold the real app shell (Phase 1).
- Resolve GitHub auth per `lesson.md` L001 before the first push.
