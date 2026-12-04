# lesson.md — Lessons Log

> **Re-read this file in full before writing or changing any code.** Append-only. Each entry follows: Context → What went wrong / gotcha → Correction → Prevention rule.

## L001 — Sandbox has no GitHub credentials by default
- **Context**: Connectivity check at project kickoff.
- **Gotcha**: `git` and HTTPS to github.com work, but `gh` is not installed, `~/.ssh/` does not exist, there is no credential helper, and `GITHUB_TOKEN`/`GH_TOKEN` are unset. Any push fails until the user completes one-time auth.
- **Correction**: Offer (a) an ed25519 SSH keypair whose **public** key the user adds to GitHub, or (b) a PAT stored via git credential over HTTPS.
- **Prevention rule**: Never assume auth persists across sessions. Re-verify credentials before any push; never echo token values into chat or commit them.

## L002 — A malformed large Write call silently costs a round trip
- **Context**: Writing demo 3 in the same parallel batch as five other files; the payload was emitted malformed and the tool rejected the whole call (`InputValidationError`), so that one file was missing while the others succeeded.
- **What went wrong / gotcha**: Partial batch failure is easy to miss — the rest of the turn looked successful. No file existed on disk and nothing validated it.
- **Correction**: Re-issued the write as a single clean call and ran the HTML tag-balance validator, which confirmed all files.
- **Prevention rule**: After any batched writes, verify the full expected file set exists (validator/listing) before declaring done; never assume a parallel batch fully succeeded.

## L003 — Headless GitHub auth: use the OAuth device flow, not interactive `gh auth login`
- **Context**: Sandbox has no TTY/browser and no preinstalled `gh`.
- **Gotcha**: `gh auth login --web` expects an interactive terminal and cannot complete headless; SSH/PAT would require the user to move secrets through chat.
- **Correction**: Install `gh` to `~/.local/bin`, POST to `https://github.com/login/device/code` with the GitHub CLI public client id and scopes `repo workflow`, poll the token endpoint in a background script, then pipe the token directly into `gh auth login --with-token` and run `gh auth setup-git`. The token is never printed.
- **Prevention rule**: Reuse `/tmp`-style device-flow script pattern in future sessions; verify with `gh auth status`; remember credentials still do not survive sandbox teardown.

## L004 — `gh auth login --with-token` requires `read:org`; never treat a failed pipe as success
- **Context**: First headless device-flow attempt requested scopes `repo workflow` only.
- **What went wrong / gotcha**: GitHub CLI 2.x token validation rejects tokens lacking `read:org` ("error validating token: missing required scope 'read:org'"). The poller script also lacked failure handling around the token pipe, so it printed `RESULT=AUTH_DONE` and touched the done marker even though `gh auth login` had failed.
- **Correction**: Re-requested the device code with scopes `repo read:org workflow`; made the script fail loudly (`RESULT=TOKEN_REJECTED`, non-zero exit) if `gh auth login` returns non-zero, and only write the done marker after `gh auth status` succeeds.
- **Prevention rule**: Minimum gh device scopes = `repo read:org workflow`. In shell automation, gate success markers on the real exit status of every auth command; never use a marker that can be written on a failed step.

## L005 — Accessibility must be built in, not patched after review
- **Context**: Six P1 a11y defects (mouse-only nav, no reduced-motion fallback, sub-4.5:1 badge contrast) reached the external code review across demos 01–04.
- **What went wrong / gotcha**: Interactive `<div>` + click-only handlers look fine visually but are unreachable by keyboard; decorative motion defaults ignore the OS reduced-motion setting; small colored text rarely clears WCAG AA without an explicit ratio check.
- **Correction**: Native `<button>`/`<a>` for every control, `aria-current`/`aria-expanded`/`aria-label` state semantics, `:focus-visible` outlines, a global `prefers-reduced-motion: reduce` block plus JS guards, and contrast verified by the relative-luminance formula (≥4.5:1) before picking colors.
- **Prevention rule**: Before marking any component done, run the a11y checklist — native focusable elements · visible focus ring · ARIA state on toggles/dialogs · reduced-motion path · computed contrast on all text under 12px. demo05 was built to this standard from the first line.

