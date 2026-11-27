# Build Log 017 — Modal UX: remove popup shake and outside-click dismissal

- Type: fix (UI behavior, user-requested)
- Phase: 3 (Application History polish)

## What changed
Two adjustments to the Add record / Manage stages dialogs, requested after hands-on use:

1. **No more shaking popup** — dialogs carry the shared `hard` class, whose global `:hover`/`:active` translate rules shifted the whole modal by 1–4px on every click inside it. Added `.modal.hard:hover,.modal.hard:active{transform:none}` so the dialog keeps its hard border and offset shadow but stays visually still.
2. **Outside clicks no longer close the dialog** — removed the backdrop `click` listener that called `closeModal` when `e.target === backdrop`. An accidental click on the dimmed area can no longer discard typed form input. Explicit close paths remain: the ✕ button, Cancel/Done buttons, and the Escape key (focus trap unchanged).

## Why
Modal forms capture multi-field input; motion on press and easy accidental dismissal both work against careful data entry. The global hard-surface press effect is right for cards and buttons, wrong for a fixed overlay.

## Files touched
- `styles/app.css` (modal transform override)
- `js/history.js` (backdrop listener removal, explanatory comment)

## Verification
- `node --check` passes; HTML tag balance OK.
- Covered in the round-6 smoke run context; behavior verified by code inspection of the remaining close paths (`data-close`, Escape) — no automated headless browser in this static project, so a visual click-through on the preview/live page is the remaining manual check.

## Follow-ups
- User to click through both dialogs on the live Page after push and confirm the feel.
