# Build Log 005 — Accessibility remediation across demos 01–04

- Date: 2026-11-16
- Type: fix / accessibility
- Phase: 0 (review-driven remediation, executed via flux-fix with parallel sub-agents)

## What changed
Six P1 findings from the external code review were fixed; one issue theme spans all four demos.

### Keyboard navigation (demos 01, 02, 03, 04)
- Nav items changed from non-focusable `<div class="nav-item">` to native `<button type="button">`, keeping every existing class and `data-target`.
- Initial active item carries `aria-current="page"`; the click handler now removes/sets `aria-current` in sync with the active class (Enter/Space fire click natively on buttons).
- `<nav>` gets `aria-label="Job Hunter sections"`.
- Button reset properties (`font:inherit;text-align:left;width:100%`) plus a visible `:focus-visible` outline per demo's palette.

### Reduced motion (demo 04 only)
- New `@media (prefers-reduced-motion: reduce)` block neutralizes all animations/transitions and explicitly stops `.marquee-track`.
- JS reads `REDUCED_MOTION` once; count-up writes the final value directly, and the tip rotator renders the first tip statically without `setInterval` or opacity fades.

### Badge contrast (demo 04 only)
- `.b-applied` foreground → `#7a5f1c` (4.91:1 on `#efe7d8`); `.b-rejected` foreground → `#8f3a1d` (5.77:1 on `#f3ddd4`). Backgrounds, borders and shadows unchanged; both pass WCAG AA 4.5:1 for the 10.5px text.

## Why
The review found keyboard users could not operate core navigation, motion was forced on users requesting reduced motion, and two status badges failed minimum text contrast. AGENTS.md already defines accessibility as part of "done" — see `lesson.md` L005 for the shift-left prevention rule.

## Files
- `demos/01-aurora-glass.html`, `demos/02-editorial-warm.html`, `demos/03-neo-brutalist.html`, `demos/04-hybrid-editorial-brutalist.html`

## Verification
- HTML tag-balance parser: all four files OK.
- grep confirms zero residual `div.nav-item` and five nav buttons per file.
- Contrast ratios computed with the WCAG 2.x relative-luminance formula before choosing colors.
- flux-fix semantic recheck: 6/6 `fixed` + `passed` (location hit and pattern eliminated); internal fix report validated with zero schema errors. Per the user's instruction, the upstream review report records only `status`, `fix_summary` and `fix_diff` per entry.

## Follow-ups
- Same standards are already baked into demo 05 (Application History); apply them by default to every later component.
