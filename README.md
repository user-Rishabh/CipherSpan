# CipherSpan

CipherSpan is a privacy-first web app for finding exact duplicate files across your computer and Google Drive. It suggests which copy to keep and why, and leaves every cleanup decision to you.

## Principles

- **Private:** files are hashed in your browser and never uploaded to a CipherSpan server.
- **Intent-aware:** master-copy suggestions come with reasons you can check.
- **You decide:** unwanted copies wait in a staging area. Nothing is deleted automatically.

## Status: Phases 1 to 11, with a redesigned interface

You can scan a folder, find files with exactly the same content, choose which copy to keep, and delete the extra copies you approve. Everything runs in the browser. Nothing is deleted without your explicit confirmation, and every file is checked again just before it is deleted.

You can also find identical files within Google Drive, without scanning a folder on the computer, and plan which copies are redundant. Scans use a read-only permission. If you turn on Drive cleanup, CipherSpan can also move the files you approve to the Google Drive trash. It never deletes Drive files permanently.

Files that are both on this computer and in Google Drive can be found and planned for too. Their Drive copies can be moved to the trash like other Drive files. Copies on the computer are never deleted that way.

**Deleted files may not go to the Recycle Bin, and CipherSpan cannot restore them.** Try it on a copy of a folder first.

| Area | State |
| --- | --- |
| App shell, navigation, responsive layout | Done |
| Local folder scanning with progress, cancel and error reporting | Done |
| Scanned files list with search and sorting | Done |
| MD5 and SHA-256 hashing in background workers | Done |
| Exact duplicate detection in local files | Done |
| Similar images on this computer (JPG, PNG, WebP), found by every scan, for comparison only | Done |
| Similar documents, and similar files in Google Drive | Not started |
| Master-copy recommendations with reasons | Done |
| Google sign-in and Google Drive listing | Done, needs a client ID (see [Google Drive setup](#google-drive-setup)) |
| Duplicate detection and review within Google Drive | Done |
| Matching between Google Drive and this computer, with staging | Done |
| Moving approved Drive copies of files in both places to the trash | Done, needs a second permission |
| Deleting local copies of files that are kept in Google Drive | Not started |
| Moving approved Drive files to the trash, with verification and a report | Done, needs a second permission |
| Staging, saved decisions and plan export | Done |
| Saved scan history | Not started |
| Deleting approved files, with verification and a report | Done |

## Browser support

Scanning uses the File System Access API, so it needs Chrome, Edge or another Chromium-based browser on a computer. Firefox and Safari show a message instead. The page must be served over https or from localhost.

Known limits:

- Chromium refuses to open some folders, such as a whole drive, Windows system folders, and your main user, Desktop, Documents and Downloads folders. Subfolders of those last four work.
- Links to other files or folders are not listed by Chromium, so they do not appear as skipped. This was checked with symbolic links on Linux, not with Windows junctions.
- File types come from the file extension. Creation dates are not available.
- A file edited after the scan is not hashed until you scan again, because its recorded details are out of date.
- Deleting needs a browser that can both rename and delete opened files. CipherSpan checks this and refuses to run otherwise.
- Cleanup works only in the same visit as the scan, because file access ends when the page is closed or reloaded.
- If the browser or computer stops during a deletion, one file can be left with a name that starts with `cipherspan-`. The Activity page then shows which file it was.
- Hard links are separate names for the same data. Browsers do not reveal them, so they are listed as duplicates although removing one frees no space.
- Scan results, hashes and duplicate groups are kept in memory and are lost when the page is closed or reloaded. Staging plans and cleanup records are saved in the browser's IndexedDB, which clearing site data also deletes.
- Recommendations recognise English names only, such as "Copy of" and "Downloads". They judge names, folders and dates, and cannot tell which file is the original.
- Google Drive listing covers My Drive and files shared with you. Shared drives and files in the trash are left out.
- Google Docs, Sheets and Slides, shortcuts, and files without a size or without any checksum from Google are listed but cannot be compared. CipherSpan does not download them or ask for more access to get around this.
- Copies in Google Drive that belong to someone else do not use your storage, but count towards the potential redundant storage. The affected groups say so.
- Drive plans cannot be exported yet.
- Files in the Google Drive trash still use storage until the trash is emptied. Google deletes them permanently after 30 days.
- Only files you own can be moved to the trash. Files in shared drives are always skipped.
- Drive offers no way to make a change depend on an unchanged file. A file edited in the moment between the last check and the request is still moved to the trash, from where it can be restored.
- The Google sign-in and the Drive list are kept in memory. They are lost when the page is closed or reloaded, and after about an hour Google asks you to connect again.
- Two tabs open at once do not see each other's staging changes until they are reloaded.

## Getting started

You need Node.js 22.18 or later in the 22.x line, 24, or 26 and later. `.nvmrc` names the version that the automatic checks use.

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
| `npm test` | Run all unit and integration tests |
| `npm run test:unit` | Run only the unit tests (`*.test.ts`) |
| `npm run test:integration` | Run only the tests of several services together (`*.int.test.ts`) |
| `npm run test:e2e` | Build the app and run all browser tests in Chromium |
| `npm run test:e2e -- --project=cleanup` | Run one group of browser tests |
| `npm run check` | Run lint, type check, `npm test` and the build |

`npm run check && npm run test:e2e` runs everything that GitHub Actions runs.

### Browser tests

They are in `e2e/`, and need Chromium once: `npx playwright install --no-shell chromium`. They use made-up Google accounts, made-up files in Chromium's own storage, and no other network. Each one starts with an empty browser, so they can run in any order and at the same time.

| Group | What it covers |
| --- | --- |
| `smoke` | Whether the app opens, and whether the tools of the tests work |
| `scanning` | Checking a folder, and which files are read |
| `drive` | Similar pictures, connecting Google Drive, and incomplete scans of it |
| `cleanup` | Review Files, and removing files on this computer and in Google Drive |
| `accounts` | Separate accounts, activity, sign-in and privacy |

`e2e/groups.ts` says which file belongs to which group. A new file has to be added there, or no browser test starts. A new group also has to be added to `.github/workflows/ci.yml`.

To run a single file or test: `npm run test:e2e -- e2e/privacy.spec.ts` or `npm run test:e2e -- -g "stops when the user says so"`.

After a failure, `npx playwright show-report` shows screenshots and a trace of every step. GitHub keeps the same for 7 days: open the failed run, download `browser-…` under **Artifacts**, unpack it, and run `npx playwright show-report playwright-report` in that folder.

When you deploy, configure the host to serve `index.html` for unknown paths, because routing happens in the browser.

## Google Drive setup

CipherSpan uses one OAuth client ID that belongs to the application. Whoever runs or deploys the app sets it once. Users never enter a client ID: they click **Connect Google Drive** and sign in with their own Google account.

Without a valid client ID, the Google Drive page shows a configuration error and the rest of the app works as usual.

1. In the [Google Cloud Console](https://console.cloud.google.com/), create or select a project.
2. Under **APIs & Services > Library**, enable the **Google Drive API**.
3. Open **Google Auth Platform** and enter the app name and contact email. Choose the audience **External**, or **Internal** if only your Google Workspace organization will use it.
4. Under **Data Access**, add these two scopes, and no other Drive scope:
   - `https://www.googleapis.com/auth/drive.metadata.readonly`, for scans
   - `https://www.googleapis.com/auth/drive`, for cleanup. Users are asked for it only when they turn on Drive cleanup.
5. While the app is in testing, add each Google account that will sign in under **Audience > Test users**.
6. Under **Clients**, create a client of type **Web application**. Add these **Authorized JavaScript origins**: `http://localhost`, `http://localhost:5173`, and the https address of your deployed site. Leave the redirect URIs empty.
7. Copy `.env.example` to `.env.local` (`.env` also works, and Git ignores both), enter the client ID, and restart `npm run dev`:

   ```bash
   VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   ```

The client ID is public. Never add the client secret: CipherSpan does not use one, and every `VITE_` value ends up in the built files. For a deployed site, set the variable before `npm run build`.

Google classes both scopes as restricted, so an External app needs Google's verification before it is released to the public.

## Stack

React, TypeScript, Vite, Tailwind CSS, shadcn/ui conventions on Radix primitives, Lucide icons and React Router. The 3D illustrations use Three.js with React Three Fiber and Drei. The Instrument Sans font is bundled, so the app makes no third-party font requests. Google's sign-in script is loaded on the sign-in page and the Google Drive pages.

## Pages and routes

All addresses are in `src/lib/routes.ts`.

| Address | Page |
| --- | --- |
| `/` | Landing page, the first page a visitor sees |
| `/sign-in` | Continue with Google, or use local files only |
| `/home`, `/my-computer`, `/google-drive`, `/duplicates`, `/review`, `/remove-duplicates`, `/activity`, `/settings`, `/help` | The app. Without a session, they lead to the sign-in page and back |

The opening of the landing page is a 3D scene that follows the scroll position. Its files, chapters and arrangements are plain data in `src/components/landing/story/story-data.ts`. With reduced motion, each chapter is a still picture. The old address `/welcome` leads to `/`.

To keep the animation smooth, `scene-canvas.tsx` prepares all materials and textures before a scene is shown, draws fewer pixels on slow computers, and stops while a scene is off screen. Values that change on every frame stay out of React state and reuse their buffers.

Google says who signed in, and that answer stays in memory only. After a reload, a Google user signs in again and returns to the same page. See [How users are kept apart](#how-users-are-kept-apart).

### Words in the interface

The interface avoids technical words. The code, the saved data and this README keep them. SHA-256, MD5, checksums and IDs appear only inside **Technical details**, which start closed.

| In the code and here | In the interface |
| --- | --- |
| Hashing | Checking file contents |
| Duplicate detection | Find duplicate files |
| Hashing, detection and the picture check together | One check that starts when a folder is chosen (`src/lib/find-duplicates.ts`): finding files, looking inside them, comparing them, then the answer. Comparing means exact copies first, then pictures that look alike. My Computer and Google Drive show one screen at a time: choose or connect, wait, result. The Drive check has no step that looks inside files |
| Cross-environment matching | Compare Local & Drive |
| Staging area, staging page, Smart Review | Review Files |
| Staged | Selected, Remove |
| Excluded file, excluded group | Keep, Keep All Copies |
| Retained file, master copy | Keep, You keep |
| Master Intelligence | Best Copy Recommendations, under More options in Review Files |
| Similar, unverified pair of pictures | Similar, Maybe similar |
| Cleanup | Remove Duplicates |
| Cleanup history | Activity |
| Unverified match | Match not confirmed |

Home shows one next step at a time. `src/lib/journey.ts` works it out from the four steps: connect, find, review, free up. New users see a short introduction that they can skip. `localStorage` remembers only that it was shown. The same content is on `/help`.

### Design

Colours, radii and shadows are defined once in `src/index.css`. The whole app is dark. `--primary` (#9CCF8B) marks things, and `--primary-strong` is a brighter step of it for text and buttons. Panels show their height by light on the upper edge.

The 3D scene is in `src/components/three` and is loaded separately. It pauses when it is out of view and stands still if the user prefers reduced motion. Without WebGL, with data saving on, or while it loads, a drawing of the same scene is shown.

## Structure

```text
src/
├── components/     UI only, grouped by feature
│   ├── layout/     App shell, sidebar, top bar, section tabs, error pages
│   ├── sign-in/    Sign-in page
│   ├── landing/    Landing page with its scroll-driven 3D story
│   ├── three/      What all 3D scenes share, and the sign-in illustration
│   ├── intelligence/ Best Copy Recommendations page
│   ├── dashboard/  Home page
│   ├── scanner/    Scan page, progress, results and storage source display
│   ├── duplicates/ Duplicates page with everything that was found, and groups of the same file
│   ├── similar/    Lines for similar pictures under Duplicates, side-by-side view, files not checked
│   ├── review/     Review page: totals, list, selection bar, previews
│   ├── staging/    Groups and copies in the review, plan export
│   ├── cleanup/    Remove Duplicates page, confirmation, progress and report
│   ├── drive/      Google Drive connection and file list
│   ├── cross-environment/ Files in both places: comparison and staging
│   ├── drive-cleanup/ Drive cleanup permission, list, confirmation, progress and report
│   ├── help/       Introduction, help page and their pictures
│   ├── settings/   Settings page
│   └── ui/         Shared primitives
├── hooks/          The UI's only route to app data
├── types/          Domain types shared by every layer
├── lib/            Formatting, file list and routing helpers
├── core/
│   ├── cleanup/    Cleanup plan, verification, deletion and report
│   ├── deduplication/ Matching, grouping and storage calculations
│   ├── intelligence/ Rules and scoring for recommendations
│   ├── drive/      Drive scan lifecycle, file index and duplicate detection
│   ├── cross-environment/ Matching of local files with Drive files
│   ├── drive-cleanup/ Plan, verification, moving to the trash and report
│   ├── similarity/ Similar images: header check, fingerprints, comparison and worker pool
│   ├── staging/    Plans, validation rules, totals and the manifest
│   ├── hashing/    Hashing sessions, worker pool and message protocol
│   └── scanner/    Scan lifecycle, independent of any storage API
├── adapters/
│   ├── google-drive/ Google sign-in, API client, pagination, metadata and the trash request
│   └── local/      Browser support, folder access, directory traversal, file opening and deletion
├── storage/        IndexedDB storage for staging plans and cleanup records
├── workers/        Web Worker entry points
└── test/           In-memory file system, disk, workers and Google responses used by the tests
```

### How a scan works

1. `file-system-support.ts` opens the folder picker and asks for read-only access.
2. `directory-scanner.ts` walks the folder and yields an event for each folder, file and problem.
3. `scan-manager.ts` collects the events, owns the scan state, and publishes it five times a second.
4. `use-local-scanner.ts` connects that state to React.

### How hashing works

Listing a folder already gives the size of every file, and files of different sizes can't be the same. `reading-plan.ts` therefore picks the files to read: those whose size another file in the folder has, those whose size a listed Google Drive file has, those without a known size, and all JPG, PNG and WebP pictures, which the similarity check needs. All others get the status `unique-size`. It means "can't have an exact copy in this folder", not "checked", and says nothing about other places. Such files have no hash, so they can't be in a group or a cleanup.

If Google Drive is scanned after the folder, `compare-with-drive.ts` reads the files that are missing when the user selects Compare Local & Drive. It has its own progress and Stop button. Exact results are worked out again from the longer list and are the same, because the added files have a size of their own. Similar pictures and choices stay. Files that were stopped or failed appear under "Match not confirmed". It doesn't run during a cleanup, and stops if one starts.

1. `hash-manager.ts` runs one session at a time. It confirms file access, tracks totals and publishes progress five times a second.
2. `hash-queue.ts` runs up to four lanes, one fewer than the number of processor cores. Each lane owns one worker and handles one file at a time.
3. Before and after hashing, the queue checks that the file still matches its scan record. If it does not, the file fails instead of getting an unreliable hash.
4. `hash-worker-client.ts` sends the worker a reference to the file, not its bytes. It also detects workers that crash or stop responding. A file that delivers no data for three minutes, such as one that is only stored online, is given up and listed with that reason. Browsers don't tell which files are stored online.
5. In the worker, `hash-utils.ts` reads the file in chunks and feeds each chunk to both hash functions.
6. When the session ends, the results are added to the scanned files.

The chunk size (4 MB) and the worker limit are set in `hash-utils.ts`. Cancelling terminates the workers, which also frees their memory.

### How duplicates are found

1. `duplicate-matcher.ts` keeps only files that finished hashing and have a valid SHA-256 hash and size. It groups them by exact size, then by SHA-256.
2. `duplicate-grouper.ts` turns each match of two or more files into a group. MD5 is a cross-check only: if it disagrees, the group is flagged and counts as no recoverable space.
3. `storage-calculator.ts` works out the potential recovery of a group as (number of files - 1) x file size, because one copy is kept.
4. `duplicate-detector.ts` runs these steps and holds the result. A result belongs to the exact files it compared, so new hashes or a new scan make it outdated and it is no longer shown.

File names, types, locations and dates are never used to decide whether files match.

### How staging works

1. A finished detection creates a plan for that scan. It copies file details, but no file handles or contents.
2. `staging-manager.ts` records the user's decisions. It has no access to files, so it cannot change them.
3. `staging-validator.ts` derives each group's status from the group and its decision: unreviewed, under review, ready, staged, excluded or needs attention. The status is never stored, so an invalid group cannot remain staged.
4. Every change to a staged group is checked again before it is saved. If it isn't valid, nothing changes.
5. `indexed-db-staging-store.ts` saves plans per scan. A later scan starts a new plan, and earlier decisions can be reused on request for groups with the same content and paths. Reused groups have to be staged again.

`cipherspan-staging.json` is a cleanup plan, not permission to delete. It has a schema version, and `authorizesDeletion` is always `false`. It lists the size, SHA-256 and MD5 of every file so that a later step can check them again. Removal candidates appear only for staged groups. `manifest-validator.ts` checks the file before it is downloaded.

### How Smart Review works

`/duplicates` shows everything that was found, in one list and only to look at: exact copies of this computer and of Google Drive, then pictures that look alike. `/review` comes after it and lists only exact copies, because only those can be removed. It shows the groups of this computer and of Google Drive together. Each group still belongs to its own plan, with its own database, and files in both places have a page of their own. The rules are in `src/core/staging/smart-review.ts`.

1. One tick for each file stages its extra copies (`stageGroup`). The copy to keep is the one the user chose, or the suggestion where the confidence is high or medium. Otherwise the tick opens the group, so that the user chooses.
2. **Select All Extra Copies** does the same for all groups in one database transaction (`stageAllEligible`). It never marks the copy to keep, files the user took out, files of other people, files of this computer in a comparison with Drive, files removed since the scan, or a Drive file at the same place as a local one, which could be its synced twin. Groups that need a choice, unverified groups and groups the user keeps are left out.
3. Inside a group, every copy has **Keep** and **Remove** (`setFileStaged`). At least one copy always stays. Which copy is stored as the retained one follows from that.
4. A group whose files are used by another plan is left out, and the user is told.
5. Unticking a group excludes it, so a later bulk action doesn't select it again. **Clear** only withdraws the selection.
6. Bulk actions work only on files that were scanned during this visit.
7. Staging is still not an approval. `/remove-duplicates` lists what is staged, for both places on one page. The button there only opens the confirmation, which names every file and needs its own tick. Each place is confirmed separately, and each file is checked just before it goes.

**Previews.** Local pictures, PDFs, video, audio and plain text are shown from the file on disk. The app sets the type itself, so a web page with a changed name can't run. SVG and HTML are never shown. Text is read up to 64 KB, thumbnails are made for pictures up to 25 MB, and nothing is uploaded or saved.

For Google Drive, the listing asks for `thumbnailLink`. Google sends it only to apps that may read file contents, and the permission for scans, `drive.metadata.readonly`, doesn't allow that. So most Drive files show an icon and a link that opens them in Google Drive. The wider permission for cleanup is deliberately not used for pictures.

### How similar images are found

This runs in every folder scan, after the exact comparison. If it is stopped or fails, the exact duplicates are still there. The pictures are listed under Duplicates, where nothing can be selected. The review and removal pages never get them.

It is a separate service in `src/core/similarity`. It uses the hashes of the exact comparison only to treat exact copies as one picture. ESLint rules and a test make sure that it imports nothing that stages or removes files, and that staging, cleanup and the exact comparison don't import it.

1. `image-header.ts` reads the type and dimensions from the first bytes. Files over 100 MB or 64 megapixels, moving pictures and files that are something else are refused before they are decoded.
2. A worker decodes the picture with the browser's own decoder, applies its orientation and scales it to 192 x 192 points. `image-worker-pool.ts` runs up to three workers with one picture each, replaces a worker that crashes or takes longer than 60 seconds, and ends all of them when the user selects Stop.
3. `image-fingerprint.ts` computes a perceptual hash (pHash) and a difference hash (dHash) of 64 bits each. Pictures of almost one colour are left out.
4. `image-matcher.ts` picks candidates: pictures of a similar shape with at most 10 different bits in one hash, or 36 in both together.
5. `image-compare.ts` looks at each candidate pair in small squares, much like SSIM without its brightness part. Squares without detail hardly count, so slides with the same empty background are not called similar. It also searches for crops, and reports the changed area, brightness and colours.
6. From a likeness of 0.80 a pair is similar. From 0.60 it is unverified. Each picture is compared with the largest one of its set itself, so there are no chains.

The limits were set with 1,000 photos: of 499,500 pairs of different photos, none reached 0.55. Turned (by the picture itself, not by its orientation flag) and mirrored pictures are not found. Of pictures cut by 10% in width and height, 97% were found, but only 40% of those cut by 20%, and hardly any with 20% cut off one side.

The database `cipherspan-similar/<owner>` holds fingerprints and the choices "keep both" and "not similar". Both refer to the SHA-256 of the content, so they survive a rename. No picture, file name or location is saved.

### How recommendations work

Content, size and SHA-256 are the same for every copy, so they are a condition for giving advice and not part of the score. Each file gets at most one result per category:

| Category | Points |
| --- | --- |
| Name | -3 for a copy name such as "trip (1)" or "Copy of trip", or a backup or temporary file type; -1 for a name that says little, such as "IMG_1234" |
| Folder | +1 for a named folder; -2 for download, temporary, trash or backup folders; -1 for archive folders; 0 for the scanned folder itself and places such as Desktop |
| Date | +1 for the one file with the earliest modified date, if every copy has a date |

The file with the highest score is recommended. Its lead over the next file sets the confidence: 4 or more is high, 2 or 3 is medium, 1 is low. One category can make a difference of at most 3, so high confidence always needs two kinds of evidence to agree. If another copy does better in any category, that is shown as a caution and the confidence drops one level. If the best files are tied, nothing is recommended.

The rules are in `evidence-rules.ts` and the scoring is in `master-recommender.ts`. Recommendations are recalculated whenever a plan is created or opened. They never change a decision: a copy is selected only when the user picks it or accepts the recommendation, and the group still has to be staged separately.

### How cleanup works

1. `cleanup-plan.ts` lists the candidates of staged groups, matched to the files and handles of the current scan. A saved plan or an exported file alone cannot be used.
2. The page lists what is staged, and the user confirms the exact list in a dialog. Neither staging nor a recommendation counts as approval, and an approval lapses when the group is staged again.
3. `cleanup-manager.ts` works through the approved files one at a time. The audit record is saved before a file is touched. If it cannot be saved, nothing is deleted.
4. `cleanup-executor.ts` verifies each file: it must be where it was scanned, still approved and not the kept copy. The kept copy and the file are both read completely, and both must match the recorded size and SHA-256. Any doubt means that the file is skipped.
5. The file is renamed first, and the kept copy is looked up again. A junction or link can make one file on disk appear at two paths, with equal hashes and handles that the browser calls different. If the kept copy disappears with the rename, they were the same file, and the name is given back.
6. Only then is the file deleted, and its absence confirmed.

Cancelling takes effect between steps and never interrupts a rename or a deletion.

### How Google Drive listing works

1. `google-auth.ts` asks Google for an access token in a popup, with permission to read file details only. The token stays in a private field in memory. It is never stored or logged, and it is sent only to Google.
2. `drive-client.ts` makes read requests only. It waits and tries again up to five times when Google limits requests or the network fails.
3. `drive-source.ts` requests files 1,000 at a time, without the trash, until Google reports no further page.
4. `drive-metadata.ts` checks each entry and puts it in one of four classes: supported binary file, Google Workspace file, file without usable checksums, or unsupported type. A supported file needs a size and at least one checksum, MD5 or SHA-256, from Google. Nothing is downloaded or exported.
5. `drive-scan-manager.ts` owns the scan state, and `drive-index.ts` removes repeated entries and works out folder paths. If a scan is cancelled or fails, the files found so far stay visible. The result uses the same `FileNode` model as local files, with the source `google-drive`, and is kept in memory like a local scan.

MD5 and SHA-256 values are stored under the name of their algorithm, and a value in the wrong place or format is dropped. They are never compared with each other.

Disconnecting withdraws CipherSpan's access at Google and clears the list. Saved Drive plans stay in the browser until you delete them.

### How duplicates in Google Drive are found

1. `drive-duplicates.ts` groups the listed files by size, then by checksum. SHA-256 is used where every file of a group has one. A file for which Google gives only an MD5 is matched by MD5.
2. Every file ends up in one of three classes. **Verified fingerprint match** means the same size and the same checksum of the same algorithm. **Not a duplicate** means it differs from every other file. **Unable to verify** covers everything else: Workspace files, missing sizes or checksums, files that have no algorithm in common, and checksums that contradict each other.
3. The potential redundant storage of a group is (number of files - 1) x file size. It is reported apart from the size of files that were moved to the trash.
4. The groups go to a staging plan of their own, with the same rules and recommendations as local plans. Drive plans use a separate IndexedDB database, `cipherspan-drive`, which the cleanup of local files never reads. They hold file details, Drive file IDs and links, and the account's email address, but never the sign-in.

### How files in both places are found

1. `cross-matcher.ts` gets the finished lists of a local scan and a Drive scan. It works on their details only, so it cannot read, upload, download or change a file, and it sends no request.
2. Files are grouped by exact size, then by a checksum of the full content: SHA-256 with SHA-256. If Google gives no SHA-256 for a file, it is matched by MD5, which local files always have too. It shares the checksum rules with the Drive detection, so an MD5 is never compared with a SHA-256.
3. Groups are kept apart as in both places, only on this computer, or only in Google Drive. A file is **unverified** if the other side has a file of the same size but there is no checksum that could confirm a match. A size that the other side doesn't have rules out a match without a checksum.
4. Files on this computer that have the size of a Drive file are always read before the comparison, also if Google gives no checksum for it. If the Drive scan was incomplete, or a Drive file has no size, the page says that there may be more matches.
5. A result belongs to exactly two lists. A new scan, new hashes or a deletion on this computer clears it. Moving Drive files to the trash doesn't, because the running cleanup still needs it. Its ID comes from the two scans, so repeating a comparison updates the same plan.
6. Groups in both places go to a staging plan of their own, in the IndexedDB database `cipherspan-cross/<owner>`. The cleanup of local files never reads it.
7. `staging-conflicts.ts` compares the three kinds of plans before a group is staged. A file can be proposed for removal by one plan only, and never while another plan keeps it. Otherwise two plans could together remove every copy.

If the scanned folder is synced with Google Drive, a local copy and its Drive copy are one file. Checksums cannot reveal that, so the app shows a warning.

### How users are kept apart

1. **Identity.** `about.user.permissionId` from the Drive API is the ID of an account. It stays the same when the email address changes. `src/lib/owner.ts` holds it in memory and never reads it from storage, an address or a form. Without this ID, the sign-in fails.
2. **Storage.** Each owner has IndexedDB databases of their own, for example `cipherspan/google:<ID>`. `Database.begin` takes the owner itself and fails if there is none, so no query can reach or forget another user. Every record is also stamped with its owner, and the stores check it on each read, write and deletion.
3. **Sign-out.** Memory is cleared at once, and then the page is replaced. Other tabs of the same user sign out too. A copy of the page that the Back button brings back is loaded again.
4. **Another account.** `admitAccount` in `src/hooks/account.ts` decides before anything in the app learns that an account is connected. If someone else was signed in, the whole page goes first and the new user signs in on a fresh one. A running cleanup blocks the change.
5. **Late answers.** The managers count owners, so records that were requested for an earlier user are dropped.
6. **Exports.** `src/lib/report-export.ts` compares the owner of the record with the signed-in user before it creates a JSON or CSV file.
7. **Without an account.** A random ID stands for the tab. Its records are deleted on sign-out, or by the next visit after the tab was closed. If the user connects Google Drive in the same tab, they move to that account.

Records from versions before 0.15.0 have no owner. They are shown to nobody and can be deleted in Settings.

This keeps users apart within the app. It is not encryption: someone with access to the same browser profile and its developer tools can read what is stored there. Shared computers need separate browser or operating system profiles.

### How Google Drive cleanup works

1. Cleanup has a sign-in of its own, with its own token in memory. It is requested when the user turns on Drive cleanup and only for the account that was scanned. Scans keep using the read-only token.
2. `drive-cleanup-plan.ts` offers candidates of staged groups, from the Google Drive plan and from the plan for both places, that a comparison of the current visit confirms. Only Drive files can be candidates, and a file that another staged plan keeps is not offered. A saved plan alone is not enough. The user selects files and confirms the exact list, and an approval lapses when the group is staged again.
3. `drive-cleanup-manager.ts` works on up to three groups at once, one file at a time in each. The audit record is saved before a file is touched. Only one tab can run a cleanup.
4. `drive-cleanup-executor.ts` reads the latest details of the master copy and then of the file. Both must exist outside the trash with the recorded size and checksum. The file must belong to the user, must not be in a shared drive, and Google must allow the user to trash it. Otherwise it is skipped.
   If the copy to keep is on this computer, `local-master-verifier.ts` reads the complete file, compares its hash, and looks at it once more right before the request. It has read access only. The final confirmation then also asks the user to confirm that the folder isn't synced with Google Drive.
5. `drive-trash.ts` sends `files.update` with `trashed: true` for that file ID. It is the only code that changes anything in Drive, and it cannot delete permanently.
6. A request is never simply repeated. After a rate limit or a lost answer, the state of the file is read first. If the file is not in the trash, all checks run again before another attempt, three at most. If the state cannot be read, the result is reported as unknown.

Turning cleanup off forgets its token. Google can only withdraw all permissions of an app together, so the permission itself ends when Google Drive is disconnected.

Drive files are identified by their Drive file ID, because one Drive folder can hold several files with the same name. When Drive is scanned again, earlier decisions can be reused for groups with the same content and file IDs.

Code in `core`, `adapters`, `storage`, `types` and `workers` must not import React or UI code, so that it can run in a Web Worker. ESLint enforces this.
