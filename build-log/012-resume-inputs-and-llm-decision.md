# Build Log 012 — Resume inputs secured, D006 resolved as LLM-based

- Type: process + asset handling (no application code)
- Phase: 4 (Resume Modification, pre-build)

## What changed
- Downloaded three user-supplied inputs into `user-files/` (gitignored):
  - `zx_resume_template.docx` — format template (1.70 MB, valid Word 2007+)
  - `Chen_Zhuoxuan_resume_v9.docx` — reference "good resume" (1.70 MB, valid Word 2007+)
  - `zhuoxuan_bg.md` — personal background, 12.8 KB UTF-8 markdown
- Added `user-files/` to `.gitignore` so personal data can never be committed to the public repository; verified with `git check-ignore`.
- Removed the fictional sample `demos/background.md` (untracked) now that the real background exists.
- D006 updated in `state.md`: Resume Modification must make an LLM call; specific tailoring rules and the tab-4 demo build are explicitly deferred until the current unfinished task completes.

## Why
User confirmed resume tailoring is LLM-driven and provided the three source documents. The repo is public, so PII containment is a hard requirement rather than a preference.

## Files touched
- `.gitignore`, `state.md`, new build log; binary/markdown inputs live only in the ignored `user-files/`.

## Verification
- `file` confirms both .docx are Microsoft Word 2007+ and byte sizes match the upload metadata exactly.
- `git check-ignore user-files/zhuoxuan_bg.md` returns the path; `git status` shows no personal file as trackable.

## Follow-ups
- Re-authenticate `gh` (sandbox dropped stored credentials, per L001/L003) before pushing.
- At tab-4 build: parse .docx (mammoth/docx library or python-docx preprocessing), decide LLM transport (client-side key vs GitHub Action secret), then define tailoring rules with the user using the template + reference resume as exemplars.
- Resume tab must receive JD handoff from New Job Postings via a "Tailor my resume" button (routing contract to be implemented in the app shell).
