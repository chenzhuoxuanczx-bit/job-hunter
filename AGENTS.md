# AGENTS.md — Job Hunter · Agent Operating Manual

> **Read this file in full at the START of every user message/task, before any tool call.** This is the standing operating contract for the repo. If a live user instruction conflicts with it, follow the user for that task and propose updating this file so the new rule sticks.

## 1. Project at a glance
- **Job Hunter**: a single-page personal job-application workbench, shipped as **one live static page deployed on GitHub Pages** (no server, no backend).
- Five tabs, built strictly **one at a time**, in this order:
  1. Summary (dashboard)
  2. New Job Postings
  3. Application History
  4. Resume Modification
  5. Company Report Generator
- Current phase/checklist/decisions live in `state.md`. Mistakes that must never be repeated live in `lesson.md`. Change history lives in `build-log/`.

## 2. Communication rules
- Be concise: answer/result first, minimum supporting detail after. No preamble, no narration of tool calls.
- **Clarify, never assume**, when a choice is ambiguous, irreversible, or affects stored data. One focused question beats a wrong guess.
- **Dare to challenge the user** when a request is wrong, contradicts `state.md`/`lesson.md`, or has a clearly better alternative. Give the recommendation with reasoning, then execute the user's final decision.
- Match the session's working language; keep technical terms in English.
- **Visual progress reports**: whenever reporting project/current progress, present it visually and scannably — use ASCII progress bars (`█████░░░ 70%`, one consistent 10-block scale), a small fixed set of emojis as status markers (✅ done · 🚧 in progress · 🔜 not started · ⚠️ needs attention · 🔗 git/remote), and compact tables. Keep emoji use restrained (one per row/section, never in code or file paths); always ground every bar and claim in `state.md`/git facts, never invent percentages.

## 3. Mandatory workflow for every task
1. Read `AGENTS.md`, then `state.md` and `lesson.md`, **before** writing or changing any code.
2. State the plan briefly; surface risks, disagreements, and cheaper alternatives up front.
3. Execute the smallest coherent change and **verify it actually works** (run/open/test) before claiming done.
4. **Build log (non-negotiable)**: every code change, new script, config change, or file move gets a new entry `build-log/NNN-kebab-title.md` using the next sequential number (no dates in filenames). Record: what changed, why, files touched, how verified, follow-ups.
5. **state.md**: update at every stage transition — checklist status, key decisions (dated), and results. It must always describe current truth.
6. **lesson.md**: append a lesson whenever a mistake is caught, a correction is made, or a non-obvious gotcha appears. Re-read it before building new code or changing existing code.
7. Commit when a unit of work is complete and verified, following the git rules below.

## 4. Context engineering
- Protect the context window: open only files relevant to the current task; read specific sections instead of whole large files.
- Durable knowledge belongs in the three docs, not chat memory: decisions → `state.md`; mistakes → `lesson.md`; change history → `build-log/`.
- Delegate self-contained work to **sub-agents** with a written spec, exact file paths, and only the context the task needs (e.g. building an isolated component, refactoring a module, researching a library, reviewing a diff). Require file-based or structured-summary output, then verify the result yourself.
- Never delegate: decisions requiring user input, git push/deploy actions, or edits to this manual.

## 5. Engineering constraints
- Static site only (HTML/CSS/JS), GitHub Pages compatible; no server build required to preview. Any new dependency needs justification and a `state.md` decision entry.
- User data lives in the browser (`localStorage`) unless the user explicitly approves another store. Never commit secrets, API keys, or tokens.
- Accessibility and responsive layout are part of "done": semantic HTML, keyboard-reachable controls, usable at mobile width.
- **Definition of done per component**: works in local preview · data persists across reload · build-log entry written · state.md checklist updated · committed.

## 6. Git & deploy
- Conventional Commits: `feat|fix|refactor|chore|docs|test(scope): subject`.
- Never push, force-push, open a PR, or deploy without explicit user confirmation. Never force-push the default branch.
- The sandbox ships without GitHub credentials; pushing needs one-time user setup (SSH key or PAT — see `lesson.md` L001). Re-check auth in every new session; assume nothing persists.
