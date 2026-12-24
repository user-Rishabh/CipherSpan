import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { ROUTES } from '@/lib/routes'

const FACTS = [
  {
    title: 'Local files stay local',
    description: 'Your browser reads and compares them. Their content is never uploaded.',
  },
  {
    title: 'Drive scans can only look',
    description:
      'They see names, sizes and checksums. Moving files to the trash needs a second permission, which you can leave off.',
  },
  {
    title: 'No CipherSpan account',
    description:
      'Your Google sign-in is held in memory and is gone when you close the page. Plans and reports are saved in your browser.',
  },
] as const

export function PrivacySection() {
  return (
    <section id="privacy" className="scroll-mt-16 bg-sidebar text-white">
      <div className="mx-auto max-w-[76rem] px-4 py-20 sm:px-8 lg:py-28">
        <h2 className="max-w-2xl text-[2rem] leading-tight font-semibold tracking-[-0.03em] sm:text-[2.5rem]">
          Your files stay yours
        </h2>
        <dl className="mt-12 grid gap-x-12 gap-y-8 md:grid-cols-3">
          {FACTS.map(({ title, description }) => (
            <div key={title} className="border-t border-sidebar-border pt-5">
              <dt className="text-lg font-semibold">{title}</dt>
              <dd className="mt-2 leading-relaxed text-sidebar-foreground">{description}</dd>
            </div>
          ))}
        </dl>
        <Button asChild size="lg" className="mt-14 bg-white text-foreground hover:bg-white/90">
          <Link to={ROUTES.signIn}>Get Started</Link>
        </Button>
      </div>
    </section>
  )
}
