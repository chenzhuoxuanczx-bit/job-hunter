# Build Log 006 — Round-2 remediation: button chrome and demo05 hardening

- Date: 2026-11-16
- Type: fix / UI regression + robustness
- Phase: 0–3 (review-driven, flux-fix with parallel sub-agents)

## What changed

### Button native-style regressions (demos 01, 02)
- `01-aurora-glass.html`: `.nav-item` adds `background:transparent` plus `-webkit-appearance:none;appearance:none`, removing the system `ButtonFace` gray block on the dark sidebar.
- `02-editorial-warm.html`: same reset plus `border:0` (the nav underline is a separate `::after` and is unaffected); `font:inherit` narrowed to `font-family:inherit` so the declared 13px size is no longer clobbered by the shorthand.

### Application History hardening (demo 05)
- **Storage failures**: `save()` wraps `setItem` in try/catch and returns a boolean; an `aria-live` global alert explains when persistence failed. Form submit keeps the dialog and input on failure; remark autosave shows a persistent "Not saved"; delete/reset surface the same alert instead of failing silently.
- **Focus retention**: a `focusPlan` (record id + control) is registered before row toggle, delete, and form submit; after the full `tbody` re-render, `applyFocusPlan()` moves focus to the freshly created control, falling back to the Add button. `closeModal()` checks `lastFocus.isConnected` before restoring focus.
- **Local date**: new `todayLocal()` assembles `YYYY-MM-DD` from `getFullYear/getMonth/getDate`; the UTC `toISOString().slice(0,10)` default is gone (grep count 0).

## Why
Round-2 review caught two visual regressions introduced by the round-1 div→button conversion, plus three runtime defects in the CRUD demo: unhandled storage exceptions, keyboard focus loss after every re-render, and a timezone-wrong default date.

## Files
- `demos/01-aurora-glass.html`, `demos/02-editorial-warm.html`, `demos/05-application-history.html`

## Verification
- HTML tag-balance parser: all three files OK; only the three intended files changed.
- Pattern greps: zero `toISOString().slice`, focus restoration wired on all core paths, storage writes all go through the boolean-returning `save()`.
- flux-fix semantic recheck: 5/5 fixed + passed; review report now shows 11/11 fixed across both rounds, with only `status`/`fix_summary`/`fix_diff` written per entry.

## Follow-ups
- D011 stage-timeline/Sankey model is queued next (see `state.md`); it will build on this hardened demo05.