## L006 — Splitting one file's diff across multiple review issues
- **Context**: demo04 carried three fixed issues in a single file and each upstream entry needed its own `fix_diff`.
- **Gotcha**: A single diff hunk can contain changes for more than one issue (e.g. one hunk held both the reduced-motion media query and the nav button conversion). Assigning each hunk to exactly one issue produced an incomplete diff for the nav issue.
- **Correction**: Classify hunks by content markers and allow mixed hunks into every issue they touch; per-issue diffs may overlap, they must not omit relevant hunks.
- **Prevention rule**: When partitioning a shared file's diff, use inclusive multi-label hunk allocation and assert each issue's expected marker set is present before writing the report.

## L007 — Converting `<div>` to `<button>` requires a full native-style reset
- **Context**: Round-1 a11y fix swapped mouse-only divs for native buttons; round-2 review found system button chrome bleeding through.
- **What went wrong / gotcha**: Buttons carry UA defaults — `ButtonFace` background, borders, `appearance`. On a dark/transparent nav the gray default background shows as a visible block. Also, the `font` shorthand resets every font property, so `font:inherit` placed after `font-size:13px` silently overrides the size.
- **Correction**: On every converted button set `background:transparent;border:0;-webkit-appearance:none;appearance:none` (keep `border` if the design itself defines one), and inherit typography with `font-family:inherit` rather than the `font` shorthand when size/weight are declared separately.
- **Prevention rule**: div→button checklist = background · border · appearance · typography shorthand · focus ring · width/alignment. Re-verify the rendered control against the original visual design, not just keyboard behavior.

## L008 — Full innerHTML re-renders and browser APIs have hidden runtime costs
- **Context**: Round-2 defects in the CRUD demo — focus lost after re-render, `localStorage` exceptions, UTC date default.
- **What went wrong / gotcha**: (1) Rebuilding a container via `innerHTML` detaches every element including the focused one; a saved element reference then fails `isConnected`. (2) `setItem` throws on quota/security policies and an unguarded call aborts the whole handler. (3) `Date.toISOString()` is always UTC — slicing its date gives the wrong local day near midnight.
- **Correction**: Register an ID-based focus plan before re-render and restore focus to the new element afterward; wrap storage writes in try/catch returning a status and surface failures through an `aria-live` region; build input defaults from local getters (`getFullYear/getMonth/getDate`), never from `toISOString`.
- **Prevention rule**: Any `innerHTML`-based render needs a focus-restoration story; any Web Storage call needs a failure path; any user-facing date must be derived in local time.

## L009 — A diagram must consume the same source of truth as the table, and funnels need conservation
- **Context**: Building the Sankey from Application History stage events (demo 06).
- **What went wrong / gotcha**: Free-text per-record statuses would fragment Sankey nodes through naming drift; and any funnel aggregation is wrong unless every entering record exits exactly once (offer / rejected / withdrawn / still-in-progress).
- **Correction**: Records reference stable stage IDs from one editable library; the Sankey is a pure derived view over the same `records` array/localStorage key — no separate status store to drift. Added terminal sinks so every record terminates exactly once, and verified with a smoke test that total terminal paths equal total applications (8 = 8).
- **Prevention rule**: Never maintain a duplicated "summary status" field — derive badges and diagrams from the event history. After changing funnel/aggregation logic, run a conservation check: count in == count out across all terminal nodes.

## L010 — Multi-key writes need compensating rollbacks, and render paths need runtime smoke
- **Context**: Round-3 review found "Create & log" could save a stage but lose its event on the second write, while an undefined `col()` made the whole Sankey view throw on seed data.
- **What went wrong / gotcha**: A user action spanning two storage keys (stage library + application records) is only atomic if every later failure undoes the earlier successful write — popping the in-memory event alone leaves an orphan persisted stage. Separately, syntax-valid JS can still crash on an undefined symbol; no static check substitutes for executing the actual entry point.
- **Correction**: On second-write failure, reverse the first write in memory AND re-persist it; keep dialogs open with the user's input intact. Boot the full IIFE in a Node stub-DOM harness and call the view/model function headlessly as a smoke test before shipping render features.
- **Prevention rule**: Any handler writing more than one key gets a compensating rollback per step; every new view entry point gets a runtime smoke test (not just `node --check`).

