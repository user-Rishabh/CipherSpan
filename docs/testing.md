# CipherSpan Testing Guide

CipherSpan uses a three-tier automated test suite—**unit**, **integration**, and **browser end-to-end (E2E)**—backed by deterministic fixtures and GitHub Actions CI.

---

## 1. Testing Architecture

| Tier | Runner | Location | Scope |
| --- | --- | --- | --- |
| **Unit** | Vitest (`unit` project) | `src/**/*.test.ts` (excluding `*.int.test.ts`) | Pure domain logic, deduplication, fingerprint validation, coverage calculations, staging/cleanup rules, storage helpers, and adapter edge cases. |
| **Integration** | Vitest (`integration` project) | `src/**/*.int.test.ts` | Multi-service flows combining scanners, hashing/image workers, `fake-indexeddb`, and mocked Google APIs (`FakeApp`). |
| **Browser E2E** | Playwright (Chromium) | `e2e/*.spec.ts` | Full user-facing workflows in a real Chromium browser against the built production bundle (`dist-e2e/`). |

Configuration files:
- [vite.config.ts](../vite.config.ts) — defines the `unit` (`5,000 ms` default timeout) and `integration` (`15,000 ms` timeout) Vitest projects with `maxWorkers: 2`.
- [playwright.config.ts](../playwright.config.ts) — configures the 5 browser test groups, builds and serves `dist-e2e/` on port `4317`, blocks service workers, and captures screenshots/traces on failure.
- [e2e/groups.ts](../e2e/groups.ts) — maps every `e2e/*.spec.ts` file to a CI group and enforces that no spec file is ungrouped or duplicated.

---

## 2. Prerequisites & Installation

- **Node.js**: Version `22` (see [.nvmrc](../.nvmrc); `package.json` `engines` requires `^22.18.0 || ^24.0.0 || >=26.0.0`).
- **Install dependencies**:
  ```bash
  npm ci
  ```
- **Install Playwright Chromium** (required once for `test:e2e`):
  ```bash
  npx playwright install --no-shell chromium
  ```
  On Linux CI or fresh Linux environments, also install system libraries:
  ```bash
  npx playwright install-deps chromium
  ```

---

## 3. Running Tests Locally

All commands below match the scripts in [package.json](../package.json):

