# Build Log 011 — Visual progress report rule in AGENTS.md

- Type: process / operating-manual change
- Phase: cross-cutting (communication convention)

## What changed
Added a standing communication rule to `AGENTS.md` §2: progress reports must be visual and scannable — ASCII progress bars on a fixed 10-block scale, a restrained fixed emoji set (✅/🚧/🔜/⚠️/🔗), compact tables — with every percentage grounded in `state.md`/git facts and emoji kept out of code and file paths.

## Why
User explicitly requested visual progress reporting (progress bars, a few emojis) instead of text-only status summaries. Encoding it in the manual makes it apply to every future session rather than a single conversation.

## Files touched
- `AGENTS.md` (one new bullet in §2 Communication rules)

## Verification
- Rule phrasing read back; consistent with existing concise/working-language rules and the "clarify, never assume" evidence discipline (bars must reflect real facts, no invented percentages).
- Re-issued the current project progress report in the new visual format in the same conversation as the acceptance check.

## Follow-ups
- Apply the format to all future "progress / status / where do we stand" requests.