## L011 — Domain invariants must be enforced in code, not implied by current data
- **Context**: Applied and Offer stages could be deleted once no records referenced them, even though record creation hardcodes `s-applied` and Offer logic hardcodes `s-offer`.
- **What went wrong / gotcha**: Delete permissions were computed from *current* references, but the IDs are *future* hardcoded dependencies. A reference-based check says "safe" while the next action immediately reintroduces a dangling ID.
- **Correction**: Mark system IDs as undeletable at both the render layer (disabled control + explanation) and the event handler (defensive early return); never rely on one layer alone.
- **Prevention rule**: Maintain an explicit SYSTEM_STAGE_IDS-style invariant list; every destructive operation checks it before reference counts. When an ID is hardcoded anywhere in code, treat it as a permanent protected entity.

## L012 — Imported identifiers are untrusted input: exact-match whitelists plus attribute escaping
- **Context**: Round-4 review found that any imported `stageHistory.stageId` beginning with `sk-` was trusted as a Sankey sink and concatenated into an SVG `<rect class="...">`, so a backup file could carry `sk-" onmouseover="alert(1)` and re-inject on every Summary load — a persistent XSS living in localStorage.
- **What went wrong / gotcha**: Prefix matching (`startsWith`) confuses "looks like one of ours" with "is one of ours", and hand-built SVG/HTML strings put dynamic data straight into attribute context, where HTML-escaping text alone is not enough — quotes must be entity-encoded too.
- **Correction**: Sink detection is now an exact-membership check against the fixed SINKS values (`isSinkId`), and every dynamic value reaching an attribute passes `esc()` covering `& < > " '`.
- **Prevention rule**: Treat all imported/restore-file data as external input. Trust identifiers only via exact whitelists, never prefixes; any dynamic string in an HTML/SVG attribute needs attribute-level escaping (or DOM APIs with `setAttribute`).

## L013 — Terminal outcomes must be classified before current-stage metrics
- **Context**: Round-4 found withdrawn applications still counted as In progress, and a record that reached Offer but was later withdrawn still counted as Offers — while the Recent feed badge correctly showed Withdrawn.
- **What went wrong / gotcha**: Metric branches were ordered current-stage first, terminal-outcome second; a record can be at the Offer stage *and* carry a terminal outcome, so stage-derived counters over-counted and contradicted the badges derived from the same record.
- **Correction**: Evaluate all terminal outcomes (rejected, then any truthy `outcome`) before any current-stage counter; only records with no outcome can be in progress or counted as standing offers.
- **Prevention rule**: When deriving several metrics from one record, terminal-state classification always precedes stage-state classification. Add one regression case per terminal outcome × terminal-stage combination (e.g. withdrawn at Offer).

## L014 — A function reference's `.length` is its arity, never a dataset size
- **Context**: Round-4 P0 — `stageOrder.length` was read as "number of stages", but `stageOrder` is a single-argument callback, so the expression was permanently `1`; Sankey sink nodes collapsed onto column 1 and links drew backwards.
- **What went wrong / gotcha**: Passing a callback where a count is expected fails silently: the value is a valid number, just the wrong one, so no exception points at the bug — only the rendered layout reveals it.
- **Correction**: Thread the real count explicitly (`stageCount` parameter, supplied as `stages.length`) and keep it in the derived closure.
- **Prevention rule**: Never derive a collection size from a function object. Counts come from data (`array.length`); if only a callback is in scope, add an explicit count parameter rather than introspecting the function.

