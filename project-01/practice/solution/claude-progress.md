# claude-progress.md -- Session Log

## Project 01: Baseline vs Minimal Harness

## Initial State

- Practice scaffold only: configuration and harness copied from baseline; no application source or sample data copied.
- All four features were `not-started`; evidence and verification timestamps were empty.
- Dependencies were installed during the first `init.sh` run.
- Baseline confirmed failing as expected: `tsc` reported `TS18003: No inputs were found` because no `src/` existed.

## Session 1 -- 2026-12-01

- Goal: build the Electron knowledge base from scratch and pass the four Project 01 acceptance features.
- Work completed:
  - Added shared types and IPC channel constants in `src/shared/types.ts`.
  - Added `PersistenceService` (atomic JSON/text writes, data-directory bootstrap).
  - Added `DocumentService` (import validation, list/get/delete, status updates).
  - Added `IndexingService` (paragraph-aware ~500-character chunk packing, per-document status, index metadata).
  - Added `QaService` (keyword retrieval, grounded answers, citations, confidence 0.85/0.30, persisted history).
  - Added main process wiring (`src/main/main.ts`, `src/main/ipc-handlers.ts`) and typed preload bridge.
  - Added React renderer: header, document sidebar with empty state/import, document detail, answer panel with citations/history, question bar, status bar, dark theme.
  - Added `tests/services.test.ts` and `vitest.config.ts`.
  - Added env-gated smoke mode to `main.ts` (`KB_SMOKE_TEST`, `KB_SMOKE_FLOW`, `KB_SMOKE_USER_DATA`, `KB_SMOKE_SCREENSHOT`) and a container-safe sandbox fallback in `scripts/dev.js`.
- Commands and results:
  - `bash init.sh` -> failed at type check with `TS18003` (expected baseline).
  - `npm run check` -> pass (main/preload/services and renderer).
  - `npm test` -> pass, 8/8 tests.
  - `npm run build` -> pass; `dist/main`, `dist/preload`, `dist/services`, `dist/shared`, `dist/renderer` produced.
  - `KB_SMOKE_TEST=1 KB_SMOKE_FLOW=1 KB_SMOKE_USER_DATA=/tmp/opencode/kb-smoke-final KB_SMOKE_SCREENSHOT=/tmp/opencode/kb-smoke-final.png npx electron . --no-sandbox` -> pass.
  - `KB_SMOKE_TEST=1 KB_SMOKE_USER_DATA=/tmp/opencode/kb-dev-smoke npm run dev` -> pass; dev script detected unusable setuid sandbox and used `--no-sandbox`.
- UI verification and evidence:
  - Window: visible, title "Knowledge Base", preload loaded, app shell mounted.
  - Empty state: "No documents yet. Import a .txt or .md file…" with 0 documents.
  - Import: UI file input imported `smoke-notes.md`; sidebar updated to "smoke-notes Indexed · 1 chunk".
  - Index: header "Index all" produced status `ready` and indexed count 1.
  - Q&A: question panel submitted "What does the preload script do?"; answer rendered with 85% confidence, 1 citation, and 1 history item.
  - Data directory: `<userData>/knowledge-base-data` existed with `chunks/`, `content/`, `index/`, `documents-meta.json`, `qa-history.json`; path shown in the status bar.
  - Restart check with the same smoke profile restored 1 ready document and the persisted `qa-history.json` record.
  - Screenshot: `/tmp/opencode/kb-smoke-final.png`.
- Decisions:
  - Keep imports relative so compiled CommonJS main/preload run without a path-rewriting step.
  - Use `sandbox: false` only in the preload's webPreferences because the preload requires shared IPC constants; `contextIsolation` and `nodeIntegration: false` still isolate the renderer.
  - Pack short paragraphs into ~500-character chunks rather than emitting one chunk per paragraph.
  - Keep Q&A fully local and deterministic (keyword scoring), matching the stated no-LLM constraint.
- Issues / blockers:
  - Electron aborts in this container when `chrome-sandbox` is not root-owned/setuid. Resolved for development by detecting the condition in `scripts/dev.js` and appending `--no-sandbox`; production users with a correctly configured sandbox keep it.
  - None remaining.
- Next steps:
  - Broader product work outside Project 01 (richer file formats, semantic retrieval, Q&A streaming) if a later project requires it.
  - Keep `feature_list.json` as the source of truth; all four features are `pass` with evidence.
