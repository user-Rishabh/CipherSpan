import { Link } from 'react-router'

import { Illustration } from '@/components/help/illustrations'
import { ROUTES } from '@/lib/routes'

const POINTS = [
  'Choose a folder with files you want to check. Folders inside it are included.',
  'Your browser asks if CipherSpan may view the folder. Your files stay on this device and are never uploaded.',
  'CipherSpan then checks all files. It finds exact copies, and pictures that look alike. You decide what to keep.',
] as const

/** Shown until a folder has been chosen. */
export function ScanIntro() {
  return (
    <section
      aria-labelledby="intro-heading"
      className="grid items-center gap-x-12 gap-y-6 md:grid-cols-[minmax(0,1fr)_18rem]"
    >
      <div>
        <h2 id="intro-heading" className="font-semibold">
          What happens next
        </h2>
        <ol className="mt-4 space-y-3 text-sm leading-relaxed">
          {POINTS.map((point, index) => (
            <li key={point} className="flex gap-3">
              <span className="w-3 shrink-0 font-semibold text-primary-strong">{index + 1}</span>
              <span className="text-muted-foreground">{point}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm">
          <Link
            to={ROUTES.help}
            className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            Learn how CipherSpan works
          </Link>
        </p>
      </div>
      <div className="max-md:hidden">
        <Illustration step="connect" />
      </div>
    </section>
  )
}
