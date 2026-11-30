# Knowledge Base

A local-first Electron app for reading documents and asking questions about them. Import files, browse them in a clean reader, and ask questions whose answers are grounded in the imported text with source citations.

No network calls, accounts, or API keys are required. Documents and metadata stay on your machine.

## Features

- **Import documents** with the file picker, the `Cmd/Ctrl+O` shortcut, or drag and drop.
- **Document library sidebar** with format badges, file size, import date, and an empty state.
- **Document viewer** with Markdown rendering (headings, lists, tables, code blocks, links) and a plain-text reader for other formats.
- **Grounded Q&A panel** that ranks passages from your documents and shows the source snippets behind every answer.
- **All-documents or single-document scope**, with an “Ask about this” shortcut from the reader.
- **Local persistence** under Electron’s `userData` folder. Imported files are copied into the app’s data directory so the library survives the original file being moved.
- **Safe Electron defaults**: context isolation, no Node.js in the renderer, a sandboxed preload, and a narrow typed IPC API.

## Supported files

Markdown (`.md`, `.markdown`, `.mdx`), plain text (`.txt`, `.text`, `.log`), JSON, CSV/TSV, HTML, and XML. Files are limited to 10 MB. HTML is converted to readable text for both display and search. PDF, Word, and other binary formats are intentionally rejected rather than silently producing garbage.

## Getting started

```sh
npm install
npm run dev
```

`npm run dev` compiles the main/preload processes and the React renderer, then launches Electron. On Linux, if Electron's `chrome-sandbox` helper is not owned by root with the setuid bit (common in containers), the dev launcher falls back to `--no-sandbox` and prints a warning. That fallback applies to local development only; packaged builds should keep the Chromium sandbox configured correctly.

Other commands:

```sh
npm run check   # TypeScript checks for main, preload, services, and renderer
npm test        # Vitest unit tests for persistence and Q&A
npm run build   # Production build into dist/
```

If Electron cannot open a window on a headless Linux machine, run it with a virtual display (for example `xvfb-run npm run dev`).

## How question answering works

The app deliberately ships with an offline extractive answer engine instead of calling a hosted model:

1. Imported text is split into sentence-sized chunks.
2. A BM25-style index scores chunks against the question’s meaningful terms.
3. Additional signals reward query-term coverage, title matches, exact phrases, and passages containing numbers for quantitative questions.
4. The highest-scoring, non-duplicate passages are returned as the answer, along with document citations and snippets.
5. Questions with no content terms (for example “Summarize this document”) return an overview of the opening passages.

Answers are limited to what is actually in the library. If nothing relevant is found, the app says so and shows the closest matches instead of inventing an answer.

## Data location

The library lives at:

```
<Electron userData>/knowledge-base-data/
├── documents.json   # document metadata
└── files/           # copied source files
```

Use the **Local data** button in the sidebar to open the folder. Removing a document deletes the stored copy and its metadata; your original source file is not touched.

## Project layout

```
src/
├── main/           Electron main process, window, menu, IPC handlers
├── preload/        contextBridge API exposed to the renderer
├── renderer/       React UI, document list, viewer, assistant panel
├── services/       Persistence and extractive Q&A engines
│   ├── persistence.ts
│   └── qa.ts
└── shared/         Types shared across processes
```

## Security notes

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- The renderer can only call the methods exposed in `src/preload/preload.ts`.
- External links are validated to `http`/`https` and opened with the system browser.
- Imported Markdown is rendered as React elements rather than raw HTML, so inline scripts in documents are not executed.