## L015 — Every filter must reuse the same classification rules as the metrics it sits next to
- **Context**: Building the History outcome filter (Phase 3), the stub-DOM smoke found that "In progress" returned a record sitting at the Offer stage with no outcome, while the Summary cards and its own row badge called that same record "Offer received".
- **What went wrong / gotcha**: The filter initially defined in-progress as merely "no outcome", but the stats logic (L013, terminal-first) treats no-outcome Offer as an offer, not as work in progress. Two consumers of one record with two different predicates produce contradictory labels on the same screen.
- **Correction**: The filter now excludes both any terminal outcome and records whose current stage is `s-offer`, matching `computeStats` and `outcomeBadge` exactly; the smoke asserts all four outcome filters against fixtures covering every classification.
- **Prevention rule**: When adding a filter or grouped view, import the classification predicate from the same place the badges/metrics use (or mirror it test-for-test); never re-derive "what state is this record in" with a fresh ad-hoc condition. Add one fixture per class whenever a new filter lands.

## L016 — One business fact stored in two fields must be written together, or derived from one source
- **Context**: Round-6 found that editing `record.date` left `stageHistory[0].date` (the Applied event) stale, so the table showed the new date while the timeline and Summary weekly buckets still used the old week.
- **What went wrong / gotcha**: Creation wrote the same date into two places, but the edit path updated only one. Any reader that took the "other" copy (timeline, weekly chart, recent feed) silently diverged from the table the user was looking at.
- **Correction**: The edit handler now detects the date change and updates the first stage event in the same save transaction; both fields can only move together.
- **Prevention rule**: When a fact is duplicated across structures (record field + first event, cache + source), either derive every read from one owner or synchronize all copies inside one write. Add a test that changes the fact through the UI and asserts every consumer sees the new value.

## L017 — Whole-array persistence is a stale-snapshot trap across tabs; merge before you overwrite
- **Context**: Round-6 concurrency finding: two tabs each loaded the records once, then each wrote its full in-memory array back to the same localStorage key, so the second save silently erased the first tab's new record.
- **What went wrong / gotcha**: A read-modify-write cycle with no concurrency check is only safe with one writer. localStorage even offers the `storage` event for cross-tab change notification, which the code ignored; whole-array writes amplify the conflict because every unsaved sibling edit is outside the writing tab's snapshot.
- **Correction**: Keep the last-known raw disk value per key; before saving, re-read and compare, merge foreign additions by stable id while keeping local edits, and listen for `storage` events to adopt external writes immediately with a re-render event.
- **Prevention rule**: Any shared key written from multiple tabs needs (1) a pre-write disk comparison or version token, (2) id-based merging rather than full-array replacement, (3) a `storage`-event listener for passive adoption. Same-id last-write-wins remains an accepted edge — surface a conflict prompt if it matters.

## L018 — Cross-tab shared state needs a baseline, three-way merge, and events verified against disk
- **Context**: Round 7 found the round-6 append-only merge still lost updates (unedited stale rows overwrote foreign edits, deletions were resurrected), queued `storage` events clobbered a tab's just-saved state, and a top-level `localStorage` read aborted app startup when storage was disabled.
- **What went wrong / gotcha**: Three distinct traps: (1) merging whole arrays without knowing what *this tab* actually changed cannot distinguish "I didn't touch this row" from "this row's old value is my answer"; (2) a `storage` event's `newValue` is a point-in-time message, not current truth — stale and self-originated events arrive late; (3) any storage API can throw on access, including `getItem` at module eval time, so an unguarded read is a startup kill switch.
- **Correction**: Keep a per-key baseline of the last-synced disk array; on save, diff local vs baseline into added/updated/deleted and apply that changeset onto the latest disk (same-id dual edits → disk wins + conflict event). On storage events, re-read the current disk value and compare with the last-known raw string before adopting. Route all reads through a try/catch helper that flips the app into memory-only mode.
- **Prevention rule**: For any `localStorage` key written by multiple tabs: baseline-diff never whole-array overwrite; treat event payloads as hints and verify against disk; wrap every storage access (read included) so a denied store degrades, not crashes.

