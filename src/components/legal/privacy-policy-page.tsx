import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'

import { Brand } from '@/components/layout/brand-mark'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ROUTES } from '@/lib/routes'

const SECTIONS = [
  { id: 'overview', title: '1. Overview & Architecture' },
  { id: 'information', title: '2. Information Accessed and Processed' },
  { id: 'local-files', title: '3. Local File Access & Client-Side Processing' },
  { id: 'google-drive', title: '4. Google Drive Permissions & API Access' },
  { id: 'storage', title: '5. Browser Storage & Retention' },
  { id: 'third-party', title: '6. Third-Party Services & Analytics' },
  { id: 'security', title: '7. Security Measures & Limitations' },
  { id: 'rights', title: '8. Your Controls & Data Deletion' },
  { id: 'children', title: "9. Children's Privacy" },
  { id: 'updates-contact', title: '10. Policy Updates & Contact' },
] as const

export function PrivacyPolicyPage() {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <title>Privacy Policy | CipherSpan</title>

      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-5xl items-center justify-between gap-4 px-4 sm:px-8">
          <Link
            to={ROUTES.landing}
            className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Brand />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="outline">
              <Link to={ROUTES.landing}>
                <ArrowLeft aria-hidden />
                Back to CipherSpan
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8 sm:py-14">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-sheet">
            <ShieldCheck className="size-3.5 text-primary-strong" aria-hidden />
            Effective Date: January 1, 2027
          </div>
          <h1 className="mt-4 text-[1.875rem] leading-tight font-semibold tracking-[-0.025em] sm:text-[2.25rem]">
            CipherSpan Privacy Policy
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            This Privacy Policy explains how CipherSpan (
            <a
              href="https://cipher-span.vercel.app/"
              className="font-medium text-primary-strong underline-offset-4 hover:underline"
            >
              https://cipher-span.vercel.app/
            </a>
            ) accesses, processes, and stores information when you scan local folders or connect
            your Google Drive account.
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
          <nav
            aria-label="Privacy policy sections"
            className="rounded-xl border border-border bg-card p-4 shadow-sheet lg:sticky lg:top-22"
          >
            <p className="px-2 text-xs font-semibold tracking-[0.06em] text-subtle uppercase">
              Contents
            </p>
            <ul className="mt-2.5 space-y-1 text-sm">
              {SECTIONS.map(({ id, title }) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="block rounded-md px-2 py-1.5 text-muted-foreground transition-colors outline-none hover:bg-surface-warm hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <Card className="divide-y divide-border p-6 sm:p-8">
            <section id="overview" className="scroll-mt-24 pb-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                1. Overview &amp; Architecture
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                CipherSpan is a client-side web application hosted as static files on Vercel.
                CipherSpan does not operate a backend server to receive, store, or process your
                files, file hashes, or Google OAuth access tokens. All duplicate detection, image
                comparison, and cleanup planning run directly in your browser.
              </p>
            </section>

            <section id="information" className="scroll-mt-24 py-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                2. Information Accessed and Processed
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                <li>
                  <strong className="font-medium text-foreground">Local file metadata &amp; hashes:</strong>{' '}
                  file names, relative folder paths, sizes, last-modified timestamps, MIME types, and
                  cryptographic digests (MD5 and SHA-256) computed locally in browser Web Workers.
                </li>
                <li>
                  <strong className="font-medium text-foreground">Similar-image comparison data:</strong>{' '}
                  for supported image formats on your computer, perceptual comparison sketches and
                  dimensions derived locally in a Web Worker.
                </li>
                <li>
                  <strong className="font-medium text-foreground">Google account &amp; Drive metadata:</strong>{' '}
                  when you sign in with Google, your Google account permission ID and email address,
                  plus Drive file metadata (file IDs, names, MIME types, sizes, timestamps, parent
                  folder IDs, MD5/SHA-256 checksums, links, and ownership/trashed status).
                </li>
                <li>
                  <strong className="font-medium text-foreground">User review &amp; cleanup records:</strong>{' '}
                  your retention choices, selected duplicates, and local/Drive cleanup activity
                  reports.
                </li>
              </ul>
            </section>

            <section id="local-files" className="scroll-mt-24 py-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                3. Local File Access &amp; Client-Side Processing
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                When you select a folder on your device using the browser&apos;s File System Access
                API, CipherSpan requests read-only access to list files and compute hashes locally.
                Your local file contents are never uploaded to CipherSpan or Google.
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                Nothing is deleted automatically. Local file deletion requires your explicit
                confirmation, a separate read-write permission grant from your browser, and
                pre-deletion verification of file identity, size, and SHA-256 digest.
              </p>
            </section>

            <section id="google-drive" className="scroll-mt-24 py-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                4. Google Drive Permissions &amp; API Access
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                Google sign-in and Drive access use Google Identity Services directly from your
                browser and are subject to Google&apos;s Privacy Policy and Terms of Service.
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                <li>
                  <strong className="font-medium text-foreground">Scanning scope:</strong>{' '}
                  <code className="rounded bg-surface-warm px-1.5 py-0.5 text-xs text-foreground">
                    https://www.googleapis.com/auth/drive.metadata.readonly
                  </code>{' '}
                  — used to read your account identifier and Drive file metadata/checksums.
                  CipherSpan does not download Google Drive file contents.
                </li>
                <li>
                  <strong className="font-medium text-foreground">On-demand cleanup scope:</strong>{' '}
                  <code className="rounded bg-surface-warm px-1.5 py-0.5 text-xs text-foreground">
                    https://www.googleapis.com/auth/drive
                  </code>{' '}
                  — requested separately only when you explicitly confirm moving selected Google
                  Drive duplicates to Trash. CipherSpan only sends{' '}
                  <code className="rounded bg-surface-warm px-1.5 py-0.5 text-xs text-foreground">
                    trashed: true
                  </code>{' '}
                  updates for files you own and never permanently deletes Drive files or trashes
                  files in Shared Drives.
                </li>
                <li>
                  <strong className="font-medium text-foreground">Token handling:</strong> OAuth
                  access tokens are kept in memory only for your active browser tab and are never
                  saved to <code className="text-xs">localStorage</code>,{' '}
                  <code className="text-xs">sessionStorage</code>, or{' '}
                  <code className="text-xs">IndexedDB</code>. Closing the tab or signing out clears
                  the token.
                </li>
              </ul>
            </section>

            <section id="storage" className="scroll-mt-24 py-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                5. Browser Storage &amp; Retention
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                To preserve your review choices, cleanup history, and similar-image comparisons
                across page reloads, CipherSpan stores those records locally in your browser&apos;s{' '}
                <code className="text-xs">IndexedDB</code>, scoped by account ID (or a temporary
                guest ID).
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                <li>
                  <strong className="font-medium text-foreground">Session &amp; UI preferences:</strong>{' '}
                  <code className="text-xs">sessionStorage</code> holds the active tab&apos;s
                  signed-in account or guest identifier; <code className="text-xs">localStorage</code>{' '}
                  stores non-sensitive UI preferences (theme mode, welcome guide, and install prompt
                  dismissal).
                </li>
                <li>
                  <strong className="font-medium text-foreground">Guest sessions:</strong> Guest{' '}
                  <code className="text-xs">IndexedDB</code> records are deleted when you sign out
                  of guest mode.
                </li>
                <li>
                  <strong className="font-medium text-foreground">Account-scoped retention:</strong>{' '}
                  Signed-in records remain in your browser&apos;s <code className="text-xs">IndexedDB</code>{' '}
                  until you clear them inside CipherSpan or clear site data in your browser.
                </li>
                <li>
                  <strong className="font-medium text-foreground">Offline cache:</strong> When
                  installed or loaded as a Progressive Web App, the service worker caches only
                  static application shell files and never caches Google API responses, OAuth
                  tokens, or local file contents.
                </li>
              </ul>
            </section>

            <section id="third-party" className="scroll-mt-24 py-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                6. Third-Party Services &amp; Analytics
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                CipherSpan does not use third-party analytics, advertising networks, or tracking
                cookies. Network requests are limited to:
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                <li>
                  <strong className="font-medium text-foreground">Vercel:</strong> static hosting
                  for the CipherSpan web application, which may log standard HTTP request metadata
                  (such as IP address and user agent) when serving pages.
                </li>
                <li>
                  <strong className="font-medium text-foreground">Google APIs:</strong>{' '}
                  <code className="text-xs">accounts.google.com</code> for OAuth sign-in and{' '}
                  <code className="text-xs">www.googleapis.com</code> for Drive metadata and Trash
                  requests when you connect Google Drive.
                </li>
              </ul>
            </section>

            <section id="security" className="scroll-mt-24 py-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                7. Security Measures &amp; Limitations
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                CipherSpan enforces strict Content Security Policy headers,{' '}
                <code className="text-xs">Referrer-Policy: no-referrer</code>, and account
                isolation between signed-in Google accounts. However, data saved in your
                browser&apos;s <code className="text-xs">IndexedDB</code> (such as file names,
                paths, and cleanup history) is not encrypted at rest by CipherSpan. On shared
                devices, use separate OS or browser user profiles and sign out when finished.
              </p>
            </section>

            <section id="rights" className="scroll-mt-24 py-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                8. Your Controls &amp; Data Deletion
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                <li>
                  Delete saved review choices, cleanup history, or similar-image data directly
                  within CipherSpan (under Review Files, Activity, Duplicates, and Settings).
                </li>
                <li>
                  Disconnect Google Drive at any time from CipherSpan&apos;s Settings or top bar, or
                  revoke CipherSpan&apos;s access from your Google Account permissions page.
                </li>
                <li>
                  Clear all locally stored browser data at any time through your browser&apos;s site
                  settings.
                </li>
              </ul>
            </section>

            <section id="children" className="scroll-mt-24 py-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                9. Children&apos;s Privacy
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                CipherSpan is a general-purpose file management utility and is not directed to
                children under 13 (or the minimum age required in your jurisdiction). CipherSpan
                does not knowingly collect personal information from children.
              </p>
            </section>

            <section id="updates-contact" className="scroll-mt-24 pt-7">
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                10. Policy Updates &amp; Contact
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                We may update this Privacy Policy as CipherSpan evolves. Material changes will be
                reflected by updating the effective date at the top of this page.
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                For privacy questions, security reports, or data inquiries, please open an issue or
                contact the project maintainers via the{' '}
                <a
                  href="https://github.com/user-Rishabh/CipherSpan"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary-strong underline-offset-4 hover:underline"
                >
                  CipherSpan GitHub repository
                </a>
                .
              </p>
            </section>
          </Card>
        </div>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-sm text-muted-foreground">
          <span>CipherSpan — Find duplicates. Keep what matters.</span>
          <div className="flex gap-6">
            <Link to={ROUTES.landing} className="hover:text-foreground">
              Home
            </Link>
            <Link to={ROUTES.signIn} className="hover:text-foreground">
              Sign In
            </Link>
          </div>
        </footer>
      </main>
    </div>
  )
}
