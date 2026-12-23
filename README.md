# CipherSpan

CipherSpan is a privacy-first web app for finding exact duplicate files across your computer and Google Drive. It suggests which copy to keep and why, and leaves every cleanup decision to you.

## Principles

- **Private:** files are hashed in your browser and never uploaded to a CipherSpan server.
- **Intent-aware:** master-copy suggestions come with reasons you can check.
- **You decide:** unwanted copies wait in a staging area. Nothing is deleted automatically.

## Status: Phase 3, file hashing

You can scan a folder, browse the files found, and calculate MD5 and SHA-256 hashes of their full contents. Everything runs in the browser. The app does not match, recommend or delete files yet.

| Area | State |
| --- | --- |
| App shell, navigation, responsive layout | Done |
| Local folder scanning with progress, cancel and error reporting | Done |
| Scanned files list with search and sorting | Done |
| MD5 and SHA-256 hashing in background workers | Done |
| Duplicate matching | Not started |
| Master-copy recommendations | Not started |
| Google sign-in and Google Drive | Not started |
| Saved scan history, staging and cleanup | Not started |

## Browser support

Scanning uses the File System Access API, so it needs Chrome, Edge or another Chromium-based browser on a computer. Firefox and Safari show a message instead. The page must be served over https or from localhost.

Known limits:

- Chromium refuses to open some folders, such as a whole drive, Windows system folders, and your main user, Desktop and Documents folders. Subfolders of those last three work.
- Links to other files or folders are not listed by Chromium, so they do not appear as skipped. This was checked with symbolic links on Linux, not with Windows junctions.
- File types come from the file extension. Creation dates are not available.
- A file edited after the scan is not hashed until you scan again, because its recorded details are out of date.
- Results, including hashes, are kept in memory and are lost when the page is closed or reloaded.

## Getting started

You need Node.js 22.13 or later (20.19 or later in the 20.x line also works).

```bash
git clone https://github.com/user-Rishabh/CipherSpan.git
cd CipherSpan
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Type-check only |
| `npm run lint` | Run ESLint |
| `npm test` | Run the unit tests |

When you deploy, configure the host to serve `index.html` for unknown paths, because routing happens in the browser.

## Stack

React, TypeScript, Vite, Tailwind CSS, shadcn/ui conventions on Radix primitives, Lucide icons and React Router. The Instrument Sans font is bundled, so the app makes no third-party font requests.

## Structure

```text
src/
├── components/     UI only, grouped by feature
│   ├── layout/     App shell, sidebar, page header, error pages
│   ├── dashboard/  Overview page
│   ├── scanner/    Scan page, progress, results and storage source display
│   ├── duplicates/ Duplicates page
│   ├── staging/    Staging page
│   ├── settings/   Settings page
│   └── ui/         Shared primitives
├── hooks/          The UI's only route to app data
├── types/          Domain types shared by every layer
├── lib/            Formatting, file list and routing helpers
├── core/
│   ├── hashing/    Hashing sessions, worker pool and message protocol
│   └── scanner/    Scan lifecycle, independent of any storage API
├── adapters/
│   └── local/      Browser support, folder access, directory traversal and file opening
├── workers/        Web Worker entry points
└── test/           In-memory file system and workers used by the tests
```

Planned folders are `core/deduplication`, `core/intelligence`, `core/staging`, `adapters/google-drive` and `storage`. Git does not track them until they contain code.

### How a scan works

1. `file-system-support.ts` opens the folder picker and asks for read-only access.
2. `directory-scanner.ts` walks the folder and yields an event for each folder, file and problem.
3. `scan-manager.ts` collects the events, owns the scan state, and publishes it five times a second.
4. `use-local-scanner.ts` connects that state to React.

### How hashing works

1. `hash-manager.ts` runs one session at a time. It confirms file access, tracks totals and publishes progress five times a second.
2. `hash-queue.ts` runs up to four lanes, one fewer than the number of processor cores. Each lane owns one worker and handles one file at a time.
3. Before and after hashing, the queue checks that the file still matches its scan record. If it does not, the file fails instead of getting an unreliable hash.
4. `hash-worker-client.ts` sends the worker a reference to the file, not its bytes. It also detects workers that crash or stop responding.
5. In the worker, `hash-utils.ts` reads the file in chunks and feeds each chunk to both hash functions.
6. When the session ends, the results are added to the scanned files.

The chunk size (4 MB) and the worker limit are set in `hash-utils.ts`. Cancelling terminates the workers, which also frees their memory.

Code in `core`, `adapters`, `storage`, `types` and `workers` must not import React or UI code, so that it can run in a Web Worker. ESLint enforces this.