## L019 — A merged view row must expose the identity its actions look up, not the source record's
- **Context**: Building the postings merge, a manual record folded into a collected row kept its own `dedupeKey`, but the rendered row exposed the collected feed's `dedupe_key`. A delete/reset action keyed off the manual record's key found no row in `buildRows()` and silently did nothing — caught by the round-8 smoke.
- **What went wrong / gotcha**: When two identity systems (feed keys vs local record ids) are merged for display, every row action inherits the *view model's* lookup identity. Keeping the source record's id on the side creates buttons that cannot find their own row.
- **Correction**: View rows always carry the merge result's canonical key plus an optional `localId` pointing at the overlay/manual record; all actions resolve rows through `buildRows()` first, then touch local storage via `localId`.
- **Prevention rule**: In any merge/join view, define one row identity for action delegation and keep source-record ids as payload fields only. Smoke-test every row action against a *merged* row, not just a native one.

## L020 — Distinguish user-owned records from view overlays; never let a "reset view" action delete user data
- **Context**: Round 8 found that a manual posting matching a collected feed row was treated as the row's overlay, so clicking "Reset status" on the collected card permanently deleted the user's hand-entered posting.
- **What went wrong / gotcha**: One localStorage table held two different lifecycles — user content and ephemeral view state — with no type marker. A view-level cleanup operation (remove triage status) used a record-level primitive (delete row), so it could reach data it did not own.
- **Correction**: Records carry an explicit `kind` (`manual` vs `overlay`); overlays hold only matching identity plus status/notes. Reset deletes overlays only; manual rows are removable solely through their own Delete control, with lazy legacy classification so old data needs no migration.
- **Prevention rule**: Model user-owned data and derived view state as separate types even when they share a table. Give every destructive action a type allow-list, and write a test where both kinds reference the same card to prove the view action cannot touch the user record.

## L021 — Array order is data too: content merges and order merges need separate passes
- **Context**: Round 8 found the stage-library Up/Down reorder silently lost across tabs: reordering changes only element positions, so a JSON-content-based three-way merge saw "no changes" and emitted the disk's order.
- **What went wrong / gotcha**: A merge defined over entry content is blind to permutations. Two arrays with identical objects in different sequences are content-equal but semantically different when the sequence itself is the feature (funnel order, ranking).
- **Correction**: After the content merge, run a dedicated order-reconciliation pass comparing the id sequences of baseline/local/disk: local-only reorder wins, disk-only stays, divergent dual reorders keep disk and surface conflicts.
- **Prevention rule**: Whenever array position carries meaning, include an id-sequence comparison in the merge contract and test pure reorders (no content change) as a first-class case — including the both-sides-reordered conflict path.

## L022 — LLM output is untrusted input too: escape before any secondary render
- **Context**: The resume tab prints model-generated Markdown into a new browser window. A compromised or misbehaving model could emit raw HTML/script inside its "resume", and interpolating it into a `document.write` would execute in the site's origin.
- **What went wrong / gotcha**: Trust boundaries extend beyond user-typed forms — any string crossing a network boundary and reaching a DOM/HTML sink needs the same treatment as imported backups (L012). Markdown formatting and HTML escaping are separate concerns and must happen in the right order: escape first, transform syntax second.
- **Correction**: The print path entity-escapes the full response, then applies structural Markdown→HTML regexes (headings, emphasis, code, links, lists) so `**bold**` renders while `<img onerror>` stays inert text. The round-10 smoke asserts both halves.
- **Prevention rule**: For every AI-generated string, ask where it is rendered as HTML and prove with a payload test that markup is neutralized before formatting is applied. Never `innerHTML`/`document.write` model output directly.

