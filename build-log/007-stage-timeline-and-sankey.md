# Build Log 007 — Customizable stage timeline and hand-rolled SVG Sankey

- Date: 2026-11-16
- Type: new file / feature demo
- Phase: 3 (Application History evolution, D011)

## What changed
Added `demos/06-stage-timeline-sankey.html`, a self-contained v2 of Application History that replaces the single status field with an event-based stage model and feeds a zero-dependency SVG Sankey from the same records.

## Design decisions (D011, user-confirmed)
- **Mechanism A — global editable stage library + per-record selection.** Stages live in a separate settings key as `{id,name}` with stable IDs; records reference IDs so renames propagate. Library supports add / rename / reorder (Up/Down) / delete (blocked while any record uses the stage).
- Default library: Applied, Screening call, Assessment, 1st interview, 2nd interview, Final interview, Reference check, Offer. New stages can also be created inline while logging an event (auto-inserted before Offer).
- Each record holds append-only `stageHistory[]` (`{stageId,date,note}`); Rejected/Withdrawn are terminal outcomes attached to the stage where they happened (`fromStageId`); Offer is the final library stage and needs no outcome.
- Sankey rendering: hand-rolled SVG, no libraries. Columns follow library order, band width = number of records per transition, synthetic sinks Rejected / Withdrawn / In progress balance the flow; `<title>` tooltips per link.
- Storage v2 (`…:applications:demo:v2`) with automatic migration from the v1 key (Applied event; old Rejected → rejected outcome from Applied); v1 data is left untouched.

## UX
- View switch: Application History table ↔ Summary · Sankey, both bound to the same in-memory array and localStorage (single source of truth).
- Table shows Current stage badge + Outcome badge; expanded row contains the stage timeline (add/remove events, mark/clear outcome), JD, and autosaving remark.
- Eight synthesized records with varied paths (offers, rejections at different stages, a withdrawal, in-progress funnels) so the diagram has real shape.
- Round-2 hardening carried over: boolean storage writes with `aria-live` alert, focus plan after re-render, `todayLocal()` default date, button resets, reduced-motion media query, AA-contrast badges (new Offer 8.16:1, Withdrawn 7.09:1, In-progress 7.07:1).

## Verification
- HTML tag-balance parser OK; `node --check` on extracted inline script: syntax OK.
- Node smoke test of the transition aggregation: all 16 expected links with exact counts, flow conservation 8 in / 8 terminal paths out.
- Contrast computed via WCAG relative luminance for every new badge combination.

## Follow-ups
- Real-app integration: extract stage library, storage and Sankey model into shared modules used by the actual Summary and History tabs.
- Optional later layer (D011 Option C): per job-family stage templates on top of the library.
- Event-level note editing is currently captured only at creation; add inline note editing if needed.
