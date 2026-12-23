# CipherSpan

CipherSpan is a privacy-first web app for finding exact duplicate files across your computer and Google Drive. It suggests which copy to keep and why, and leaves every cleanup decision to you.

## Principles

- **Private:** files are hashed in your browser and never uploaded to a CipherSpan server.
- **Intent-aware:** master-copy suggestions come with reasons you can check.
- **You decide:** unwanted copies wait in a staging area. Nothing is deleted automatically.

## Status: Phase 1, project foundation

These principles describe the design. The app does not read, hash or delete any files yet.

| Area | State |
| --- | --- |
| App shell, navigation, responsive layout | Done |
| Overview, Scan Files, Duplicates, Staging and Settings pages | Layout and empty states only |
| Domain types | Done |
| Local folder access and file discovery | Not started |
| Hashing and duplicate matching | Not started |
| Master-copy recommendations | Not started |
| Google sign-in and Google Drive | Not started |
| Saved scan history, staging and cleanup | Not started |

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

When you deploy, configure the host to serve `index.html` for unknown paths, because routing happens in the browser.

## Stack

React, TypeScript, Vite, Tailwind CSS, shadcn/ui conventions on Radix primitives, Lucide icons and React Router. The Instrument Sans font is bundled, so the app makes no third-party font requests.

## Structure

```text
src/
├── components/     UI only, grouped by feature
│   ├── layout/     App shell, sidebar, page header, error pages
│   ├── dashboard/  Overview page
│   ├── scanner/    Scan page and storage source display
│   ├── duplicates/ Duplicates page
│   ├── staging/    Staging page
│   ├── settings/   Settings page
│   └── ui/         Shared primitives
├── hooks/          The UI's only route to app data
├── types/          Domain types shared by every layer
├── lib/            Formatting, routes and class-name helpers
├── core/           Planned: hashing, deduplication, intelligence, staging
├── adapters/       Planned: local, google-drive
└── storage/        Planned: saved scans and manifests
```

Git does not track empty folders, so the planned ones appear in a fresh clone once they contain code.

Code in `core`, `adapters`, `storage` and `types` must not import React or UI code, so that it can run in a Web Worker. ESLint enforces this.