## L023 — A `.find(callback)` whose predicate ignores its element silently returns the wrong row
- **Context**: Round 9 found `overlays.find((o) => matchesIdentity(m.record, m.url, m.key))` — the callback parameter `o` was never used, so every iteration tested the same manual record against its own keys and the first overlay in the array was returned for every card, attaching unrelated Reset buttons and archived badges.
- **What went wrong / gotcha**: Array finder predicates read as identity checks but are only correct when they actually constrain on the candidate element. A predicate that closes over outer state alone makes the result depend on array length/order, and TypeScript-free JavaScript gives no warning that the parameter is unused.
- **Correction**: Match the candidate's own identity (`matchesIdentity(o, …)`); added a smoke assertion that a standalone manual card beside an unrelated overlay shows neither its badge nor its Reset action.
- **Prevention rule**: In any `find/filter/some` over identity collections, the predicate must reference the loop element. Review diffs that add a finder with an unused parameter as a likely defect, and always test the two-record case (target plus an unrelated neighbour), not just the happy path.

## L024 — A migration that deletes derived data must prove the fold is lossless first
- **Context**: Round 10 found the startup overlay migration copied an archived overlay's status into the manual record only when the manual record was still at the default `new`, yet deleted the overlay unconditionally. A reviewing manual paired with an archived overlay therefore lost the archived state permanently — the old merged card had displayed Archived, and no copy of the annotation remained after the write-back.
- **What went wrong / gotcha**: "Fold and delete" migrations are safe only when every effective field of the record being removed has a precedence rule guaranteeing it survives somewhere. A one-way conditional (`copy only in case X`) paired with an unconditional delete has an implicit data-loss branch for every other case.
- **Correction**: Both fold sites (startup migration and manual-save cleanup) now resolve status by an explicit `STATUSES` ordinal precedence — the overlay status is adopted whenever its ordinal is higher than the manual record's effective status — before the overlay is removed in the same write. The smoke covers all three ordinal combinations plus the save-time path.
- **Prevention rule**: For any migration that removes a record after merging it, enumerate every value combination of the conflicting field, define which value wins, and test the combination where the "loser" record carries the stronger state (e.g. archived). Never pair a conditional copy with an unconditional delete.

## L025 — Every HTML sink needs text assignment, not just the body; credentials are bound to an origin
- **Context**: Round 10 found two trust-boundary gaps: the editable company name was interpolated into a print window's `<title>` even though the body used the escape-first renderer (L022 covered the body, not the document chrome); and the LLM settings modal kept the previous provider's API key visible and submittable after switching provider or editing the base URL to another origin.
- **What went wrong / gotcha**: XSS review that stops at `innerHTML`/body markup misses non-body sinks (`<title>`, attributes, `document.write` head sections). And a saved secret is scoped to a specific service origin: a form that preserves it while the destination origin changes silently constructs a credential-confusion request.
- **Correction**: Print documents write a static empty `<title>` and assign user text via the `document.title` DOM property after `close()`. The settings modal clears the key on any provider change and on any parsed-origin change of the base URL (invalid, unparseable edits are ignored), requiring re-entry while leaving unchanged-origin reopens intact.
- **Prevention rule**: Grep every HTML-producing sink — including head/title/attribute strings — when user-controlled data is nearby, and prefer DOM property assignment over string interpolation. Treat provider/base-URL/key as one bound tuple: changing the destination must invalidate the stored secret until a new one is entered.

## L026 — A hostname is not an origin: port and protocol are part of the trust boundary
- **Context**: Round 10 scoped the DeepSeek legacy-model rewrite to the official hostname; round 11 showed that `https://api.deepseek.com:8443` passes a hostname check while being a different service endpoint (a self-hosted compatible gateway on a non-default port), so the app still rewrote a model name the user's endpoint had not retired.
- **What went wrong / gotcha**: Security-scoped comparisons that use `URL.hostname` silently treat every port and both http/https on that host as the same principal. The same trap applies to allow-lists, cookie-domain reasoning and any "is this the official endpoint?" check.
- **Correction**: Compare parsed `URL.origin` (scheme + host + port) against the origin of the curated default URL; keep the try/catch so malformed URLs fail closed by leaving the user's configuration untouched. The smoke now matrix-tests custom host, same-host custom port, plain http, http+port, malformed URL and the official origin.
- **Prevention rule**: Whenever a decision depends on "the official/same service", compare full origins, never hostnames alone, and enumerate port/protocol variants in the test matrix.

