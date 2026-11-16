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

---

## Template for new entries
### L00N — Short title
- **Context**:
- **What went wrong / gotcha**:
- **Correction**:
- **Prevention rule**:

_No engineering mistakes recorded yet._
