import { Link, ScrollRestoration } from 'react-router'

import { CleanupSection } from '@/components/landing/cleanup-section'
import { ComparisonSection } from '@/components/landing/comparison-section'
import { LandingHeader, SECTIONS } from '@/components/landing/landing-header'
import { PrivacySection } from '@/components/landing/privacy-section'
import { ScrollStory } from '@/components/landing/story/scroll-story'
import { Brand } from '@/components/layout/brand-mark'
import { ROUTES } from '@/lib/routes'

const footerLink =
  'rounded-sm outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50'

export function LandingPage() {
  return (
    <>
      <title>CipherSpan | Find duplicate files and keep the right copy</title>
      <LandingHeader />
      <main>
        <ScrollStory />
        <ComparisonSection />
        <CleanupSection />
        <PrivacySection />
      </main>
      <footer className="mx-auto flex max-w-[76rem] flex-col gap-8 px-4 py-12 sm:px-8 md:flex-row md:items-start md:justify-between">
        <div>
          <Brand />
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Scanning local folders needs Chrome, Edge or another Chromium browser on a computer.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-7 gap-y-3 text-sm font-medium text-muted-foreground">
          {SECTIONS.map(({ id, label }) => (
            <li key={id}>
              <a href={`#${id}`} className={footerLink}>
                {label}
              </a>
            </li>
          ))}
          <li>
            <Link to={ROUTES.privacy} className={footerLink}>
              Privacy Policy
            </Link>
          </li>
          <li>
            <Link to={ROUTES.signIn} className={footerLink}>
              Sign In
            </Link>
          </li>
        </ul>
      </footer>
      <ScrollRestoration />
    </>
  )
}