## L027 — One piece of guard state needs one owner; legacy caches need a version before claims change
- **Context**: Round 11 found two structural gaps. (1) Company had its own copy of the settings-modal initializer, so opening it there repopulated the key without resetting the Resume module's private `confirmedOrigin` — two initializers, one piece of credential-binding state, and only one of them maintained it. (2) Tightening the Glassdoor prompt changed what new reports guarantee, but old reports sat in the same cache key and were displayed/exported as if the new rules applied.
- **What went wrong / gotcha**: Duplicated initializers drift: the copy looks equivalent but cannot touch module-private state elsewhere. And prompt-level guarantees are not retroactive — cached artifacts produced under the old contract keep the old trust level forever unless the cache records which contract produced it.
- **Correction**: Export the single initializer from the module that owns the guarded state and have every entry point call it. Give the report cache a versioned record (`version`/`unverified`/source flags), migrate legacy values on read to an explicitly unverified state, and make every export path (screen, copy, print) honor that marker.
- **Prevention rule**: For cross-view shared UI, trace every private variable involved and expose one owner function instead of copying the opener. When a generation contract gains a provenance/verifiability guarantee, version the cache and migrate old entries to the weaker trust level, never silently upgrade them.

## L028 — "The model can browse" means a provider-specific server tool, not a generic capability
- **Context**: The user expected the Company Report to fetch Glassdoor itself. A static page cannot call third-party sites (CORS, anti-bot, login walls), but DeepSeek (Nov 2026, `deepseek_web_search` chat tool) and Volcengine Ark (`web_search_options`) now run searches on their own servers behind their OpenAI-compatible chat endpoints.
- **What went wrong / gotcha**: There is no portable "web search" flag. Each provider has its own request field, its own eligibility rules (DeepSeek: one model name + official origin only; Ark: a console-activated component + tool-capable endpoint), and its own citation envelope (`annotations` with nested vs flat `url_citation`). Assuming one shape silently sends an unknown parameter or, worse, skips search while the UI claims it ran.
- **Correction**: Centralize a `webSearchMode(settings)` capability gate in the shared client that returns the exact contract or null, build the body from that result, parse citations defensively for both envelopes, and make the UI state honestly distinguish "search ran", "unsupported provider — offline", and "search returned nothing — labeled general knowledge". Provider output, including citation titles/URLs, still passes through the escape-first Markdown renderer.
- **Prevention rule**: Before wiring a provider "tool" feature, verify the live docs for request shape, model/origin eligibility and response envelope per provider; gate on capability before mutating the request; never let UI copy promise a tool the request did not actually carry.

## L029 — Two render targets need one builder, and every new innerHTML sink reopens the escaping review
- **Context**: The HTML report renders the same content inline (assigned via `innerHTML`) and into a standalone print/PDF window. An early design had separate code paths (page render vs. markdown-prefixed print export), which is exactly how the two views drift and how the legacy warning appeared in one place but not the other.
- **What went wrong / gotcha**: Replacing a textarea (which treats content as text) with `innerHTML` turns every interpolated value into a new HTML sink — model output was already covered by the escape-first renderer, but cover fields like the user-typed company name were new, untrusted and easy to forget. Print documents also cannot load the site stylesheet, so visual parity needs an explicit mirrored stylesheet, not assumed inheritance.
- **Correction**: One `reportDocumentHtml()` function builds cover + callout + rendered body, consumed by both targets; every cover interpolation passes through `esc()`, and a hostile company-name payload is asserted inert in the smoke suite. Print styles live in a named constant keyed to the same class names as the screen CSS.
- **Prevention rule**: When a feature has multiple render surfaces, construct the document once and hand it to every surface. On any new `innerHTML`/`document.write` sink, enumerate every interpolated variable and prove with a payload test that user-controlled ones are escaped, not just the model output.

---

## Template for new entries
### L00N — Short title
- **Context**:
- **What went wrong / gotcha**:
- **Correction**:
- **Prevention rule**:

_No engineering mistakes recorded yet._
