<div align="center">

<a href="https://cipher-span.vercel.app">
  <img src="assets/cipherspan-hero.svg" alt="CipherSpan — Find duplicates. Keep what matters." width="100%" />
</a>

# CipherSpan

**Find duplicates. Keep what matters.**

A privacy-first web app for identifying exact duplicate files across your computer and Google Drive—with client-side hashing, transparent master-copy recommendations, and user-controlled cleanup.

<p>
  <a href="https://cipher-span.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-cipher--span.vercel.app-71866B?style=for-the-badge" alt="Live Demo" /></a>
  <a href="https://github.com/user-Rishabh/CipherSpan"><img src="https://img.shields.io/badge/GitHub-user--Rishabh%2FCipherSpan-242923?style=for-the-badge&logo=github&logoColor=F7F5EF" alt="GitHub Repository" /></a>
  <img src="https://img.shields.io/badge/Status-Beta-858A80?style=for-the-badge" alt="Beta Status" />
</p>

</div>

---

## Why CipherSpan

Duplicate files accumulate quietly across downloads, project folders, backups, and cloud storage—wasting gigabytes while making it hard to tell which copy is safe to remove.

CipherSpan solves this without uploading your local files to a server. It fingerprints files directly in your browser, compares exact cryptographic hashes and Google Drive metadata, explains which copy looks best to keep, and waits for your explicit approval before anything is touched.

---

## Core Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Local File Scanning</h3>
      <p>Inspect any folder on your computer using the browser's File System Access API. Sizes are compared first so only candidate duplicates are hashed.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Google Drive Integration</h3>
      <p>Connect with read-only metadata access to list My Drive and shared files, compare Drive checksums, and optionally move approved Drive duplicates to Trash.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Exact Duplicate Detection</h3>
      <p>Verifies identical content using SHA-256 locally and SHA-256 / MD5 checksums in Google Drive—never matching by filename or size alone.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Local-to-Drive Comparison</h3>
      <p>Find files that exist both on your computer and in Google Drive, keep your local master copy, and safely Trash redundant cloud copies.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Similar-Content Detection</h3>
      <p>Identifies visually similar local images (JPG, PNG, WebP) side by side for manual comparison—strictly isolated from cleanup actions.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Best Copy Recommendation</h3>
      <p>Scores copies by path, naming signals, and modified dates with clear reasons, paired with <strong>Auto-Select Duplicates</strong> that always preserves one copy.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Safe Review &amp; Cleanup</h3>
      <p>Stage selections, protect individual files, revalidate every file's hash and location right before removal, and review every action in Activity history.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Privacy-First Processing</h3>
      <p>Hashing and image analysis run in local Web Workers. OAuth tokens stay strictly in memory, and browser storage is isolated per account.</p>
    </td>
  </tr>
</table>

---

## How CipherSpan Works

<p align="center">
  <img src="assets/cipherspan-workflow.svg" alt="Connect Storage, Scan Files, Find Matches, Review, Approve Cleanup" width="100%" />
</p>

1. **Connect Storage** — Pick a folder on your computer, sign in to Google Drive, or use both together.
2. **Scan Files** — Compute SHA-256/MD5 hashes locally in background Web Workers and read Drive file metadata.
3. **Find Matches** — Group verified exact duplicates separately from visually similar local pictures.
4. **Review** — Inspect recommendations, override any decision, or use **Auto-Select Duplicates** while preserving one copy per group.
5. **Approve Cleanup** — Confirm your final list; CipherSpan re-verifies every file before removing local copies or moving Drive copies to Trash.

---

## Privacy Architecture

- **Browser-side processing** — Local file contents are read and hashed inside Web Workers on your own device.
- **No file-upload backend** — Raw local files are never uploaded to a CipherSpan server.
- **Direct Google OAuth &amp; Drive API** — Google Drive access happens directly from your browser using read-only metadata scope by default, with in-memory tokens that clear on reload or sign-out.
- **Explicit approval required** — Nothing is deleted automatically. Every cleanup requires confirmation and pre-execution revalidation, and Google Drive cleanup uses Trash rather than permanent deletion.
- **Similarity is never deletion proof** — Visually similar images are shown strictly for comparison and are excluded from staging and cleanup.

---

## Technology

<p align="center">
  <img src="https://img.shields.io/badge/React_19-242923?style=flat-square&logo=react&logoColor=F7F5EF" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-242923?style=flat-square&logo=typescript&logoColor=F7F5EF" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-242923?style=flat-square&logo=vite&logoColor=F7F5EF" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-242923?style=flat-square&logo=tailwindcss&logoColor=F7F5EF" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Radix_UI-242923?style=flat-square" alt="Radix UI" />
  <img src="https://img.shields.io/badge/Three.js-242923?style=flat-square&logo=threedotjs&logoColor=F7F5EF" alt="Three.js" />
  <img src="https://img.shields.io/badge/WebAssembly_(hash--wasm)-71866B?style=flat-square&logo=webassembly&logoColor=F7F5EF" alt="hash-wasm" />
  <img src="https://img.shields.io/badge/Vitest-242923?style=flat-square&logo=vitest&logoColor=F7F5EF" alt="Vitest" />
  <img src="https://img.shields.io/badge/Playwright-242923?style=flat-square&logo=playwright&logoColor=F7F5EF" alt="Playwright" />
  <img src="https://img.shields.io/badge/Vercel-242923?style=flat-square&logo=vercel&logoColor=F7F5EF" alt="Vercel" />
</p>

---

## Project Status

**Beta — Under Active Development.**

- Local folder scanning requires a Chromium-based desktop browser (Chrome, Edge) with the File System Access API.
- Similar-content detection currently supports local JPG, PNG, and WebP images; similar documents and Google Drive visual similarity are not yet implemented.
- Local copies of cross-environment duplicates are preserved while redundant Google Drive copies can be moved to Trash.

---

<div align="center">

**CipherSpan** — *Find duplicates. Keep what matters.*

[Live Demo](https://cipher-span.vercel.app) · [GitHub Repository](https://github.com/user-Rishabh/CipherSpan)

</div>
