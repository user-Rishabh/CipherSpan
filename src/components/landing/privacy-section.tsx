import { lazy } from 'react'
import { Link } from 'react-router'

import { BrandMark } from '@/components/layout/brand-mark'
import { ThreeFrame } from '@/components/three/three-frame'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/lib/routes'

const BrandScene = lazy(() => import('@/components/landing/brand-scene'))

const FACTS = [
  {
    title: 'Local files stay local',
    description: 'Your browser reads and compares them. Their contents are never uploaded.',
  },
  {
    title: 'Drive scans can only look',
    description:
      'They see file details, such as names and sizes. Moving files to Trash needs a second permission, and you decide when to give it.',
  },
  {
    title: 'No new account needed',
    description:
      'Use Google, or no account at all. Your sign-in ends when you close the page. Your choices and activity are saved only in your browser.',
  },
] as const

export function PrivacySection() {
  return (
    <section id="privacy" className="scroll-mt-20 border-t">
      <div className="mx-auto max-w-[76rem] px-4 py-20 sm:px-8 lg:py-28">
        <h2 className="max-w-2xl text-[2rem] leading-tight font-semibold tracking-[-0.03em] sm:text-[2.5rem]">
          Your files stay yours
        </h2>
        <dl className="mt-12 grid gap-x-12 gap-y-8 md:grid-cols-3">
          {FACTS.map(({ title, description }) => (
            <div key={title} className="border-t pt-5">
              <dt className="text-lg font-semibold">{title}</dt>
              <dd className="mt-2 leading-relaxed text-muted-foreground">{description}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="relative overflow-hidden border-t">
        <div
          className="absolute inset-0 bg-[radial-gradient(45%_70%_at_50%_30%,rgb(156_207_139/0.14),transparent)]"
          aria-hidden
        />
        <div className="relative mx-auto max-w-[76rem] px-4 pb-24 text-center sm:px-8 lg:pb-32">
          <ThreeFrame
            className="h-80 sm:h-[26rem]"
            fallback={
              <span className="flex h-full items-center justify-center">
                <BrandMark className="size-40" />
              </span>
            }
          >
            {(options) => <BrandScene {...options} />}
          </ThreeFrame>
          <p className="mx-auto max-w-2xl text-[2.25rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[3.25rem]">
            See what your copies are taking up
          </p>
          <Button asChild size="lg" variant="ink" className="mt-9">
            <Link to={ROUTES.signIn}>Get Started</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