| Command | Purpose |
| --- | --- |
| `npm test` | Run all Vitest unit and integration tests |
| `npm run test:unit` | Run unit tests only (`--project unit`) |
| `npm run test:integration` | Run integration tests only (`--project integration`) |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run test:e2e` | Build `dist-e2e/` and run all Playwright browser tests |
| `npm run test:e2e -- --project=<group>` | Run a single Playwright group (`smoke`, `scanning`, `drive`, `cleanup`, `accounts`) |
| `npm run test:e2e -- e2e/privacy.spec.ts` | Run a single Playwright spec file |
| `npm run test:e2e -- -g "stops when the user says so"` | Run a single Playwright test by title |
| `npm run lint` | Run ESLint across the repository |
| `npm run typecheck` | Run TypeScript checks (`tsc -b`) |
| `npm run build` | Type-check and build production assets to `dist/` |
| `npm run check` | Run `lint`, `typecheck`, `test`, and `build` |

Run everything that GitHub Actions runs:
```bash
npm run check && npm run test:e2e
```

### Browser Test Groups (`e2e/groups.ts`)

| Group | Spec Files | Coverage |
| --- | --- | --- |
| `smoke` | `smoke`, `fixtures` | App boot, guest entry, and test fixture/CI-sync verification |
| `scanning` | `local-scan`, `local-coverage`, `selective-reading` | Local folder scanning, exact duplicates, partial coverage, selective hashing, timeouts/stops |
| `drive` | `similar-images`, `connect-drive`, `drive-coverage` | Similar image results, connecting Google Drive, results persistence, incomplete Drive scans |
| `cleanup` | `review-files`, `local-cleanup`, `drive-cleanup` | Staging, bulk selection, master-copy protection, local/Drive cleanup & revalidation |
| `accounts` | `accounts`, `sign-in`, `privacy` | Account switching, data isolation, activity history, sign-in expiry/errors, privacy guarantees |

---

## 4. Test Fixtures & Fake Google Setup

No real Google credentials, OAuth tokens, or external network requests are used in automated tests:

- **Google OAuth & Drive Mocks (`e2e/fixtures/fake-google.ts`)**: Intercepts Google Identity Services (`accounts.google.com/gsi/client`) and `googleapis.com/drive/v3` requests inside Playwright, providing deterministic fake accounts (`ACCOUNTS.anna`, etc.), metadata-only file listings, and trash operations.
- **Disposable Local Folder (`e2e/fixtures/test-folder.ts`)**: Provides an isolated, in-browser File System Access directory fixture that starts empty in every test and supports real file reads, renames, deletions, and image decoding without touching the host disk.
- **Network Guard (`e2e/fixtures/network-guard.ts`)**: Fails tests if unexpected external network requests are made.
- **Build-time Client ID**: `playwright.config.ts` and `.github/workflows/ci.yml` inject a dummy `VITE_GOOGLE_CLIENT_ID` (`000000000000-e2e.apps.googleusercontent.com` / `000000000000-ci.apps.googleusercontent.com`) so `.env` is never required in CI.

---

## 5. GitHub Actions CI Workflow

[.github/workflows/ci.yml](../.github/workflows/ci.yml) runs on every `pull_request` and `push` to `main`:

1. **`checks` job** (`ubuntu-latest`):
   - Checks out code, sets up Node from `.nvmrc` with `npm` cache, and runs `npm ci`.
   - Runs `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integration`, and `npm run build`.
   - Uploads `ci-logs/` for 7 days if any step fails.
2. **`browser` job** (`ubuntu-latest`, 5-group matrix, `fail-fast: false`):
   - Runs `smoke`, `scanning`, `drive`, `cleanup`, and `accounts` in parallel.
   - Caches `~/.cache/ms-playwright` keyed by OS, architecture, and `@playwright/test` version.
   - Downloads Chromium only on cache miss (`npx playwright install --no-shell chromium`) and installs OS deps (`npx playwright install-deps chromium`).
   - Runs `npm run test:e2e -- --project="$GROUP"`.
   - Uploads `playwright-report/`, `test-results/`, and `ci-logs/` as `browser-<group>-<attempt>` for 7 days on failure.
3. **`browser-result` job**:
   - Depends on `browser` (`if: always()`) and fails unless all 5 matrix jobs succeed, providing a single required status check.

---

## 6. Debugging Failures & Viewing Reports

- **Local Playwright HTML report**:
  ```bash
  npx playwright show-report
  ```
  Failure screenshots and traces are saved in `test-results/` (`screenshot: 'only-on-failure'`, `trace: 'retain-on-failure'`).
- **CI failure artifacts**:
  1. Open the failed GitHub Actions workflow run.
  2. Download `browser-<group>-<attempt>` (or `ci-logs`) under **Artifacts** (retained for 7 days).
  3. Extract the archive and open the report:
     ```bash
     npx playwright show-report playwright-report
     ```

---

## 7. Known Limitations & Manual Testing Requirements

Automated tests do not cover the following real-world browser/OS boundaries, which must be verified manually before release:

- **Real Google OAuth & Live Drive API**: Consent popups, restricted scope approval (`drive.metadata.readonly`, `drive`), token expiration after ~1 hour, and real Google Drive rate limits/shared items.
- **Native OS Folder Picker & Filesystem**: Chromium's native `window.showDirectoryPicker()` dialog, OS-blocked system/user folders (Desktop/Documents/Downloads roots), Windows NTFS junctions/hard links, and real disk permission prompts.
- **Windows Host Antivirus/File Locks**: On some Windows hosts, `npx playwright install --no-shell chromium` may encounter `EPERM` when extracting `.dll` files (`D3DCompiler_47.dll`, `chrome_elf.dll`) into `AppData\Local`; Linux CI (`ubuntu-latest`) is unaffected.
