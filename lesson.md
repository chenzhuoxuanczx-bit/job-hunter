# lesson.md — Lessons Log

> **Re-read this file in full before writing or changing any code.** Append-only. Each entry follows: Context → What went wrong / gotcha → Correction → Prevention rule.

## L001 — Sandbox has no GitHub credentials by default
- **Context**: Connectivity check at project kickoff.
- **Gotcha**: `git` and HTTPS to github.com work, but `gh` is not installed, `~/.ssh/` does not exist, there is no credential helper, and `GITHUB_TOKEN`/`GH_TOKEN` are unset. Any push fails until the user completes one-time auth.
- **Correction**: Offer (a) an ed25519 SSH keypair whose **public** key the user adds to GitHub, or (b) a PAT stored via git credential over HTTPS.
- **Prevention rule**: Never assume auth persists across sessions. Re-verify credentials before any push; never echo token values into chat or commit them.

---

## Template for new entries
### L00N — Short title
- **Context**:
- **What went wrong / gotcha**:
- **Correction**:
- **Prevention rule**:

_No engineering mistakes recorded yet._
